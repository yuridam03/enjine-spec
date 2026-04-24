import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser } from '@/lib/auth/session'
import { PublicFooter } from '@/components/public/PublicFooter'
import { HeroSection } from '@/components/landing/HeroSection'
import { FeaturesSection } from '@/components/landing/FeaturesSection'
import { HowItWorksSection } from '@/components/landing/HowItWorksSection'
import { StatsSection } from '@/components/landing/StatsSection'

export default async function Home() {
  const user = await getCurrentUser()
  if (user && user.phone_verified) {
    redirect(user.company_id ? '/dashboard' : '/auth/register')
  }

  return (
    <>
      <main>
        <HeroSection />
        <FeaturesSection />
        <HowItWorksSection />
        <StatsSection />

        {/* Bottom CTA */}
        <section className="bg-brand-primary py-16">
          <div className="max-w-4xl mx-auto px-4 text-center">
            <h2 className="font-serif text-2xl md:text-3xl font-bold text-white">
              今すぐ始めよう
            </h2>
            <p className="mt-4 text-red-200">
              LINEアカウントで簡単登録。すぐに企業・案件を探せます。
            </p>
            <Link
              href="/auth/login"
              className="mt-8 inline-flex items-center justify-center rounded-lg bg-white px-8 py-3 text-lg font-semibold text-brand-primary hover:bg-stone-100 transition-colors"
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
