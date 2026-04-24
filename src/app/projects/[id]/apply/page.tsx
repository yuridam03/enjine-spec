import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId } from '@/lib/id'
import { ApplyPageForm } from './ApplyPageForm'

interface PageProps {
  params: Promise<{ id: string }>
}

export const dynamic = 'force-dynamic'

export default async function ProjectApplyPage({ params }: PageProps) {
  const user = await getCurrentUser()
  if (!user || !user.phone_verified) {
    const { id } = await params
    redirect(`/auth/login?redirect=/projects/${encodeURIComponent(id)}/apply`)
  }

  const { id } = await params
  if (!isValidPrefixedId(id, 'prj')) {
    notFound()
  }

  if (!user.company_id) {
    return (
      <div className="mx-auto max-w-lg px-4 py-10">
        <p className="text-stone-700">応募するには企業に所属してください。</p>
        <Link href={`/projects/${id}`} className="mt-4 inline-block text-sm text-brand-primary">
          ← 案件に戻る
        </Link>
      </div>
    )
  }

  const supabase = createAdminClient()
  const { data: project, error } = await supabase
    .from('projects')
    .select('id, title, company_id, status, listing_paused')
    .eq('id', id)
    .single()

  if (error || !project) {
    notFound()
  }

  if (project.company_id === user.company_id) {
    redirect(`/projects/${id}`)
  }

  if (project.status !== 'published' || project.listing_paused) {
    notFound()
  }

  const { data: company } = await supabase
    .from('companies')
    .select('status')
    .eq('id', user.company_id)
    .single()

  if (company?.status !== 'active') {
    return (
      <div className="mx-auto max-w-lg px-4 py-10">
        <p className="text-stone-700">本登録企業のみ応募フォームをご利用いただけます。</p>
        <Link href={`/projects/${id}`} className="mt-4 inline-block text-sm text-brand-primary">
          ← 案件に戻る
        </Link>
      </div>
    )
  }

  const { data: application } = await supabase
    .from('applications')
    .select('status')
    .eq('project_id', id)
    .eq('applicant_company_id', user.company_id)
    .maybeSingle()

  if (application?.status) {
    const label =
      {
        pending: '応募済み（審査中）',
        approved: '応募承認済み',
        rejected: '応募見送り',
      }[application.status] ?? '応募済み'

    return (
      <div className="mx-auto max-w-lg px-4 py-10">
        <p className="rounded-lg border border-brand-primary bg-brand-primary-light px-4 py-3 text-center text-brand-primary">
          {label}
        </p>
        <Link href={`/projects/${id}`} className="mt-4 inline-block text-sm text-brand-primary">
          ← 案件に戻る
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-8">
      <h1 className="font-serif text-xl font-bold text-stone-900">応募フォーム（メッセージ送信）</h1>
      <p className="mt-1 text-sm text-stone-500">{project.title}</p>
      <div className="mt-6">
        <ApplyPageForm projectId={id} companyId={user.company_id} />
      </div>
      <Link href={`/projects/${id}`} className="mt-6 inline-block text-sm text-brand-primary">
        ← 案件に戻る
      </Link>
    </div>
  )
}
