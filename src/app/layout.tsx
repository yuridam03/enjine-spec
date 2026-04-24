import type { Metadata } from 'next'
import { headers } from 'next/headers'
import localFont from 'next/font/local'
import './globals.css'
import { getCurrentUser } from '@/lib/auth/session'
import { AttributionTracker } from '@/components/attribution/AttributionTracker'
import AuthenticatedUserHeader from '@/components/navigation/AuthenticatedUserHeader'

const notoSansJP = localFont({
  variable: '--font-noto-sans-jp',
  display: 'swap',
  src: [
    {
      path: '../../public/fonts/NotoSansCJKjp-Light.otf',
      weight: '300',
      style: 'normal',
    },
    {
      path: '../../public/fonts/NotoSansCJKjp-Regular.otf',
      weight: '400',
      style: 'normal',
    },
    {
      path: '../../public/fonts/NotoSansCJKjp-Medium.otf',
      weight: '500',
      style: 'normal',
    },
    {
      path: '../../public/fonts/NotoSansCJKjp-Bold.otf',
      weight: '700',
      style: 'normal',
    },
  ],
})

const notoSerifJP = localFont({
  variable: '--font-noto-serif-jp',
  display: 'swap',
  src: [
    {
      path: '../../public/fonts/NotoSerifCJKjp-Medium.otf',
      weight: '500',
      style: 'normal',
    },
    {
      path: '../../public/fonts/NotoSerifCJKjp-SemiBold.otf',
      weight: '600',
      style: 'normal',
    },
    {
      path: '../../public/fonts/NotoSerifCJKjp-Bold.otf',
      weight: '700',
      style: 'normal',
    },
  ],
})

export const metadata: Metadata = {
  title: '建設円陣 | 建設業マッチングプラットフォーム',
  description: '建設円陣は、建設業の企業と職人をつなぐマッチングプラットフォームです。'
}

export default async function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode
}>) {
  const requestHeaders = await headers()
  const user = await getCurrentUser()
  const isAdminRoute = requestHeaders.get('x-admin-route') === '1'
  const shouldTrackAttribution = !user || !user.company_id

  return (
    <html lang="ja">
      <body className={`${notoSansJP.variable} ${notoSerifJP.variable} antialiased`}>
        {shouldTrackAttribution && <AttributionTracker />}
        {!isAdminRoute && user && user.phone_verified && <AuthenticatedUserHeader userId={user.user_id} />}
        {children}
      </body>
    </html>
  )
}
