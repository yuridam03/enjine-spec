import { redirect, notFound } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId } from '@/lib/id'
import { applicationListItemToResponse } from '@/lib/applications/helpers'
import { ApplicationList } from '@/components/applications/ApplicationList'

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function ApplicationsPage({ params }: PageProps) {
  const user = await getCurrentUser()
  if (!user || !user.phone_verified) {
    redirect('/auth/login')
  }
  if (!user.company_id) {
    redirect('/company/register')
  }

  const { id: projectId } = await params
  if (!isValidPrefixedId(projectId, 'prj')) {
    notFound()
  }

  const supabase = createAdminClient()

  // Verify project ownership
  const { data: project } = await supabase
    .from('projects')
    .select('id, company_id, title, status')
    .eq('id', projectId)
    .single()

  if (!project) {
    notFound()
  }
  if (project.company_id !== user.company_id) {
    notFound()
  }
  if (project.status === 'under_review') {
    redirect(`/projects/${projectId}`)
  }

  // Fetch applications
  const { data: applications } = await supabase
    .from('applications')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })

  if (!applications || applications.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="font-serif text-xl font-bold text-stone-900">
          応募管理: {project.title}
        </h1>
        <ApplicationList applications={[]} projectId={projectId} />
      </div>
    )
  }

  // Batch-fetch company profiles
  const companyIds = [...new Set(applications.map((a) => a.applicant_company_id))]
  const { data: companies } = await supabase
    .from('companies')
    .select(
      'id, name, address, specialties, strengths, business_category_large_codes, business_category_small_codes, receiving_interest, logo_url, average_rating, identity_verification_status, anti_social_check_status, referral_badge, website_url, capital_amount, instagram_url, facebook_url'
    )
    .in('id', companyIds)

  const companyMap = new Map(
    (companies ?? []).map((c: Record<string, unknown>) => [c.id as string, c])
  )

  // Batch-fetch assigned users
  const allUserIds = applications.flatMap((a) => a.assigned_user_ids ?? [])
  const uniqueUserIds = [...new Set(allUserIds)]

  let userMap = new Map<string, Record<string, unknown>>()
  if (uniqueUserIds.length > 0) {
    const { data: users } = await supabase
      .from('users')
      .select('id, display_name, job_category, qualifications, avatar_url, company_id')
      .in('id', uniqueUserIds)

    userMap = new Map(
      (users ?? []).map((u: Record<string, unknown>) => [u.id as string, u])
    )
  }

  // Build response
  const applicationItems = applications
    .map((app) => {
      const company = companyMap.get(app.applicant_company_id)
      if (!company) return null

      const assignedUsers = (app.assigned_user_ids ?? [])
        .map((uid: string) => userMap.get(uid))
        .filter((u): u is Record<string, unknown> =>
          u != null && u.company_id === app.applicant_company_id
        )

      return applicationListItemToResponse(app, company, assignedUsers)
    })
    .filter(Boolean) as ReturnType<typeof applicationListItemToResponse>[]

  return (
    <div className="space-y-4">
      <h1 className="font-serif text-xl font-bold text-stone-900">
        応募管理: {project.title}
      </h1>
      <ApplicationList applications={applicationItems} projectId={projectId} />
    </div>
  )
}
