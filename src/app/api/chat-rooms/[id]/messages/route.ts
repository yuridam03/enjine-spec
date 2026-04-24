import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId, generatePrefixedId, ID_PREFIXES } from '@/lib/id'
import { validateMessageQueryParams, validateSendMessageInput, sanitizeFileName, validateFileMagicBytes } from '@/lib/messages/validation'
import { messageToResponse, type SenderInfo } from '@/lib/messages/helpers'
import { STORAGE_BUCKETS, MAX_FILE_SIZE, ALLOWED_MESSAGE_TYPES, buildMessageAttachmentPath } from '@/lib/supabase/storage'

function logChatMessagesPhase(
  phase: string,
  meta: Record<string, unknown>
) {
  console.info('[chat-messages]', { phase, ...meta })
}

function shouldSignMessageAttachmentPath(path: string) {
  return !path.startsWith('/') && !/^https?:\/\//.test(path)
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: chatRoomId } = await params
  const getStartedAt = Date.now()

  // 1. Auth
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  if (!user.company_id) return NextResponse.json({ error: 'Company membership required' }, { status: 403 })

  if (!isValidPrefixedId(chatRoomId, ID_PREFIXES.chatRoom)) {
    return NextResponse.json({ error: 'Invalid chat room ID' }, { status: 400 })
  }

  // 2. Validate query params
  const queryParams = validateMessageQueryParams(request.nextUrl.searchParams)
  if ('error' in queryParams) {
    return NextResponse.json({ error: queryParams.error }, { status: 400 })
  }

  const supabase = createAdminClient()

  // 3. Chat room + participant check
  const { data: chatRoom } = await supabase
    .from('chat_rooms')
    .select('participant_user_ids')
    .eq('id', chatRoomId)
    .single()

  if (!chatRoom) return NextResponse.json({ error: 'Chat room not found' }, { status: 404 })
  if (!(chatRoom.participant_user_ids ?? []).includes(user.user_id)) {
    return NextResponse.json({ error: 'Not a participant' }, { status: 403 })
  }

  // 4. Fetch messages with cursor pagination
  const fetchLimit = queryParams.limit + 1 // fetch one extra to determine hasMore
  let query = supabase
    .from('messages')
    .select('*')
    .eq('chat_room_id', chatRoomId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(fetchLimit)

  if (queryParams.beforeTimestamp && queryParams.beforeId) {
    // Cursor-based: messages before the cursor
    query = query.or(
      `created_at.lt.${queryParams.beforeTimestamp},and(created_at.eq.${queryParams.beforeTimestamp},id.lt.${queryParams.beforeId})`
    )
  }

  const { data: messages, error: messagesError } = await query

  if (messagesError) {
    console.error('Failed to fetch messages:', messagesError)
    return NextResponse.json({ error: 'Failed to fetch messages' }, { status: 500 })
  }

  const hasMore = (messages?.length ?? 0) > queryParams.limit
  const messageSlice = (messages ?? []).slice(0, queryParams.limit)

  logChatMessagesPhase('get:messages-query', {
    chatRoomId,
    limit: queryParams.limit,
    count: messageSlice.length,
    hasMore,
    durationMs: Date.now() - getStartedAt,
  })

  // 5. Get sender info for all messages
  const senderLookupStartedAt = Date.now()
  const senderIds = [...new Set(messageSlice.map((m) => m.sender_user_id))]
  const { data: senders } = await supabase
    .from('users')
    .select('id, display_name, avatar_url, company_id')
    .in('id', senderIds)

  const senderMap = new Map(
    (senders ?? []).map((s) => [s.id, s])
  )

  // Get company names for senders
  const senderCompanyIds = [...new Set((senders ?? []).map((s) => s.company_id).filter((id): id is string => id !== null))]
  const { data: companies } = await supabase
    .from('companies')
    .select('id, name')
    .in('id', senderCompanyIds)

  const companyMap = new Map((companies ?? []).map((c) => [c.id, c.name]))

  logChatMessagesPhase('get:sender-company-lookup', {
    chatRoomId,
    senderCount: senderIds.length,
    companyCount: senderCompanyIds.length,
    durationMs: Date.now() - senderLookupStartedAt,
  })

  // 6. Generate signed URLs for attachments
  const signedUrlStartedAt = Date.now()
  const attachmentPathSet = new Set<string>()
  for (const msg of messageSlice) {
    for (const path of msg.attachment_urls ?? []) {
      if (shouldSignMessageAttachmentPath(path)) {
        attachmentPathSet.add(path)
      }
    }
  }

  const signedUrlMap = new Map<string, string>()
  const attachmentPaths = [...attachmentPathSet]

  if (attachmentPaths.length > 0) {
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKETS.MESSAGES)
      .createSignedUrls(attachmentPaths, 3600)

    if (error) {
      console.error('Failed to batch generate message attachment signed URLs:', {
        chatRoomId,
        error: error.message,
      })
    } else {
      for (const item of data ?? []) {
        if (item.path && item.signedUrl) {
          signedUrlMap.set(item.path, item.signedUrl)
        }
      }
    }
  }

  logChatMessagesPhase('get:signed-url-generation', {
    chatRoomId,
    attachmentCount: attachmentPaths.length,
    signedUrlCount: signedUrlMap.size,
    durationMs: Date.now() - signedUrlStartedAt,
  })

  const messageResponses = await Promise.all(
    messageSlice.map(async (msg) => {
      const sender = senderMap.get(msg.sender_user_id)
      const senderInfo: SenderInfo = {
        displayName: sender?.display_name ?? 'Unknown',
        avatarUrl: sender?.avatar_url ?? null,
        companyId: sender?.company_id ?? '',
        companyName: sender?.company_id ? (companyMap.get(sender.company_id) ?? 'Unknown') : 'Unknown',
      }

      let signedUrls: string[] = []
      const messageAttachmentPaths = msg.attachment_urls ?? []
      if (messageAttachmentPaths.length > 0) {
        signedUrls = messageAttachmentPaths
          .map((path: string) => {
            if (!shouldSignMessageAttachmentPath(path)) {
              return path
            }
            return signedUrlMap.get(path) ?? ''
          })
          .filter(Boolean)
      }

      return messageToResponse(msg, senderInfo, signedUrls)
    })
  )

  return NextResponse.json({ messages: messageResponses, hasMore })
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  const { id: chatRoomId } = await params
  const postStartedAt = Date.now()

  // 1. Auth
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  if (!user.company_id) return NextResponse.json({ error: 'Company membership required' }, { status: 403 })

  if (!isValidPrefixedId(chatRoomId, ID_PREFIXES.chatRoom)) {
    return NextResponse.json({ error: 'Invalid chat room ID' }, { status: 400 })
  }

  const supabase = createAdminClient()

  // 2. Chat room + participant check
  const { data: chatRoom } = await supabase
    .from('chat_rooms')
    .select('participant_user_ids, messaging_closed_at')
    .eq('id', chatRoomId)
    .single()

  if (!chatRoom) return NextResponse.json({ error: 'Chat room not found' }, { status: 404 })
  if (!(chatRoom.participant_user_ids ?? []).includes(user.user_id)) {
    return NextResponse.json({ error: 'Not a participant' }, { status: 403 })
  }
  if (chatRoom.messaging_closed_at) {
    return NextResponse.json(
      { error: 'このトークルームは終了済みのためメッセージを送信できません' },
      { status: 403 }
    )
  }

  // 3. Parse request (FormData or JSON)
  const contentType = request.headers.get('content-type') ?? ''
  let content = ''
  let files: File[] = []

  if (contentType.includes('multipart/form-data')) {
    const formData = await request.formData()
    content = (formData.get('content') as string) ?? ''
    const fileEntries = formData.getAll('attachments')
    files = fileEntries.filter((f): f is File => f instanceof File)
  } else {
    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
    }
    const parsed = body as Record<string, unknown>
    content = typeof parsed?.content === 'string' ? parsed.content : ''
  }

  // 4. Validate content
  const validated = validateSendMessageInput({ content }, files.length > 0)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  // 5. Validate files
  if (files.length > 5) {
    return NextResponse.json({ error: 'Maximum 5 attachments allowed' }, { status: 400 })
  }

  for (const file of files) {
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: `File ${file.name} exceeds 8MB limit` }, { status: 400 })
    }
    if (!(ALLOWED_MESSAGE_TYPES as readonly string[]).includes(file.type)) {
      return NextResponse.json({ error: `File type ${file.type} is not allowed` }, { status: 400 })
    }
    // Magic byte validation
    const buffer = new Uint8Array(await file.slice(0, 8).arrayBuffer())
    if (!validateFileMagicBytes(buffer, file.type)) {
      return NextResponse.json({ error: `File ${file.name} content does not match declared type` }, { status: 400 })
    }
  }

  // 6. Generate message ID
  const messageId = generatePrefixedId(ID_PREFIXES.message)

  // 7. Upload files
  const uploadedPaths: string[] = []
  const uploadStartedAt = Date.now()
  try {
    for (const file of files) {
      const sanitizedName = sanitizeFileName(file.name)
      const storagePath = buildMessageAttachmentPath(chatRoomId, messageId, sanitizedName)
      const fileBuffer = await file.arrayBuffer()

      const { error: uploadError } = await supabase.storage
        .from(STORAGE_BUCKETS.MESSAGES)
        .upload(storagePath, fileBuffer, {
          contentType: file.type,
          upsert: false,
        })

      if (uploadError) {
        throw new Error(`Upload failed for ${file.name}: ${uploadError.message}`)
      }
      uploadedPaths.push(storagePath)
    }
  } catch (err) {
    // Cleanup already uploaded files
    if (uploadedPaths.length > 0) {
      await supabase.storage.from(STORAGE_BUCKETS.MESSAGES).remove(uploadedPaths)
    }
    console.error('File upload failed:', err)
    return NextResponse.json({ error: 'File upload failed' }, { status: 500 })
  }
  logChatMessagesPhase('post:upload', {
    chatRoomId,
    attachmentCount: uploadedPaths.length,
    durationMs: Date.now() - uploadStartedAt,
  })

  // 8. Insert message
  const insertStartedAt = Date.now()
  const { data: message, error: insertError } = await supabase
    .from('messages')
    .insert({
      id: messageId,
      chat_room_id: chatRoomId,
      sender_user_id: user.user_id,
      message_kind: 'user',
      content: validated.content,
      attachment_urls: uploadedPaths,
      read_by_user_ids: [user.user_id],
    })
    .select()
    .single()

  if (insertError || !message) {
    // Cleanup uploaded files on insert failure
    if (uploadedPaths.length > 0) {
      await supabase.storage.from(STORAGE_BUCKETS.MESSAGES).remove(uploadedPaths)
    }
    console.error('Message insert failed:', insertError)
    return NextResponse.json({ error: 'Failed to send message' }, { status: 500 })
  }
  logChatMessagesPhase('post:insert', {
    chatRoomId,
    messageId: message.id,
    durationMs: Date.now() - insertStartedAt,
  })

  // 9. Broadcast via Supabase Realtime
  let channel: ReturnType<typeof supabase.channel> | null = null
  const broadcastStartedAt = Date.now()
  try {
    channel = supabase.channel(`chat:${chatRoomId}`)
    const broadcastResult = await channel.httpSend(
      'new_message',
      {
        messageId: message.id,
        chatRoomId,
        createdAt: message.created_at,
      },
      { timeout: 5000 }
    )

    logChatMessagesPhase('post:broadcast', {
      chatRoomId,
      messageId: message.id,
      durationMs: Date.now() - broadcastStartedAt,
      success:
        broadcastResult &&
        typeof broadcastResult === 'object' &&
        'success' in broadcastResult
          ? Boolean(broadcastResult.success)
          : null,
    })

    if (
      broadcastResult &&
      typeof broadcastResult === 'object' &&
      'success' in broadcastResult &&
      broadcastResult.success === false
    ) {
      console.error('Broadcast httpSend failed:', {
        chatRoomId,
        messageId: message.id,
        error: 'httpSend returned unsuccessful response',
      })
    }
  } catch (err) {
    // Non-critical: log but don't fail the request
    console.error('Broadcast httpSend failed:', {
      chatRoomId,
      messageId: message.id,
      error: err instanceof Error ? err.message : String(err),
    })
  } finally {
    if (channel) {
      try {
        const cleanupStatus = await supabase.removeChannel(channel)
        if (cleanupStatus !== 'ok') {
          console.error('Broadcast cleanup failed:', {
            status: cleanupStatus,
            chatRoomId,
            messageId: message.id,
          })
        }
      } catch (err) {
        console.error('Broadcast cleanup failed:', err)
      }
    }
  }

  // 10. Create notifications for other participants
  const otherParticipants = (chatRoom.participant_user_ids ?? []).filter(
    (uid: string) => uid !== user.user_id
  )

  if (otherParticipants.length > 0) {
    const notifications = otherParticipants.map((uid: string) => ({
      id: generatePrefixedId(ID_PREFIXES.notification),
      user_id: uid,
      type: 'new_message',
      title: '新しいメッセージ',
      body: validated.content || '添付ファイルが送信されました',
      reference_id: chatRoomId,
      is_read: false,
    }))

    const { error: notifError } = await supabase.from('notifications').insert(notifications)
    if (notifError) {
      console.error('Notification creation failed:', notifError)
    }
  }

  // 11. Generate signed URLs for response
  let signedAttachmentUrls: string[] = []
  const responseSignedUrlsStartedAt = Date.now()
  if (uploadedPaths.length > 0) {
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKETS.MESSAGES)
      .createSignedUrls(uploadedPaths, 3600)
    if (error) {
      console.error('Failed to generate response attachment signed URLs:', {
        chatRoomId,
        messageId: message.id,
        error: error.message,
      })
    } else {
      const responseSignedUrlMap = new Map(
        (data ?? [])
          .filter((item) => item.path && item.signedUrl)
          .map((item) => [item.path as string, item.signedUrl as string])
      )
      signedAttachmentUrls = uploadedPaths
        .map((path) => responseSignedUrlMap.get(path) ?? '')
        .filter(Boolean)
    }
  }
  logChatMessagesPhase('post:response-signed-url-generation', {
    chatRoomId,
    messageId: message.id,
    attachmentCount: uploadedPaths.length,
    signedUrlCount: signedAttachmentUrls.length,
    durationMs: Date.now() - responseSignedUrlsStartedAt,
    totalDurationMs: Date.now() - postStartedAt,
  })

  return NextResponse.json(
    {
      message: {
        id: message.id,
        chatRoomId: message.chat_room_id,
        messageKind: message.message_kind === 'system' ? 'system' : 'user',
        senderUserId: message.sender_user_id,
        content: message.content,
        attachmentUrls: signedAttachmentUrls,
        readByUserIds: message.read_by_user_ids ?? [],
        createdAt: message.created_at,
      },
    },
    { status: 201 }
  )
}
