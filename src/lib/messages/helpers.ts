// ── Response types ─────────────────────────────────────────────────────

export interface LastMessageInfo {
  content: string
  senderUserId: string
  senderDisplayName: string
  createdAt: string
  hasAttachment: boolean
}

export interface ChatRoomListItemResponse {
  id: string
  projectId: string
  projectTitle: string
  companyIds: string[]
  companyNames: string[]
  participantUserIds: string[]
  lastMessage: LastMessageInfo | null
  unreadCount: number
  createdAt: string
}

export interface ChatRoomClosureState {
  pendingRequestId: string | null
  requesterCompanyId: string | null
}

export interface ChatRoomDetailResponse {
  id: string
  projectId: string
  projectTitle: string
  companyIds: string[]
  companies: { id: string; name: string; logoUrl: string | null }[]
  participants: {
    id: string
    displayName: string
    avatarUrl: string | null
    companyId: string
    companyName: string
  }[]
  createdAt: string
  messagingClosedAt: string | null
  closure: ChatRoomClosureState
}

export interface MessageResponse {
  id: string
  chatRoomId: string
  messageKind: 'user' | 'system'
  senderUserId: string
  senderDisplayName: string
  senderAvatarUrl: string | null
  senderCompanyId: string
  senderCompanyName: string
  content: string
  attachmentUrls: string[]
  readByUserIds: string[]
  createdAt: string
}

// ── Converters ────────────────────────────────────────────────────────

/** 最終メッセージ時刻（無ければルーム作成時刻）が新しい順。同時刻は id で安定ソート。 */
export function sortChatRoomsByLatestActivity(
  rooms: ChatRoomListItemResponse[]
): ChatRoomListItemResponse[] {
  const activityMs = (room: ChatRoomListItemResponse): number => {
    const iso = room.lastMessage?.createdAt ?? room.createdAt
    const t = new Date(iso).getTime()
    return Number.isFinite(t) ? t : 0
  }

  return [...rooms].sort((a, b) => {
    const diff = activityMs(b) - activityMs(a)
    if (diff !== 0) return diff
    return b.id.localeCompare(a.id)
  })
}

export function chatRoomListItemToResponse(
  row: Record<string, unknown>,
  projectTitle: string,
  companyNames: string[],
  lastMessage: LastMessageInfo | null,
  unreadCount: number
): ChatRoomListItemResponse {
  return {
    id: row.id as string,
    projectId: row.project_id as string,
    projectTitle,
    companyIds: (row.company_ids as string[]) ?? [],
    companyNames,
    participantUserIds: (row.participant_user_ids as string[]) ?? [],
    lastMessage,
    unreadCount,
    createdAt: row.created_at as string,
  }
}

export function chatRoomDetailToResponse(
  row: Record<string, unknown>,
  projectTitle: string,
  companies: { id: string; name: string; logoUrl: string | null }[],
  participants: {
    id: string
    displayName: string
    avatarUrl: string | null
    companyId: string
    companyName: string
  }[],
  closure: ChatRoomClosureState,
  messagingClosedAt: string | null
): ChatRoomDetailResponse {
  return {
    id: row.id as string,
    projectId: row.project_id as string,
    projectTitle,
    companyIds: (row.company_ids as string[]) ?? [],
    companies,
    participants,
    createdAt: row.created_at as string,
    messagingClosedAt,
    closure,
  }
}

export interface SenderInfo {
  displayName: string
  avatarUrl: string | null
  companyId: string
  companyName: string
}

export function messageToResponse(
  row: Record<string, unknown>,
  senderInfo: SenderInfo,
  signedUrls: string[]
): MessageResponse {
  return {
    id: row.id as string,
    chatRoomId: row.chat_room_id as string,
    messageKind: row.message_kind === 'system' ? 'system' : 'user',
    senderUserId: row.sender_user_id as string,
    senderDisplayName: senderInfo.displayName,
    senderAvatarUrl: senderInfo.avatarUrl,
    senderCompanyId: senderInfo.companyId,
    senderCompanyName: senderInfo.companyName,
    content: row.content as string,
    attachmentUrls: signedUrls.length > 0 ? signedUrls : ((row.attachment_urls as string[]) ?? []),
    readByUserIds: (row.read_by_user_ids as string[]) ?? [],
    createdAt: row.created_at as string,
  }
}
