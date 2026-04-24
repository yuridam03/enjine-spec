import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { ProjectForm } from '@/components/projects/ProjectForm'

export default async function NewProjectPage() {
  const user = await getCurrentUser()
  if (!user || !user.phone_verified || !user.company_id) {
    redirect('/auth/login')
  }

  const supabase = createAdminClient()

  // Check company status — provisional companies cannot create projects (Req 4.7)
  const { data: company } = await supabase
    .from('companies')
    .select('status')
    .eq('id', user.company_id)
    .single()

  if (!company || company.status !== 'active') {
    redirect('/projects')
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <div className="space-y-4">
        <h1 className="font-serif text-xl font-bold text-stone-900">案件投稿</h1>
        <ProjectForm mode="create" />
      </div>
    </div>
  )
}
