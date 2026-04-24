/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// --- Supabase mock ---
function createSupabaseMock() {
  const calls: { table: string; method: string; args: unknown[] }[] = []
  let results: { data: unknown; error: unknown; count?: number }[] = []
  let resultIndex = 0

  function nextResult() {
    const r = results[resultIndex] ?? { data: null, error: null }
    resultIndex++
    return r
  }

  const chainMethods = [
    'select', 'insert', 'update', 'delete', 'eq', 'neq', 'is', 'in',
    'gt', 'gte', 'lt', 'lte', 'limit', 'order', 'or', 'not', 'contains',
  ] as const

  function buildChain(table: string): Record<string, unknown> {
    const chain: Record<string, unknown> = {}
    for (const m of chainMethods) {
      chain[m] = (...args: unknown[]) => {
        calls.push({ table, method: m, args })
        return chain
      }
    }
    chain.single = async () => nextResult()
    chain.maybeSingle = async () => nextResult()
    chain.then = (resolve: (v: unknown) => void) => resolve(nextResult())
    return chain
  }

  const from = vi.fn((table: string) => buildChain(table))
  const rpc = vi.fn(async () => nextResult())
  const channelHttpSend = vi.fn().mockResolvedValue({ success: true })
  const channel = vi.fn(() => ({ httpSend: channelHttpSend }))
  const removeChannel = vi.fn().mockResolvedValue('ok')
  const createSignedUrl = vi.fn().mockResolvedValue({ data: { signedUrl: 'https://signed.url' } })
  const createSignedUrls = vi.fn().mockResolvedValue({
    data: [{ path: 'messages/path-1', signedUrl: 'https://signed.url/path-1' }],
    error: null,
  })
  const upload = vi.fn().mockResolvedValue({ data: {}, error: null })
  const remove = vi.fn().mockResolvedValue({ data: {}, error: null })
  const storage = {
    from: vi.fn(() => ({
      upload,
      createSignedUrl,
      createSignedUrls,
      remove,
    })),
  }

  return {
    from, rpc, channel, channelHttpSend, removeChannel, storage, calls,
    createSignedUrl, createSignedUrls, upload, remove,
    setResults(r: { data: unknown; error: unknown; count?: number }[]) {
      results = r
      resultIndex = 0
    },
    reset() {
      calls.length = 0
      results = []
      resultIndex = 0
      from.mockClear()
      rpc.mockClear()
      channel.mockClear()
      channelHttpSend.mockReset()
      channelHttpSend.mockResolvedValue({ success: true })
      removeChannel.mockReset()
      removeChannel.mockResolvedValue('ok')
      storage.from.mockClear()
      createSignedUrl.mockReset()
      createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://signed.url' } })
      createSignedUrls.mockReset()
      createSignedUrls.mockResolvedValue({
        data: [{ path: 'messages/path-1', signedUrl: 'https://signed.url/path-1' }],
        error: null,
      })
      upload.mockReset()
      upload.mockResolvedValue({ data: {}, error: null })
      remove.mockReset()
      remove.mockResolvedValue({ data: {}, error: null })
    },
  }
}

const supabaseMock = createSupabaseMock()

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: supabaseMock.from,
    rpc: supabaseMock.rpc,
    channel: supabaseMock.channel,
    removeChannel: supabaseMock.removeChannel,
    storage: supabaseMock.storage,
  }),
}))

const mockGetCurrentUser = vi.fn()
vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}))

// --- Test data ---
const USER = {
  user_id: 'usr_SEED000000000000000001',
  company_id: 'cmp_SEED000000000000000001',
  phone_verified: true,
  role: 'admin',
}

const CHAT_ROOM_ID = 'chrm_SEED000000000000000001'

