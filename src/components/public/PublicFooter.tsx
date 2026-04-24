import Link from 'next/link'
import { SiteLogo } from '@/components/branding/SiteLogo'

export function PublicFooter() {
  return (
    <footer className="bg-stone-50 border-t border-stone-200 mt-12">
      <div className="max-w-7xl mx-auto px-4 py-10">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6">
          {/* Service info */}
          <div>
            <Link href="/" className="inline-flex items-center" aria-label="建設円陣">
              <SiteLogo size="footer" />
            </Link>
            <p className="mt-1 text-sm text-stone-500">
              建設業界の企業間マッチングプラットフォーム
            </p>
          </div>

          {/* Links */}
          <div className="flex flex-col gap-2 text-sm">
            <Link
              href="/terms"
              className="inline-flex min-h-[44px] items-center text-stone-600 hover:text-stone-900"
            >
              利用規約
            </Link>
            <Link
              href="/privacypolicy"
              className="inline-flex min-h-[44px] items-center text-stone-600 hover:text-stone-900"
            >
              プライバシーポリシー
            </Link>
          </div>

          {/* CTA */}
          <div>
            <Link
              href="/auth/login"
              className="inline-flex min-h-[44px] items-center rounded-md bg-brand-primary px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-primary-hover"
            >
              無料で登録する
            </Link>
          </div>
        </div>

        {/* Copyright */}
        <div className="mt-8 border-t border-stone-200 pt-4 text-center text-xs text-stone-400">
          © {new Date().getFullYear()} 建設円陣. All rights reserved.
        </div>
      </div>
    </footer>
  )
}
