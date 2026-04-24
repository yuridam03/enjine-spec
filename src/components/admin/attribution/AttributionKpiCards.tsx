import type { AttributionFunnelSummary } from '@/lib/admin/attribution/types'

type AttributionKpiCardsProps = {
  funnel: AttributionFunnelSummary
}

const KPI_ITEMS = [
  { key: 'first-touch', label: '初回流入ユーザー', valueKey: 'firstTouchUsers' },
  { key: 'signup', label: '登録完了', valueKey: 'signedUpUsers' },
  { key: 'match', label: '成立ユーザー', valueKey: 'matchedUsers' },
] as const

export default function AttributionKpiCards({ funnel }: AttributionKpiCardsProps) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {KPI_ITEMS.map((item) => (
        <section
          key={item.key}
          data-testid={`attribution-kpi-card-${item.key}`}
          className="bg-white rounded-lg shadow-sm border border-stone-200 p-5"
        >
          <p className="text-sm text-stone-500">{item.label}</p>
          <p className="mt-2 text-3xl font-semibold text-stone-900">{funnel[item.valueKey]}</p>
        </section>
      ))}
    </div>
  )
}
