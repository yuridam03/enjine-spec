type AttributionBreakdownTableProps = {
  title: string
  rows: Array<{
    label: string
    firstTouchUsers: number
    signedUpUsers: number
    matchedUsers: number
    signupConversionRate: number
    matchConversionRate: number
  }>
}

function formatRate(rate: number) {
  return `${Math.round(rate * 100)}%`
}

export default function AttributionBreakdownTable({
  title,
  rows,
}: AttributionBreakdownTableProps) {
  return (
    <section className="bg-white rounded-lg shadow-sm border border-stone-200 overflow-hidden">
      <div className="border-b border-stone-200 px-5 py-4">
        <h2 className="font-serif text-lg font-semibold text-stone-900">{title}</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[42rem]">
          <thead className="bg-stone-50 border-b border-stone-200">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase text-stone-500">項目</th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase text-stone-500">流入</th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase text-stone-500">登録</th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase text-stone-500">成立</th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase text-stone-500">登録率</th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase text-stone-500">成立率</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-200">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-sm text-stone-500">
                  該当データはありません
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.label} className="hover:bg-stone-50">
                  <td className="px-4 py-3 text-sm font-medium text-stone-900">{row.label}</td>
                  <td className="px-4 py-3 text-sm text-stone-600">{row.firstTouchUsers}</td>
                  <td className="px-4 py-3 text-sm text-stone-600">{row.signedUpUsers}</td>
                  <td className="px-4 py-3 text-sm text-stone-600">{row.matchedUsers}</td>
                  <td className="px-4 py-3 text-sm text-stone-600">{formatRate(row.signupConversionRate)}</td>
                  <td className="px-4 py-3 text-sm text-stone-600">{formatRate(row.matchConversionRate)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}
