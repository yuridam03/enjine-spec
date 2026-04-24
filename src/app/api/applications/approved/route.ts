import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'

export async function GET(_request: NextRequest) {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  const supabase = createAdminClient()
  const { data: projects, error: projectsError } = await supabase
    .from('projects')
    .select('id, title, description, location, start_date, end_date, compensation')
    .eq('company_id', user.company_id)

  if (projectsError) {
    return NextResponse.json({ error: 'Failed to fetch projects' }, { status: 500 })
  }

  if (!projects || projects.length === 0) {
    return NextResponse.json({ applications: [] })
  }

  const projectIds = projects.map((project) => project.id)
  const projectMap = new Map(projects.map((project) => [project.id, project]))

  const { data: applications, error: applicationsError } = await supabase
    .from('applications')
    .select('id, project_id, applicant_company_id')
    .eq('status', 'approved')
    .in('project_id', projectIds)

  if (applicationsError) {
    return NextResponse.json({ error: 'Failed to fetch applications' }, { status: 500 })
  }

  if (!applications || applications.length === 0) {
    return NextResponse.json({ applications: [] })
  }

  const applicantCompanyIds = [...new Set(applications.map((application) => application.applicant_company_id))]
  const { data: companies, error: companiesError } = await supabase
    .from('companies')
    .select('id, name')
    .in('id', applicantCompanyIds)

  if (companiesError) {
    return NextResponse.json({ error: 'Failed to fetch applicant companies' }, { status: 500 })
  }

  const companyMap = new Map((companies ?? []).map((company) => [company.id, company]))

  return NextResponse.json({
    applications: applications
      .map((application) => {
        const project = projectMap.get(application.project_id)
        const company = companyMap.get(application.applicant_company_id)
        if (!project || !company) return null
        return {
          id: application.id,
          project: {
            id: project.id,
            title: project.title,
            description: project.description ?? null,
            location: project.location ?? null,
            startDate: project.start_date ?? null,
            endDate: project.end_date ?? null,
            compensation: project.compensation ?? null,
          },
          applicantCompany: {
            id: company.id,
            name: company.name,
          },
        }
      })
      .filter(Boolean),
  })
}
