import AttributionDashboardClient from '@/components/admin/attribution/AttributionDashboardClient'

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function AdminAttributionPage({ searchParams }: Props) {
  const initialSearchParams = await searchParams

  return (
    <AttributionDashboardClient
      initialSearchParams={initialSearchParams}
      emptyStateMessage="CV に紐づいた流入データはまだありません"
      blockedStateTitle="登録紐付けの整備が必要です"
    />
  )
}
