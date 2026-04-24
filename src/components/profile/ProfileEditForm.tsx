'use client'

import { useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { QualificationsTagInput } from './QualificationsTagInput'

interface ProfileEditFormProps {
  user: {
    displayName: string
    jobCategory: string | null
    qualifications: string[]
  }
}

export function ProfileEditForm({ user }: ProfileEditFormProps) {
  const router = useRouter()
  const [displayName, setDisplayName] = useState(user.displayName)
  const [jobCategory, setJobCategory] = useState(user.jobCategory ?? '')
  const [qualifications, setQualifications] = useState<string[]>(user.qualifications)
  const [nameError, setNameError] = useState<string | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const validate = (): boolean => {
    if (!displayName.trim()) {
      setNameError('氏名は必須です')
      return false
    }
    if (displayName.trim().length > 100) {
      setNameError('氏名は100文字以内で入力してください')
      return false
    }
    setNameError(null)
    return true
  }

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault()
      if (isSubmitting) return
      if (!validate()) return

      setIsSubmitting(true)
      setServerError(null)
      setSuccessMessage(null)

      try {
        const body: Record<string, unknown> = {
          displayName: displayName.trim(),
          jobCategory: jobCategory.trim() || null,
          qualifications,
        }

        const res = await fetch('/api/users/me', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })

        if (res.ok) {
          setSuccessMessage('保存しました')
          router.refresh()
          return
        }

        if (res.status === 400) {
          const data = await res.json()
          setServerError(data.error || 'バリデーションエラーが発生しました')
        } else if (res.status === 401 || res.status === 403) {
          window.location.href = '/auth/login'
        } else {
          setServerError('保存に失敗しました。再度お試しください')
        }
      } catch {
        setServerError('通信エラーが発生しました')
      } finally {
        setIsSubmitting(false)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [displayName, jobCategory, qualifications, isSubmitting, router]
  )

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <h2 className="text-lg font-bold text-stone-900">プロフィール編集</h2>

      {serverError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3">
          <p className="text-sm text-red-700">{serverError}</p>
        </div>
      )}
      {successMessage && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3">
          <p className="text-sm text-green-700">{successMessage}</p>
        </div>
      )}

      <div>
        <label
          htmlFor="displayName"
          className="mb-1 block text-sm font-medium text-stone-700"
        >
          氏名 <span className="text-red-500">*</span>
        </label>
        <input
          id="displayName"
          type="text"
          value={displayName}
          onChange={(e) => {
            setDisplayName(e.target.value)
            setNameError(null)
            setServerError(null)
            setSuccessMessage(null)
          }}
          maxLength={100}
          placeholder="山田 太郎"
          className={`w-full rounded-md border px-4 py-3 text-base focus:outline-none focus:ring-1 ${
            nameError
              ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
              : 'border-stone-300 focus:border-brand-primary focus:ring-brand-primary'
          }`}
        />
        {nameError && <p className="mt-1 text-sm text-red-600">{nameError}</p>}
      </div>

      <div>
        <label
          htmlFor="jobCategory"
          className="mb-1 block text-sm font-medium text-stone-700"
        >
          職種
        </label>
        <input
          id="jobCategory"
          type="text"
          value={jobCategory}
          onChange={(e) => {
            setJobCategory(e.target.value)
            setServerError(null)
            setSuccessMessage(null)
          }}
          maxLength={100}
          placeholder="大工"
          className="w-full rounded-md border border-stone-300 px-4 py-3 text-base focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-stone-700">
          保有資格
        </label>
        <QualificationsTagInput
          value={qualifications}
          onChange={setQualifications}
          disabled={isSubmitting}
        />
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full rounded-lg bg-brand-primary px-4 py-3 text-base font-medium text-white hover:bg-brand-primary-hover disabled:bg-brand-primary/50"
      >
        {isSubmitting ? '保存中...' : '保存'}
      </button>
    </form>
  )
}
