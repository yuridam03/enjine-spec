import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser } from '@/lib/auth/session'

export default async function AntiSocialCheckCancelPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect('/auth/login')
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md rounded-lg border border-stone-200 bg-white p-6 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-stone-100">
          <svg
            className="h-6 w-6 text-stone-500"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </div>
        <h1 className="font-serif text-lg font-semibold text-stone-900">申し込みキャンセル</h1>
        <p className="mt-2 text-sm text-stone-600">
          反社チェックの申し込みがキャンセルされました。
        </p>
        <Link
          href="/company"
          className="mt-6 block w-full rounded-lg bg-brand-primary px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-primary-hover"
        >
          企業情報に戻る
        </Link>
      </div>
    </div>
  )
}
