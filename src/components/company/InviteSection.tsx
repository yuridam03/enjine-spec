'use client'

import { useState, useCallback } from 'react'

interface InviteSectionProps {
  companyId: string
  initialInviteCode: string
  initialInviteUrl: string
}

export function InviteSection({
  companyId,
  initialInviteCode,
  initialInviteUrl,
}: InviteSectionProps) {
  const [inviteCode, setInviteCode] = useState(initialInviteCode)
  const [inviteUrl, setInviteUrl] = useState(initialInviteUrl)
  const [copied, setCopied] = useState<'code' | 'url' | null>(null)
  const [isRegenerating, setIsRegenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleCopy = useCallback(async (text: string, type: 'code' | 'url') => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(type)
      setTimeout(() => setCopied(null), 2000)
    } catch {
      // Fallback for older browsers
    }
  }, [])

  const handleRegenerate = useCallback(async () => {
    if (isRegenerating) return

    const confirmed = window.confirm(
      '招待コードを再生成すると、旧コードは無効になります。続けますか？'
    )
    if (!confirmed) return

    setIsRegenerating(true)
    setError(null)

    try {
      const res = await fetch(`/api/companies/${companyId}/invite/regenerate`, {
        method: 'POST',
      })

      if (res.ok) {
        const data = await res.json()
        setInviteCode(data.inviteCode)
        setInviteUrl(data.inviteUrl)
      } else if (res.status === 401 || res.status === 403) {
        window.location.href = '/auth/login'
      } else {
        setError('再生成に失敗しました。再度お試しください')
      }
    } catch {
      setError('通信エラーが発生しました')
    } finally {
      setIsRegenerating(false)
    }
  }, [companyId, isRegenerating])

  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4">
      <h3 className="mb-3 font-serif text-sm font-semibold text-stone-900">招待コード</h3>

      <div className="space-y-3">
        <div>
          <label className="mb-1 block text-xs text-stone-500">コード</label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={inviteCode}
              className="flex-1 rounded-md border border-stone-300 bg-stone-50 px-3 py-2 text-sm font-mono"
            />
            <button
              type="button"
              onClick={() => handleCopy(inviteCode, 'code')}
              className="rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-700 hover:bg-stone-50"
            >
              {copied === 'code' ? 'コピー済' : 'コピー'}
            </button>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs text-stone-500">招待リンク</label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={inviteUrl}
              className="flex-1 truncate rounded-md border border-stone-300 bg-stone-50 px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={() => handleCopy(inviteUrl, 'url')}
              className="rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-700 hover:bg-stone-50"
            >
              {copied === 'url' ? 'コピー済' : 'コピー'}
            </button>
          </div>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button
          type="button"
          onClick={handleRegenerate}
          disabled={isRegenerating}
          className="text-sm text-brand-primary hover:text-brand-primary disabled:text-stone-400"
        >
          {isRegenerating ? '再生成中...' : 'コードを再生成する'}
        </button>
      </div>
    </div>
  )
}
