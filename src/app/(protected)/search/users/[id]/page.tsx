import { notFound } from 'next/navigation'
import { fetchUserDetail } from '@/lib/search/helpers'
import { UserDetailView } from '@/components/search/UserDetailView'
import { isValidPrefixedId } from '@/lib/id'

interface UserDetailPageProps {
  params: Promise<{ id: string }>
}

export default async function UserDetailPage({ params }: UserDetailPageProps) {
  const { id } = await params

  if (!isValidPrefixedId(id, 'usr')) {
    notFound()
  }

  const data = await fetchUserDetail(id)
  if (!data) {
    notFound()
  }

  return <UserDetailView data={data} />
}
