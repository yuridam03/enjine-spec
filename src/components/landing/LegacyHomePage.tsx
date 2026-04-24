import Link from 'next/link'
import { PublicHeader } from '@/components/public/PublicHeader'
import { PublicFooter } from '@/components/public/PublicFooter'
import { HeroSection } from '@/components/landing/HeroSection'
import { FeaturesSection } from '@/components/landing/FeaturesSection'
import { HowItWorksSection } from '@/components/landing/HowItWorksSection'
import { StatsSection } from '@/components/landing/StatsSection'

/**
 * Backup of the original top page composition before the headerless landing page change.
 */
export function LegacyHomePage() {
  return (
    <>
      <PublicHeader />
      <main>
        <HeroSection />
        <FeaturesSection />
        <HowItWorksSection />
        <StatsSection />

        <section className="bg-brand-primary py-16">
          <div className="mx-auto max-w-4xl px-4 text-center">
            <h2 className="font-serif text-2xl font-bold text-white md:text-3xl">
              今すぐ始めよう
            </h2>
            <p className="mt-4 text-red-200">
              LINEアカウントで簡単登録。すぐに企業・案件を探せます。
            </p>
            <Link
              href="/auth/login"
              className="mt-8 inline-flex items-center justify-center rounded-lg bg-white px-8 py-3 text-lg font-semibold text-brand-primary transition-colors hover:bg-stone-100"
            >
              LINEで無料登録
            </Link>
          </div>
        </section>
      </main>
      <PublicFooter />
    </>
  )
}
