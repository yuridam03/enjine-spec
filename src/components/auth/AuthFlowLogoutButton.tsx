'use client'

import { useUserLogout } from '@/components/auth/useUserLogout'

interface AuthFlowLogoutButtonProps {
  className?: string
}

export default function AuthFlowLogoutButton({
  className = '',
}: AuthFlowLogoutButtonProps) {
  const { logout, isSubmitting, error, clearError } = useUserLogout()

  async function handleLogout() {
    clearError()
    await logout()
  }

  return (
    <div className={className}>
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => {
            void handleLogout()
          }}
          disabled={isSubmitting}
          className="inline-flex min-h-11 items-center justify-center rounded-md border border-stone-300 px-4 py-2 text-sm font-medium text-stone-600 transition-colors hover:border-stone-400 hover:text-stone-900 disabled:cursor-not-allowed disabled:border-stone-200 disabled:text-stone-400"
        >
          {isSubmitting ? 'ログアウト中...' : 'ログアウト'}
        </button>
      </div>
      {error && (
        <p className="mt-2 text-right text-sm text-red-600">{error}</p>
      )}
    </div>
  )
}

