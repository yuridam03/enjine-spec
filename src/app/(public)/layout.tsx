import { PublicHeader } from '@/components/public/PublicHeader'
import { PublicFooter } from '@/components/public/PublicFooter'

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <>
      <PublicHeader />
      <main className="max-w-4xl mx-auto px-4 py-8">
        {children}
      </main>
      <PublicFooter />
    </>
  )
}
