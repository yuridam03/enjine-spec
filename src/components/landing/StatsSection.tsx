const stats = [
  { value: '100+', label: '登録企業数' },
  { value: '500+', label: '公開案件数' },
  { value: '98%', label: '利用者満足度' },
]

export function StatsSection() {
  return (
    <section className="bg-background py-16 md:py-24">
      <div className="max-w-6xl mx-auto px-4">
        <h2 className="font-serif text-2xl md:text-3xl font-bold text-center text-stone-900">
          多くの建設企業に選ばれています
        </h2>
        <div className="mt-12 grid grid-cols-1 sm:grid-cols-3 gap-8 text-center">
          {stats.map((stat) => (
            <div key={stat.label}>
              <p className="text-4xl font-bold text-brand-secondary">
                {stat.value}
              </p>
              <p className="mt-2 text-stone-600">{stat.label}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
