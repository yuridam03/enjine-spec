import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getAdminCompanyProfileRevisionDetail } from '@/lib/admin/company-profile-revisions/data'
import AdminCompanyProfileRevisionDetailClient from '@/components/admin/AdminCompanyProfileRevisionDetailClient'

export default async function AdminCompanyProfileRevisionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const revision = await getAdminCompanyProfileRevisionDetail(id)

  if (!revision) {
    notFound()
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          href="/admin/company-profile-revisions"
          className="text-sm text-brand-primary hover:underline"
        >
          ← 会社情報修正一覧へ戻る
        </Link>
        <h1 className="font-serif text-2xl font-bold text-stone-900">
          会社情報修正レビュー
        </h1>
      </div>

      <AdminCompanyProfileRevisionDetailClient revision={revision} />
    </div>
  )
}
