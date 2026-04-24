import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser, getLatestUserRecord } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { companyRowToResponse } from '@/lib/companies/helpers'
import {
  applyCompanyProfileSnapshotToResponse,
} from '@/lib/companies/profile-revisions'
import { getCompanyEditableProfileState } from '@/lib/companies/profile-revision-service'
import { CompanyEditForm } from '@/components/company/CompanyEditForm'
import { LogoUploader } from '@/components/company/LogoUploader'
import { PhotoGallery } from '@/components/company/PhotoGallery'

export default async function CompanyEditPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/login')
  const dbUser = await getLatestUserRecord(user.user_id)
  if (!dbUser?.phone_verified) redirect('/auth/register')
  if (dbUser.role !== 'admin') redirect('/company')
  if (!dbUser.company_id) redirect('/dashboard')

  const supabase = createAdminClient()
  const { data: company } = await supabase
    .from('companies')
    .select('*')
    .eq('id', dbUser.company_id)
    .single()

  if (!company) redirect('/dashboard')

  const approvedCompany = companyRowToResponse(company)
  const {
    editableSnapshot,
    editableSnapshotVersion,
    activeRevisionSummary,
  } = await getCompanyEditableProfileState(supabase, company)
  const editableCompany = applyCompanyProfileSnapshotToResponse(
    approvedCompany,
    editableSnapshot,
  )

  return (
    <div className="space-y-8">
      <h1 className="font-serif text-xl font-bold text-stone-900">企業情報編集</h1>

      <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <p className="font-medium">ロゴ・施工実績画像は即時反映されます</p>
        <p className="mt-1">
          企業名・郵便番号・都道府県・市町村・番地・電話・メール・登録者名を変更した場合のみ、保存後に再審査へ回ります。上記以外の本文（建物名・URL・資本金・対応エリア・業種・強みなど）は審査なしで反映されます。
        </p>
      </div>

      <LogoUploader
        companyId={dbUser.company_id}
        currentLogoUrl={approvedCompany.logoUrl}
        companyName={approvedCompany.name}
      />

      <hr className="border-stone-200" />

      <CompanyEditForm
        company={editableCompany}
        companyId={dbUser.company_id}
        profileRevisionSummary={activeRevisionSummary}
        editableSnapshotVersion={editableSnapshotVersion}
      />

      <hr className="border-stone-200" />

      <PhotoGallery
        companyId={dbUser.company_id}
        initialPhotos={approvedCompany.photoUrls}
      />

      <div className="pt-4">
        <Link
          href="/company"
          className="block w-full rounded-lg border border-stone-300 px-4 py-3 text-center text-base font-medium text-stone-700 hover:bg-stone-50"
        >
          戻る
        </Link>
      </div>
    </div>
  )
}