// --- GET messages ---
describe('GET /api/chat-rooms/[id]/messages', () => {
  beforeEach(() => {
    supabaseMock.reset()
    mockGetCurrentUser.mockReset()
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { GET } = await import('@/app/api/chat-rooms/[id]/messages/route')
    const req = new NextRequest('http://localhost/api/chat-rooms/test/messages')
    const res = await GET(req, { params: Promise.resolve({ id: CHAT_ROOM_ID }) })

    expect(res.status).toBe(401)
  })

  it('returns 400 for invalid chat room ID', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)

    const { GET } = await import('@/app/api/chat-rooms/[id]/messages/route')
    const req = new NextRequest('http://localhost/api/chat-rooms/invalid/messages')
    const res = await GET(req, { params: Promise.resolve({ id: 'invalid-id' }) })

    expect(res.status).toBe(400)
  })

  it('returns 403 when user is not a participant', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: { participant_user_ids: ['usr_OTHER00000000000000001'] }, error: null },
    ])

    const { GET } = await import('@/app/api/chat-rooms/[id]/messages/route')
    const req = new NextRequest('http://localhost/api/chat-rooms/test/messages')
    const res = await GET(req, { params: Promise.resolve({ id: CHAT_ROOM_ID }) })

    expect(res.status).toBe(403)
  })

  it('batches attachment signed-url generation into one storage call', async () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {})
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: { participant_user_ids: [USER.user_id] }, error: null },
      {
        data: [
          {
            id: 'msg_SEED000000000000000001',
            chat_room_id: CHAT_ROOM_ID,
            message_kind: 'system',
            sender_user_id: USER.user_id,
            content: 'with files',
            attachment_urls: ['messages/path-1', 'messages/path-2'],
            read_by_user_ids: [USER.user_id],
            created_at: '2026-04-07T00:00:00.000Z',
          },
        ],
        error: null,
      },
      {
        data: [
          {
            id: USER.user_id,
            display_name: 'Sender',
            avatar_url: null,
            company_id: USER.company_id,
          },
        ],
        error: null,
      },
      {
        data: [{ id: USER.company_id, name: 'Enjine' }],
        error: null,
      },
    ])
    supabaseMock.createSignedUrls.mockResolvedValueOnce({
      data: [
        { path: 'messages/path-1', signedUrl: 'https://signed.url/path-1' },
        { path: 'messages/path-2', signedUrl: 'https://signed.url/path-2' },
      ],
      error: null,
    })

    const { GET } = await import('@/app/api/chat-rooms/[id]/messages/route')
    const req = new NextRequest('http://localhost/api/chat-rooms/test/messages?limit=20')
    const res = await GET(req, { params: Promise.resolve({ id: CHAT_ROOM_ID }) })

    expect(res.status).toBe(200)
    expect(supabaseMock.createSignedUrls).toHaveBeenCalledTimes(1)
    expect(supabaseMock.createSignedUrls).toHaveBeenCalledWith(
      ['messages/path-1', 'messages/path-2'],
      3600
    )
    expect(infoSpy).toHaveBeenCalledWith('[chat-messages]', expect.objectContaining({
      phase: 'get:messages-query',
      chatRoomId: CHAT_ROOM_ID,
    }))
    expect(infoSpy).toHaveBeenCalledWith('[chat-messages]', expect.objectContaining({
      phase: 'get:sender-company-lookup',
      chatRoomId: CHAT_ROOM_ID,
    }))
    expect(infoSpy).toHaveBeenCalledWith('[chat-messages]', expect.objectContaining({
      phase: 'get:signed-url-generation',
      chatRoomId: CHAT_ROOM_ID,
      attachmentCount: 2,
    }))
    await expect(res.json()).resolves.toEqual({
      messages: [
        expect.objectContaining({
          id: 'msg_SEED000000000000000001',
          messageKind: 'system',
          attachmentUrls: ['https://signed.url/path-1', 'https://signed.url/path-2'],
        }),
      ],
      hasMore: false,
    })
  })

  it('preserves app-relative attachment links without signing them', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: { participant_user_ids: [USER.user_id] }, error: null },
      {
        data: [
          {
            id: 'msg_SEED000000000000000001',
            chat_room_id: CHAT_ROOM_ID,
            message_kind: 'system',
            sender_user_id: USER.user_id,
            content: 'purchase order linked',
            attachment_urls: ['/purchase-orders/po_TEST000000000000000001/download', 'messages/path-1'],
            read_by_user_ids: [USER.user_id],
            created_at: '2026-04-07T00:00:00.000Z',
          },
        ],
        error: null,
      },
      {
        data: [
          {
            id: USER.user_id,
            display_name: 'Sender',
            avatar_url: null,
            company_id: USER.company_id,
          },
        ],
        error: null,
      },
      {
        data: [{ id: USER.company_id, name: 'Enjine' }],
        error: null,
      },
    ])
    supabaseMock.createSignedUrls.mockResolvedValueOnce({
      data: [{ path: 'messages/path-1', signedUrl: 'https://signed.url/path-1' }],
      error: null,
    })

    const { GET } = await import('@/app/api/chat-rooms/[id]/messages/route')
    const req = new NextRequest('http://localhost/api/chat-rooms/test/messages?limit=20')
    const res = await GET(req, { params: Promise.resolve({ id: CHAT_ROOM_ID }) })

    expect(res.status).toBe(200)
    expect(supabaseMock.createSignedUrls).toHaveBeenCalledTimes(1)
    expect(supabaseMock.createSignedUrls).toHaveBeenCalledWith(['messages/path-1'], 3600)
    await expect(res.json()).resolves.toEqual({
      messages: [
        expect.objectContaining({
          attachmentUrls: ['/purchase-orders/po_TEST000000000000000001/download', 'https://signed.url/path-1'],
        }),
      ],
      hasMore: false,
    })
  })
})

