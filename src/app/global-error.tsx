'use client'

import * as Sentry from '@sentry/nextjs'
import Link from 'next/link'
import { useEffect } from 'react'

type GlobalErrorProps = {
  error: Error & { digest?: string }
  reset: () => void
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    Sentry.captureException(error)
  }, [error])

  return (
    <html lang="ja">
      <body className="min-h-screen bg-stone-50 text-stone-900">
        <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-6 px-6 text-center">
          <div className="space-y-3">
            <p className="text-sm font-medium uppercase tracking-[0.24em] text-brand-primary">System Error</p>
            <h1 className="font-serif text-4xl font-semibold">予期しないエラーが発生しました</h1>
            <p className="text-sm leading-7 text-stone-600">
              しばらく待ってから再度お試しください。問題が続く場合は、時間を空けてトップページからやり直してください。
            </p>
            {error.digest ? <p className="text-xs text-stone-500">Error ID: {error.digest}</p> : null}
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              className="rounded-full bg-brand-primary px-6 py-3 text-sm font-medium text-white transition hover:bg-brand-primary-dark"
              onClick={() => reset()}
              type="button"
            >
              もう一度試す
            </button>
            <Link
              className="rounded-full border border-stone-300 px-6 py-3 text-sm font-medium text-stone-700 transition hover:border-stone-400 hover:text-stone-900"
              href="/"
            >
              トップへ戻る
            </Link>
          </div>
        </main>
      </body>
    </html>
  )
}
