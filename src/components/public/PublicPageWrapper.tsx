import { PublicHeader } from './PublicHeader'
import { PublicFooter } from './PublicFooter'

interface PublicPageWrapperProps {
  children: React.ReactNode
}

export function PublicPageWrapper({ children }: PublicPageWrapperProps) {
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
