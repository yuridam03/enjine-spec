'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { MessageThread } from '@/components/messages/MessageThread'
import { ParticipantList } from '@/components/messages/ParticipantList'
import { ReportToAdminModal } from '@/components/messages/ReportToAdminModal'
import { RoomClosureModal } from '@/components/messages/RoomClosureModal'
import type { ChatRoomDetailResponse } from '@/lib/messages/helpers'

export default function ChatRoomPage() {
  const params = useParams()
  const router = useRouter()
  const chatRoomId = params.chatRoomId as string

  const [chatRoom, setChatRoom] = useState<ChatRoomDetailResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showParticipants, setShowParticipants] = useState(false)
  const [currentUserId, setCurrentUserId] = useState('')
  const [currentUserCompanyId, setCurrentUserCompanyId] = useState('')
  const [isCurrentUserLoading, setIsCurrentUserLoading] = useState(true)
  const [currentUserLoadError, setCurrentUserLoadError] = useState<string | null>(null)
  const [isDesktopViewport, setIsDesktopViewport] = useState(false)
  const previousOverflowRef = useRef<string | null>(null)
  const [reportModalOpen, setReportModalOpen] = useState(false)
  const [closureModalOpen, setClosureModalOpen] = useState(false)
  const [closureActionLoading, setClosureActionLoading] = useState(false)

  const fetchChatRoom = useCallback(async () => {
    try {
      const res = await fetch(`/api/chat-rooms/${chatRoomId}`)
      if (res.status === 403) {
        setError('このチャットルームへのアクセス権がありません')
        return
      }
      if (res.status === 404) {
        setError('チャットルームが見つかりません')
        return
      }
      if (!res.ok) throw new Error('Failed to fetch')
      const data = await res.json()
      setChatRoom(data.chatRoom)
    } catch {
      setError('チャットルームの読み込みに失敗しました')
    } finally {
      setIsLoading(false)
    }
  }, [chatRoomId])

  // Fetch current user info
  useEffect(() => {
    let cancelled = false

    fetch('/api/users/me')
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return

        if (data.user) {
          setCurrentUserId(data.user.id)
          setCurrentUserCompanyId(data.user.companyId)
          setCurrentUserLoadError(null)
        } else {
          setCurrentUserLoadError('ユーザー情報の読み込みに失敗しました')
        }
      })
      .catch(() => {
        if (cancelled) return
        setCurrentUserLoadError('ユーザー情報の読み込みに失敗しました')
      })
      .finally(() => {
        if (!cancelled) {
          setIsCurrentUserLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    fetchChatRoom()
  }, [fetchChatRoom])

  useEffect(() => {
    const mediaQuery = window.matchMedia('(min-width: 1024px)')
    const updateViewportMode = (event?: MediaQueryListEvent) => {
      setIsDesktopViewport(event?.matches ?? mediaQuery.matches)
    }

    updateViewportMode()
    mediaQuery.addEventListener('change', updateViewportMode)

    return () => {
      mediaQuery.removeEventListener('change', updateViewportMode)
    }
  }, [])

  useEffect(() => {
    if (!showParticipants || isDesktopViewport) {
      document.body.style.overflow = previousOverflowRef.current ?? ''
      previousOverflowRef.current = null
      return
    }

    previousOverflowRef.current = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = previousOverflowRef.current ?? ''
      previousOverflowRef.current = null
    }
  }, [isDesktopViewport, showParticipants])

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center supports-[height:100dvh]:min-h-[100dvh]">
        <p className="text-stone-500">読み込み中...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 supports-[height:100dvh]:min-h-[100dvh]">
        <p className="text-stone-600">{error}</p>
        <button
          onClick={() => router.push('/messages')}
          className="text-brand-primary hover:text-brand-primary text-sm"
        >
          メッセージ一覧に戻る
        </button>
      </div>
    )
  }

  if (!chatRoom) return null

  const messagingClosed = Boolean(chatRoom.messagingClosedAt)
  const pendingClosureId = chatRoom.closure.pendingRequestId
  const pendingRequesterCompanyId = chatRoom.closure.requesterCompanyId
  const awaitingOtherApproval =
    Boolean(pendingClosureId) &&
    pendingRequesterCompanyId === currentUserCompanyId &&
    !messagingClosed
  const canRespondToClosure =
    Boolean(pendingClosureId) &&
    Boolean(pendingRequesterCompanyId) &&
    pendingRequesterCompanyId !== currentUserCompanyId &&
    !messagingClosed

  const respondClosure = async (decision: 'approve' | 'reject') => {
    if (!pendingClosureId) return
    if (!confirm(decision === 'approve' ? '終了申請を承認し、トークルームを終了しますか？' : '終了申請を拒否しますか？')) {
      return
    }
    setClosureActionLoading(true)
    try {
      const res = await fetch(`/api/chat-rooms/${chatRoomId}/closure/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: pendingClosureId, decision }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        alert(typeof data.error === 'string' ? data.error : '処理に失敗しました')
        return
      }
      await fetchChatRoom()
    } catch {
      alert('処理に失敗しました')
    } finally {
      setClosureActionLoading(false)
    }
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-stone-50 supports-[height:100dvh]:h-[100dvh]">
      {/* Header */}
      <div className="bg-white border-b border-stone-200 px-4 py-3 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => router.push('/messages')}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-stone-200 text-stone-500 transition-colors hover:border-stone-300 hover:text-stone-700"
            aria-label="メッセージ一覧に戻る"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div className="min-w-0">
            <h1 className="font-serif text-base font-bold text-stone-900 truncate">
              {chatRoom.projectTitle}
            </h1>
            <p className="text-xs text-stone-500 truncate">
              {chatRoom.companies.map((c) => c.name).join(' / ')}
            </p>
          </div>
        </div>
        <div className="flex flex-shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setReportModalOpen(true)}
            className="inline-flex min-h-11 items-center rounded-full border border-stone-200 px-3 text-xs font-medium text-stone-600 transition-colors hover:border-stone-300 hover:bg-stone-50 hover:text-stone-900"
          >
            通報
          </button>
          {!messagingClosed && (
            <button
              type="button"
              onClick={() => setClosureModalOpen(true)}
              className="inline-flex min-h-11 items-center rounded-full border border-stone-200 px-3 text-xs font-medium text-stone-600 transition-colors hover:border-stone-300 hover:bg-stone-50 hover:text-stone-900"
            >
              ルームを終了
            </button>
          )}
          <button
            onClick={() => setShowParticipants(!showParticipants)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-stone-200 p-1 text-stone-500 transition-colors hover:border-stone-300 hover:text-stone-700"
            title="参加者"
            aria-label={showParticipants ? '参加者を閉じる' : '参加者を表示する'}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </button>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Message thread */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {messagingClosed && (
            <div className="flex-shrink-0 border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-900 sm:text-sm">
              このトークルームは終了しています。メッセージの閲覧のみ可能です。
            </div>
          )}
          {awaitingOtherApproval && (
            <div className="flex-shrink-0 border-b border-stone-200 bg-stone-100 px-4 py-2 text-center text-xs text-stone-700 sm:text-sm">
              終了申請を送信しました。相手の承認をお待ちください。
            </div>
          )}
          {canRespondToClosure && (
            <div className="flex-shrink-0 border-b border-brand-primary-light bg-brand-primary-light/30 px-4 py-3">
              <p className="text-center text-xs text-stone-800 sm:text-sm">
                相手からトークルームの終了申請が届いています。承認すると送受信ができなくなります（閲覧は可能です）。
              </p>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:justify-center">
                <button
                  type="button"
                  disabled={closureActionLoading}
                  onClick={() => void respondClosure('approve')}
                  className="inline-flex min-h-11 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-medium text-white hover:bg-brand-primary-hover disabled:opacity-50"
                >
                  {closureActionLoading ? '処理中...' : '承認する'}
                </button>
                <button
                  type="button"
                  disabled={closureActionLoading}
                  onClick={() => void respondClosure('reject')}
                  className="inline-flex min-h-11 items-center justify-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-50"
                >
                  拒否する
                </button>
              </div>
            </div>
          )}
          {isCurrentUserLoading ? (
            <div className="flex min-h-0 flex-1 items-center justify-center">
              <p className="text-sm text-stone-500">ユーザー情報を読み込み中...</p>
            </div>
          ) : currentUserLoadError ? (
            <div className="flex min-h-0 flex-1 items-center justify-center px-4 text-center">
              <p className="text-sm text-stone-500">{currentUserLoadError}</p>
            </div>
          ) : currentUserId ? (
            <MessageThread
              chatRoomId={chatRoomId}
              currentUserId={currentUserId}
              messagingReadOnly={messagingClosed}
            />
          ) : (
            <div className="flex min-h-0 flex-1 items-center justify-center px-4 text-center">
              <p className="text-sm text-stone-500">ユーザー情報の読み込みに失敗しました</p>
            </div>
          )}
        </div>

        {/* Participant sidebar */}
        {showParticipants && (
          <>
            <button
              type="button"
              onClick={() => setShowParticipants(false)}
              className="fixed inset-0 z-30 bg-stone-950/20 lg:hidden"
              aria-label="参加者パネルを閉じる"
            />
            <div className="fixed inset-y-0 right-0 z-40 flex w-64 max-w-[calc(100vw-1rem)] min-h-0 flex-col overflow-hidden border-l border-stone-200 bg-white shadow-xl lg:static lg:z-0 lg:w-64 lg:max-w-none lg:flex-shrink-0 lg:shadow-none">
              <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3 lg:hidden">
                <p className="text-sm font-semibold text-stone-900">参加者</p>
                <button
                  type="button"
                  onClick={() => setShowParticipants(false)}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-stone-200 text-stone-600 transition-colors hover:border-stone-300 hover:text-stone-900"
                  aria-label="参加者パネルを閉じる"
                >
                  <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.5}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>
              <div className="min-h-0 overflow-y-auto p-4">
                <ParticipantList
                  chatRoomId={chatRoomId}
                  participants={chatRoom.participants}
                  currentUserId={currentUserId}
                  currentUserCompanyId={currentUserCompanyId}
                  companyIds={chatRoom.companyIds}
                  onParticipantsChanged={fetchChatRoom}
                />
              </div>
            </div>
          </>
        )}
      </div>

      <ReportToAdminModal
        isOpen={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        chatRoomId={chatRoomId}
        projectTitle={chatRoom.projectTitle}
      />
      <RoomClosureModal
        isOpen={closureModalOpen}
        onClose={() => setClosureModalOpen(false)}
        chatRoomId={chatRoomId}
        onRequested={() => void fetchChatRoom()}
      />
    </div>
  )
}
