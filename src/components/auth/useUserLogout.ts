'use client'

import { useCallback, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

const LOGOUT_ERROR_MESSAGE = 'ログアウトに失敗しました。時間をおいて再度お試しください。'

export function useUserLogout() {
  const router = useRouter()
  const isPendingRef = useRef(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const clearError = useCallback(() => {
    setError(null)
  }, [])

  const logout = useCallback(async () => {
    if (isPendingRef.current) {
      return false
    }

    isPendingRef.current = true
    setIsSubmitting(true)
    setError(null)

    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' })
      if (!response.ok) {
        throw new Error('logout_failed')
      }

      router.push('/auth/login')
      router.refresh()
      return true
    } catch {
      setError(LOGOUT_ERROR_MESSAGE)
      return false
    } finally {
      isPendingRef.current = false
      setIsSubmitting(false)
    }
  }, [router])

  return {
    logout,
    isSubmitting,
    error,
    clearError,
  }
}