// --- POST messages ---
describe('POST /api/chat-rooms/[id]/messages', () => {
  beforeEach(() => {
    supabaseMock.reset()
    mockGetCurrentUser.mockReset()
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { POST } = await import('@/app/api/chat-rooms/[id]/messages/route')
    const req = new NextRequest('http://localhost/api/chat-rooms/test/messages', {
      method: 'POST',
      body: JSON.stringify({ content: 'hello' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, { params: Promise.resolve({ id: CHAT_ROOM_ID }) })

    expect(res.status).toBe(401)
  })

  it('returns 400 when content is empty and no attachments', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: { participant_user_ids: [USER.user_id] }, error: null },
    ])

    const { POST } = await import('@/app/api/chat-rooms/[id]/messages/route')
    const req = new NextRequest('http://localhost/api/chat-rooms/test/messages', {
      method: 'POST',
      body: JSON.stringify({ content: '' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, { params: Promise.resolve({ id: CHAT_ROOM_ID }) })

    expect(res.status).toBe(400)
    const data = await res.json()
    expect(data.error).toBe('Message content or attachments required')
  })

  it('returns 403 when not a participant', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: { participant_user_ids: ['usr_OTHER00000000000000001'] }, error: null },
    ])

    const { POST } = await import('@/app/api/chat-rooms/[id]/messages/route')
    const req = new NextRequest('http://localhost/api/chat-rooms/test/messages', {
      method: 'POST',
      body: JSON.stringify({ content: 'hello' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, { params: Promise.resolve({ id: CHAT_ROOM_ID }) })

    expect(res.status).toBe(403)
  })

  it('broadcasts and cleans up the realtime channel on success', async () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {})
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: { participant_user_ids: [USER.user_id, 'usr_OTHER00000000000000001'] }, error: null },
      {
        data: {
          id: 'msg_SEED000000000000000001',
          chat_room_id: CHAT_ROOM_ID,
          message_kind: 'user',
          sender_user_id: USER.user_id,
          content: 'hello',
          attachment_urls: [],
          read_by_user_ids: [USER.user_id],
          created_at: '2026-04-07T00:00:00.000Z',
        },
        error: null,
      },
      { data: null, error: null },
    ])
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const { POST } = await import('@/app/api/chat-rooms/[id]/messages/route')
    const req = new NextRequest('http://localhost/api/chat-rooms/test/messages', {
      method: 'POST',
      body: JSON.stringify({ content: 'hello' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, { params: Promise.resolve({ id: CHAT_ROOM_ID }) })

    expect(res.status).toBe(201)
    expect(supabaseMock.channel).toHaveBeenCalledWith(`chat:${CHAT_ROOM_ID}`)
    expect(supabaseMock.channelHttpSend).toHaveBeenCalledTimes(1)
    expect(supabaseMock.channelHttpSend).toHaveBeenCalledWith(
      'new_message',
      {
        messageId: 'msg_SEED000000000000000001',
        chatRoomId: CHAT_ROOM_ID,
        createdAt: '2026-04-07T00:00:00.000Z',
      },
      { timeout: 5000 }
    )
    expect(supabaseMock.removeChannel).toHaveBeenCalledTimes(1)
    expect(infoSpy).toHaveBeenCalledWith('[chat-messages]', expect.objectContaining({
      phase: 'post:upload',
      chatRoomId: CHAT_ROOM_ID,
      attachmentCount: 0,
    }))
    expect(infoSpy).toHaveBeenCalledWith('[chat-messages]', expect.objectContaining({
      phase: 'post:insert',
      chatRoomId: CHAT_ROOM_ID,
      messageId: 'msg_SEED000000000000000001',
    }))
    expect(infoSpy).toHaveBeenCalledWith('[chat-messages]', expect.objectContaining({
      phase: 'post:broadcast',
      chatRoomId: CHAT_ROOM_ID,
      messageId: 'msg_SEED000000000000000001',
    }))
    expect(infoSpy).toHaveBeenCalledWith('[chat-messages]', expect.objectContaining({
      phase: 'post:response-signed-url-generation',
      chatRoomId: CHAT_ROOM_ID,
      messageId: 'msg_SEED000000000000000001',
      attachmentCount: 0,
    }))
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('logs thrown broadcast failures and still cleans up the channel', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: { participant_user_ids: [USER.user_id, 'usr_OTHER00000000000000001'] }, error: null },
      {
        data: {
          id: 'msg_SEED000000000000000001',
          chat_room_id: CHAT_ROOM_ID,
          message_kind: 'user',
          sender_user_id: USER.user_id,
          content: 'hello',
          attachment_urls: [],
          read_by_user_ids: [USER.user_id],
          created_at: '2026-04-07T00:00:00.000Z',
        },
        error: null,
      },
      { data: null, error: null },
    ])
    const broadcastError = new Error('realtime exploded')
    supabaseMock.channelHttpSend.mockRejectedValueOnce(broadcastError)
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const { POST } = await import('@/app/api/chat-rooms/[id]/messages/route')
    const req = new NextRequest('http://localhost/api/chat-rooms/test/messages', {
      method: 'POST',
      body: JSON.stringify({ content: 'hello' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, { params: Promise.resolve({ id: CHAT_ROOM_ID }) })

    expect(res.status).toBe(201)
    expect(supabaseMock.removeChannel).toHaveBeenCalledTimes(1)
    expect(errorSpy).toHaveBeenCalledWith('Broadcast httpSend failed:', {
      chatRoomId: CHAT_ROOM_ID,
      messageId: 'msg_SEED000000000000000001',
      error: 'realtime exploded',
    })
  })

  it.each(['error', 'timed out'] as const)(
    'logs cleanup failures when removeChannel resolves %s',
    async (status) => {
      mockGetCurrentUser.mockResolvedValue(USER)
      supabaseMock.setResults([
        { data: { participant_user_ids: [USER.user_id, 'usr_OTHER00000000000000001'] }, error: null },
        {
          data: {
            id: 'msg_SEED000000000000000001',
            chat_room_id: CHAT_ROOM_ID,
            message_kind: 'user',
            sender_user_id: USER.user_id,
            content: 'hello',
            attachment_urls: [],
            read_by_user_ids: [USER.user_id],
            created_at: '2026-04-07T00:00:00.000Z',
          },
          error: null,
        },
        { data: null, error: null },
      ])
      supabaseMock.removeChannel.mockResolvedValueOnce(status)
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

      const { POST } = await import('@/app/api/chat-rooms/[id]/messages/route')
      const req = new NextRequest('http://localhost/api/chat-rooms/test/messages', {
        method: 'POST',
        body: JSON.stringify({ content: 'hello' }),
        headers: { 'Content-Type': 'application/json' },
      })
      const res = await POST(req, { params: Promise.resolve({ id: CHAT_ROOM_ID }) })

      expect(res.status).toBe(201)
      expect(errorSpy).toHaveBeenCalledWith('Broadcast cleanup failed:', {
        status,
        chatRoomId: CHAT_ROOM_ID,
        messageId: 'msg_SEED000000000000000001',
      })
    }
  )

  it('logs cleanup exceptions without failing the request', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: { participant_user_ids: [USER.user_id, 'usr_OTHER00000000000000001'] }, error: null },
      {
        data: {
          id: 'msg_SEED000000000000000001',
          chat_room_id: CHAT_ROOM_ID,
          message_kind: 'user',
          sender_user_id: USER.user_id,
          content: 'hello',
          attachment_urls: [],
          read_by_user_ids: [USER.user_id],
          created_at: '2026-04-07T00:00:00.000Z',
        },
        error: null,
      },
      { data: null, error: null },
    ])
    const cleanupError = new Error('cleanup exploded')
    supabaseMock.removeChannel.mockRejectedValueOnce(cleanupError)
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const { POST } = await import('@/app/api/chat-rooms/[id]/messages/route')
    const req = new NextRequest('http://localhost/api/chat-rooms/test/messages', {
      method: 'POST',
      body: JSON.stringify({ content: 'hello' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, { params: Promise.resolve({ id: CHAT_ROOM_ID }) })

    expect(res.status).toBe(201)
    expect(errorSpy).toHaveBeenCalledWith('Broadcast cleanup failed:', cleanupError)
  })
})

