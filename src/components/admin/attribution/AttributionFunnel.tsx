import type { AttributionFunnelSummary } from '@/lib/admin/attribution/types'

type AttributionFunnelProps = {
  funnel: AttributionFunnelSummary
}

const FUNNEL_STEPS = [
  { label: '初回流入', valueKey: 'firstTouchUsers' },
  { label: '登録完了', valueKey: 'signedUpUsers' },
  { label: '成立', valueKey: 'matchedUsers' },
] as const

export default function AttributionFunnel({ funnel }: AttributionFunnelProps) {
  const maxValue = Math.max(funnel.firstTouchUsers, funnel.signedUpUsers, funnel.matchedUsers, 1)

  return (
    <section className="bg-white rounded-lg shadow-sm border border-stone-200 p-5">
      <h2 className="font-serif text-lg font-semibold text-stone-900">ユーザーの流れ</h2>
      <div className="mt-4 space-y-4">
        {FUNNEL_STEPS.map((step) => {
          const value = funnel[step.valueKey]
          const width = `${Math.max((value / maxValue) * 100, value > 0 ? 18 : 0)}%`

          return (
            <div key={step.label}>
              <div className="mb-2 flex items-center justify-between text-sm text-stone-600">
                <span>{step.label}</span>
                <span className="font-medium text-stone-900">{value}</span>
              </div>
              <div className="h-3 rounded-full bg-stone-100">
                <div className="h-3 rounded-full bg-brand-primary" style={{ width }} />
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
