import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { getCurrentUser } from '@/lib/auth/session'
import { fetchPublicJobPosting } from '@/lib/public/job-posting'
import { getBaseUrl } from '@/lib/seo/company'
import { PublicPageWrapper } from '@/components/public/PublicPageWrapper'
import { JobPostingPageContent } from '@/components/public/JobPostingPageContent'

export const dynamic = 'force-dynamic'

interface PageProps {
  params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params
  const jobPosting = await fetchPublicJobPosting(id)

  if (!jobPosting) {
    return { title: '求人が見つかりません | 建設円陣' }
  }

  const baseUrl = getBaseUrl()
  return {
    title: `${jobPosting.title} | 求人一覧 | 建設円陣`,
    description: jobPosting.description,
    alternates: {
      canonical: `${baseUrl}/jobs/${jobPosting.id}`,
    },
  }
}

export default async function PublicJobPostingPage({ params }: PageProps) {
  const user = await getCurrentUser()
  const { id } = await params
  const jobPosting = await fetchPublicJobPosting(id)

  if (!jobPosting) {
    notFound()
  }

  const content = <JobPostingPageContent jobPosting={jobPosting} showAuthCta={!user} />

  if (!user || !user.phone_verified) {
    return <PublicPageWrapper>{content}</PublicPageWrapper>
  }

  return <div className="mx-auto max-w-4xl px-4 py-8">{content}</div>
}

export function generateStaticParams() {
  return []
}