// --- POST mark as read ---
describe('POST /api/chat-rooms/[id]/messages/read', () => {
  beforeEach(() => {
    supabaseMock.reset()
    mockGetCurrentUser.mockReset()
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { POST } = await import('@/app/api/chat-rooms/[id]/messages/read/route')
    const req = new NextRequest('http://localhost/api/chat-rooms/test/messages/read', {
      method: 'POST',
      body: JSON.stringify({ beforeTimestamp: '2026-03-13T10:00:00Z' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, { params: Promise.resolve({ id: CHAT_ROOM_ID }) })

    expect(res.status).toBe(401)
  })

  it('returns 400 when beforeTimestamp is missing', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)

    const { POST } = await import('@/app/api/chat-rooms/[id]/messages/read/route')
    const req = new NextRequest('http://localhost/api/chat-rooms/test/messages/read', {
      method: 'POST',
      body: JSON.stringify({}),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, { params: Promise.resolve({ id: CHAT_ROOM_ID }) })

    expect(res.status).toBe(400)
  })
})

// --- DELETE participants ---
describe('DELETE /api/chat-rooms/[id]/participants/[userId]', () => {
  beforeEach(() => {
    supabaseMock.reset()
    mockGetCurrentUser.mockReset()
  })

  it('removes another participant from the same company', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      {
        data: {
          participant_user_ids: [
            USER.user_id,
            'usr_SEED000000000000000099',
            'usr_OTHER00000000000000001',
          ],
        },
        error: null,
      },
      { data: { company_id: USER.company_id }, error: null },
      {
        data: [
          { id: USER.user_id, company_id: USER.company_id },
          { id: 'usr_OTHER00000000000000001', company_id: 'cmp_OTHER0000000000000001' },
        ],
        error: null,
      },
      { data: [USER.user_id, 'usr_OTHER00000000000000001'], error: null },
    ])

    const { DELETE } = await import('@/app/api/chat-rooms/[id]/participants/[userId]/route')
    const req = new NextRequest(
      'http://localhost/api/chat-rooms/test/participants/usr_SEED000000000000000099',
      { method: 'DELETE' }
    )
    const res = await DELETE(req, {
      params: Promise.resolve({
        id: CHAT_ROOM_ID,
        userId: 'usr_SEED000000000000000099',
      }),
    })

    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toEqual({
      participantUserIds: [USER.user_id, 'usr_OTHER00000000000000001'],
    })
    expect(supabaseMock.rpc).toHaveBeenCalledWith('remove_chat_room_participant', {
      p_chat_room_id: CHAT_ROOM_ID,
      p_user_id: 'usr_SEED000000000000000099',
    })
  })

  it('returns 403 when targeting another company even if the caller is admin', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      {
        data: {
          participant_user_ids: [USER.user_id, 'usr_OTHER00000000000000001'],
        },
        error: null,
      },
      { data: { company_id: 'cmp_OTHER0000000000000001' }, error: null },
    ])

    const { DELETE } = await import('@/app/api/chat-rooms/[id]/participants/[userId]/route')
    const req = new NextRequest(
      'http://localhost/api/chat-rooms/test/participants/usr_OTHER00000000000000001',
      { method: 'DELETE' }
    )
    const res = await DELETE(req, {
      params: Promise.resolve({
        id: CHAT_ROOM_ID,
        userId: 'usr_OTHER00000000000000001',
      }),
    })

    expect(res.status).toBe(403)
    await expect(res.json()).resolves.toEqual({
      error: 'Insufficient permissions',
    })
    expect(supabaseMock.rpc).not.toHaveBeenCalled()
  })

  it('returns 400 when attempting to remove the last member of a company', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      {
        data: {
          participant_user_ids: [USER.user_id, 'usr_OTHER00000000000000001'],
        },
        error: null,
      },
      { data: { company_id: USER.company_id }, error: null },
      {
        data: [
          { id: 'usr_OTHER00000000000000001', company_id: 'cmp_OTHER0000000000000001' },
        ],
        error: null,
      },
    ])

    const { DELETE } = await import('@/app/api/chat-rooms/[id]/participants/[userId]/route')
    const req = new NextRequest(
      `http://localhost/api/chat-rooms/test/participants/${USER.user_id}`,
      { method: 'DELETE' }
    )
    const res = await DELETE(req, {
      params: Promise.resolve({
        id: CHAT_ROOM_ID,
        userId: USER.user_id,
      }),
    })

    expect(res.status).toBe(400)
    await expect(res.json()).resolves.toEqual({
      error: 'Cannot remove the last member of a company from the chat room',
    })
    expect(supabaseMock.rpc).not.toHaveBeenCalled()
  })
})

