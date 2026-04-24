const businessSteps = [
  { number: '1', title: '無料で登録', description: 'LINEアカウントで簡単に登録。企業情報を入力するだけで始められます。' },
  { number: '2', title: '案件を投稿', description: '必要な職種・条件・期間を入力して案件を公開。' },
  { number: '3', title: '応募を確認・マッチング', description: '届いた応募を確認し、条件に合う職人・協力会社と取引開始。' },
]

const workerSteps = [
  { number: '1', title: '無料で登録', description: 'LINEアカウントで簡単に登録。スキルや経験を入力して準備完了。' },
  { number: '2', title: '企業・案件を検索', description: 'エリアや職種で案件を検索。企業の詳細や評価も確認できます。' },
  { number: '3', title: '応募・取引開始', description: '気になる案件に応募。企業からのスカウトを受けることも。' },
]

function StepList({ steps }: { steps: typeof businessSteps }) {
  return (
    <div className="space-y-6">
      {steps.map((step) => (
        <div key={step.title} className="flex items-start gap-4">
          <div className="flex-shrink-0 w-8 h-8 rounded-full bg-brand-primary text-white flex items-center justify-center text-sm font-bold">
            {step.number}
          </div>
          <div>
            <h4 className="font-semibold text-stone-900">{step.title}</h4>
            <p className="mt-1 text-sm text-stone-600">{step.description}</p>
          </div>
        </div>
      ))}
    </div>
  )
}

export function HowItWorksSection() {
  return (
    <section className="bg-white py-16 md:py-24">
      <div className="max-w-6xl mx-auto px-4">
        <h2 className="font-serif text-2xl md:text-3xl font-bold text-center text-stone-900">
          ご利用の流れ
        </h2>
        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-12">
          <div>
            <h3 className="text-xl font-bold text-stone-900 mb-6 text-center md:text-left">
              企業の方
            </h3>
            <StepList steps={businessSteps} />
          </div>
          <div>
            <h3 className="text-xl font-bold text-stone-900 mb-6 text-center md:text-left">
              職人・協力会社の方
            </h3>
            <StepList steps={workerSteps} />
          </div>
        </div>
      </div>
    </section>
  )
}
