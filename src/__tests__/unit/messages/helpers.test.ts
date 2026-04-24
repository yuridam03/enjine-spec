/**
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest'
import {
  chatRoomListItemToResponse,
  chatRoomDetailToResponse,
  messageToResponse,
  sortChatRoomsByLatestActivity,
  type ChatRoomListItemResponse,
} from '@/lib/messages/helpers'

describe('chatRoomListItemToResponse', () => {
  it('converts DB row to camelCase response', () => {
    const row = {
      id: 'chrm_ABCDEFGHIJKLMNOPQRSTUv',
      project_id: 'prj_ABCDEFGHIJKLMNOPQRSTUv',
      company_ids: ['cmp_AAAAAAAAAAAAAAAAAAAAAA', 'cmp_BBBBBBBBBBBBBBBBBBBBBB'],
      participant_user_ids: ['usr_AAAAAAAAAAAAAAAAAAAAAA'],
      created_at: '2026-03-13T10:00:00.000Z',
    }
    const result = chatRoomListItemToResponse(
      row,
      'Test Project',
      ['Company A', 'Company B'],
      null,
      0
    )
    expect(result).toEqual({
      id: 'chrm_ABCDEFGHIJKLMNOPQRSTUv',
      projectId: 'prj_ABCDEFGHIJKLMNOPQRSTUv',
      projectTitle: 'Test Project',
      companyIds: ['cmp_AAAAAAAAAAAAAAAAAAAAAA', 'cmp_BBBBBBBBBBBBBBBBBBBBBB'],
      companyNames: ['Company A', 'Company B'],
      participantUserIds: ['usr_AAAAAAAAAAAAAAAAAAAAAA'],
      lastMessage: null,
      unreadCount: 0,
      createdAt: '2026-03-13T10:00:00.000Z',
    })
  })

  it('includes lastMessage when provided', () => {
    const row = {
      id: 'chrm_ABCDEFGHIJKLMNOPQRSTUv',
      project_id: 'prj_ABCDEFGHIJKLMNOPQRSTUv',
      company_ids: ['cmp_AAAAAAAAAAAAAAAAAAAAAA'],
      participant_user_ids: [],
      created_at: '2026-03-13T10:00:00.000Z',
    }
    const lastMessage = {
      content: 'Hello',
      senderUserId: 'usr_AAAAAAAAAAAAAAAAAAAAAA',
      senderDisplayName: 'Taro',
      createdAt: '2026-03-13T12:00:00.000Z',
      hasAttachment: false,
    }
    const result = chatRoomListItemToResponse(row, 'Project', ['Company'], lastMessage, 3)
    expect(result.lastMessage).toEqual(lastMessage)
    expect(result.unreadCount).toBe(3)
  })
})

describe('chatRoomDetailToResponse', () => {
  it('converts DB row to detail response', () => {
    const row = {
      id: 'chrm_ABCDEFGHIJKLMNOPQRSTUv',
      project_id: 'prj_ABCDEFGHIJKLMNOPQRSTUv',
      company_ids: ['cmp_AAAAAAAAAAAAAAAAAAAAAA'],
      participant_user_ids: ['usr_AAAAAAAAAAAAAAAAAAAAAA'],
      created_at: '2026-03-13T10:00:00.000Z',
    }
    const companies = [{ id: 'cmp_AAAAAAAAAAAAAAAAAAAAAA', name: 'Co A', logoUrl: null }]
    const participants = [{
      id: 'usr_AAAAAAAAAAAAAAAAAAAAAA',
      displayName: 'Taro',
      avatarUrl: null,
      companyId: 'cmp_AAAAAAAAAAAAAAAAAAAAAA',
      companyName: 'Co A',
    }]

    const result = chatRoomDetailToResponse(row, 'Test Project', companies, participants, {
      pendingRequestId: null,
      requesterCompanyId: null,
    }, null)
    expect(result.id).toBe('chrm_ABCDEFGHIJKLMNOPQRSTUv')
    expect(result.projectTitle).toBe('Test Project')
    expect(result.companies).toHaveLength(1)
    expect(result.participants).toHaveLength(1)
    expect(result.messagingClosedAt).toBeNull()
    expect(result.closure.pendingRequestId).toBeNull()
  })
})

describe('sortChatRoomsByLatestActivity', () => {
  function room(
    id: string,
    createdAt: string,
    lastCreated: string | null,
  ): ChatRoomListItemResponse {
    return {
      id,
      projectId: 'prj_x',
      projectTitle: 'P',
      companyIds: [],
      companyNames: [],
      participantUserIds: [],
      lastMessage: lastCreated
        ? {
            content: 'x',
            senderUserId: 'usr_x',
            senderDisplayName: 'A',
            createdAt: lastCreated,
            hasAttachment: false,
          }
        : null,
      unreadCount: 0,
      createdAt,
    }
  }

  it('orders by last message time descending when present', () => {
    const a = room('chrm_old', '2026-01-01T00:00:00.000Z', '2026-01-02T00:00:00.000Z')
    const b = room('chrm_new', '2026-01-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z')
    const sorted = sortChatRoomsByLatestActivity([a, b])
    expect(sorted.map((r) => r.id)).toEqual(['chrm_new', 'chrm_old'])
  })

  it('falls back to room createdAt when no last message', () => {
    const older = room('chrm_a', '2026-01-01T00:00:00.000Z', null)
    const newer = room('chrm_b', '2026-05-01T00:00:00.000Z', null)
    const sorted = sortChatRoomsByLatestActivity([older, newer])
    expect(sorted.map((r) => r.id)).toEqual(['chrm_b', 'chrm_a'])
  })

  it('prefers last message over room createdAt', () => {
    const noMsgNewRoom = room('chrm_empty', '2026-06-01T00:00:00.000Z', null)
    const oldRoomRecentMsg = room('chrm_active', '2020-01-01T00:00:00.000Z', '2026-06-15T00:00:00.000Z')
    const sorted = sortChatRoomsByLatestActivity([noMsgNewRoom, oldRoomRecentMsg])
    expect(sorted[0].id).toBe('chrm_active')
    expect(sorted[1].id).toBe('chrm_empty')
  })
})

describe('messageToResponse', () => {
  it('converts DB message row to response', () => {
    const row = {
      id: 'msg_ABCDEFGHIJKLMNOPQRSTUv',
      chat_room_id: 'chrm_ABCDEFGHIJKLMNOPQRSTUv',
      message_kind: 'system',
      sender_user_id: 'usr_AAAAAAAAAAAAAAAAAAAAAA',
      content: 'Hello',
      attachment_urls: [],
      read_by_user_ids: ['usr_AAAAAAAAAAAAAAAAAAAAAA'],
      created_at: '2026-03-13T10:00:00.000Z',
    }
    const senderInfo = {
      displayName: 'Taro',
      avatarUrl: null,
      companyId: 'cmp_AAAAAAAAAAAAAAAAAAAAAA',
      companyName: 'Co A',
    }
    const result = messageToResponse(row, senderInfo, [])
    expect(result).toEqual({
      id: 'msg_ABCDEFGHIJKLMNOPQRSTUv',
      chatRoomId: 'chrm_ABCDEFGHIJKLMNOPQRSTUv',
      messageKind: 'system',
      senderUserId: 'usr_AAAAAAAAAAAAAAAAAAAAAA',
      senderDisplayName: 'Taro',
      senderAvatarUrl: null,
      senderCompanyId: 'cmp_AAAAAAAAAAAAAAAAAAAAAA',
      senderCompanyName: 'Co A',
      content: 'Hello',
      attachmentUrls: [],
      readByUserIds: ['usr_AAAAAAAAAAAAAAAAAAAAAA'],
      createdAt: '2026-03-13T10:00:00.000Z',
    })
  })
})