// --- Participants ---
describe('POST /api/chat-rooms/[id]/participants', () => {
  beforeEach(() => {
    supabaseMock.reset()
    mockGetCurrentUser.mockReset()
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { POST } = await import('@/app/api/chat-rooms/[id]/participants/route')
    const req = new NextRequest('http://localhost/api/chat-rooms/test/participants', {
      method: 'POST',
      body: JSON.stringify({ userId: 'usr_SEED000000000000000002' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, { params: Promise.resolve({ id: CHAT_ROOM_ID }) })

    expect(res.status).toBe(401)
  })

  it('returns 400 for invalid userId', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)

    const { POST } = await import('@/app/api/chat-rooms/[id]/participants/route')
    const req = new NextRequest('http://localhost/api/chat-rooms/test/participants', {
      method: 'POST',
      body: JSON.stringify({ userId: 'invalid' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, { params: Promise.resolve({ id: CHAT_ROOM_ID }) })

    expect(res.status).toBe(400)
  })
})

// --- Unread count ---
describe('GET /api/chat-rooms/unread-count', () => {
  beforeEach(() => {
    supabaseMock.reset()
    mockGetCurrentUser.mockReset()
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { GET } = await import('@/app/api/chat-rooms/unread-count/route')
    const res = await GET()

    expect(res.status).toBe(401)
  })

  it('returns 0 when user has no chat rooms', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: [], error: null },
    ])

    const { GET } = await import('@/app/api/chat-rooms/unread-count/route')
    const res = await GET()

    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.unreadCount).toBe(0)
  })

  it('counts unread messages via RPC in one call', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: [{ id: 'room-1' }, { id: 'room-2' }], error: null },
      {
        data: [
          { chat_room_id: 'room-1', joined_at: '2026-03-22T00:00:00.000Z' },
          { chat_room_id: 'room-2', joined_at: '2026-03-22T01:00:00.000Z' },
        ],
        error: null,
      },
      { data: 5, error: null },
    ])

    const { GET } = await import('@/app/api/chat-rooms/unread-count/route')
    const res = await GET()

    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toEqual({ unreadCount: 5 })
    expect(supabaseMock.rpc).toHaveBeenCalledWith('count_unread_messages', {
      p_user_id: USER.user_id,
      p_room_ids: ['room-1', 'room-2'],
      p_joined_ats: ['2026-03-22T00:00:00.000Z', '2026-03-22T01:00:00.000Z'],
    })
    expect(supabaseMock.calls.some((c) => c.table === 'messages')).toBe(false)
  })

  it('skips rooms without joined_at rows before calling the RPC', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: [{ id: 'room-1' }, { id: 'room-2' }], error: null },
      {
        data: [
          { chat_room_id: 'room-2', joined_at: '2026-03-22T01:00:00.000Z' },
        ],
        error: null,
      },
      { data: 2, error: null },
    ])

    const { GET } = await import('@/app/api/chat-rooms/unread-count/route')
    const res = await GET()

    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toEqual({ unreadCount: 2 })
    expect(supabaseMock.rpc).toHaveBeenCalledWith('count_unread_messages', {
      p_user_id: USER.user_id,
      p_room_ids: ['room-2'],
      p_joined_ats: ['2026-03-22T01:00:00.000Z'],
    })
  })

  it('returns 500 when the RPC fails', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: [{ id: 'room-1' }], error: null },
      {
        data: [
          { chat_room_id: 'room-1', joined_at: '2026-03-22T00:00:00.000Z' },
        ],
        error: null,
      },
      { data: null, error: { message: 'boom' } },
    ])

    const { GET } = await import('@/app/api/chat-rooms/unread-count/route')
    const res = await GET()

    expect(res.status).toBe(500)
    await expect(res.json()).resolves.toEqual({ error: 'Failed to fetch unread count' })
  })
})
