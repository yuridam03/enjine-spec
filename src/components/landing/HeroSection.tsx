import Link from 'next/link'

export function HeroSection() {
  return (
    <section className="bg-white">
      <div className="max-w-6xl mx-auto px-4 py-16 md:py-24 flex flex-col md:flex-row items-center gap-12">
        {/* Text */}
        <div className="flex-1 text-center md:text-left">
          <h1 className="font-serif text-4xl md:text-5xl font-bold text-stone-900 leading-tight">
            建設業の仲間を、ここで見つけよう
          </h1>
          <p className="mt-6 text-lg text-stone-600 max-w-lg">
            企業と職人をつなぐマッチングプラットフォーム。信頼できるパートナーを見つけ、建設業界をもっと活発に。
          </p>
          <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center md:justify-start">
            <Link
              href="/auth/login"
              className="inline-flex items-center justify-center rounded-lg bg-line-green px-8 py-3 text-lg font-semibold text-white hover:opacity-90 transition-opacity"
            >
              LINEで無料登録
            </Link>
            <Link
              href="/companies"
              className="inline-flex items-center justify-center rounded-lg border border-stone-300 px-8 py-3 text-lg text-stone-700 hover:bg-stone-50 transition-colors"
            >
              企業を探す
            </Link>
          </div>
        </div>

        {/* Decorative visual */}
        <div className="flex-1 hidden md:flex items-center justify-center" aria-hidden="true">
          <div className="relative w-72 h-72">
            <div className="absolute inset-0 rounded-full bg-brand-primary/5" />
            <div className="absolute top-8 left-8 w-56 h-56 rounded-full bg-brand-primary/10" />
            <div className="absolute top-16 left-16 w-40 h-40 rounded-full bg-brand-primary/15 flex items-center justify-center">
              <svg className="w-16 h-16 text-brand-primary" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75M6.75 21v-3.375c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21M3 3h12m-.75 4.5H21m-3.75 0h.008v.008h-.008V7.5Zm0 3h.008v.008h-.008v-.008Zm0 3h.008v.008h-.008v-.008Z" />
              </svg>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
