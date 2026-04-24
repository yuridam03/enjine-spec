import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth/session'

export const dynamic = 'force-dynamic'

const ERROR_MESSAGES: Record<string, string> = {
  line_denied: 'LINEログインがキャンセルされました',
  line_auth_failed: '認証に失敗しました。再度お試しください',
  line_unlink_failed: 'LINE連携の解除に失敗しました。時間をおいて再度お試しください',
  google_denied: 'Googleログインがキャンセルされました',
  google_auth_failed: 'Google認証に失敗しました。再度お試しください',
  apple_denied: 'Appleサインインがキャンセルされました',
  apple_auth_failed: 'Apple認証に失敗しました。再度お試しください',
}

const NOTICE_MESSAGES: Record<string, string> = {
  line_unlinked: 'LINEログインの認可を解除しました',
}

function GoogleIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      className="h-6 w-6"
      aria-hidden="true"
    >
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  )
}

function AppleIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="h-6 w-6"
      aria-hidden="true"
    >
      <path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
    </svg>
  )
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string }>
}) {
  const user = await getCurrentUser()
  if (user) {
    if (user.phone_verified && user.company_id) {
      redirect('/dashboard')
    }
    redirect('/auth/register')
  }

  const params = await searchParams
  const errorKey = params.error
  const noticeKey = params.notice
  const errorMessage = errorKey
    ? ERROR_MESSAGES[errorKey] ?? '認証エラーが発生しました。再度お試しください'
    : null
  const noticeMessage = noticeKey ? NOTICE_MESSAGES[noticeKey] ?? null : null

  return (
    <div className="flex min-h-screen items-center justify-center bg-stone-50 p-4">
      <div className="w-full max-w-[400px] text-center">
        <div className="mb-8">
          <h1 className="font-serif text-3xl font-bold text-stone-900">建設円陣</h1>
          <p className="mt-2 text-sm text-stone-600">
            建設業界の企業間マッチングプラットフォーム
          </p>
        </div>

        {noticeMessage && (
          <div className="mb-6 rounded-md border border-emerald-200 bg-emerald-50 p-3">
            <p className="text-sm text-emerald-700">{noticeMessage}</p>
          </div>
        )}

        {errorMessage && (
          <div className="mb-6 rounded-md border border-red-200 bg-red-50 p-3">
            <p className="text-sm text-red-700">{errorMessage}</p>
          </div>
        )}

        <div className="space-y-3">
          <a
            href="/api/auth/line/login"
            className="inline-flex w-full items-center justify-center gap-3 rounded-md px-6 py-3 text-base font-semibold text-white transition-colors hover:opacity-90"
            style={{ backgroundColor: '#06C755' }}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="currentColor"
              className="h-6 w-6"
            >
              <path d="M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.346 0 .627.285.627.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.346 0 .628.285.628.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314" />
            </svg>
            LINEでログイン
          </a>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-stone-300" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-stone-50 px-4 text-stone-500">または</span>
            </div>
          </div>

          <a
            href="/api/auth/google/login"
            className="inline-flex w-full items-center justify-center gap-3 rounded-md border border-stone-300 bg-white px-6 py-3 text-base font-semibold text-stone-700 transition-colors hover:bg-stone-50"
            aria-label="Googleアカウントでログイン"
          >
            <GoogleIcon />
            Googleでログイン
          </a>

          <a
            href="/api/auth/apple/login"
            className="inline-flex w-full items-center justify-center gap-3 rounded-md bg-black px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-stone-800"
            aria-label="Appleアカウントでサインイン"
          >
            <AppleIcon />
            Appleでサインイン
          </a>
        </div>

        <p className="mt-6 text-xs text-stone-400">
          ログインすることで利用規約に同意したものとみなされます
        </p>
      </div>
    </div>
  )
}
