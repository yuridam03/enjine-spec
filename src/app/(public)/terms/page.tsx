import type { Metadata } from 'next'

type TermsSection = {
  title: string
  body: string
}

const TERMS_SECTIONS: TermsSection[] = [
  {
    title: '第1条（目的）',
    body: '本規約は建設円陣、建設円陣PLUS、建設円陣ONEの利用条件を定めるものです。ユーザーは登録時の同意をもって本規約に基づく利用契約を締結します。',
  },
  {
    title: '第2条（定義）',
    body: '契約、ユーザー、ユーザー情報、通信機器など、本サービスで用いる主要な用語の意味を定めます。',
  },
  {
    title: '第3条（ユーザー登録）',
    body: '登録情報は正確かつ最新の内容を保つ必要があります。アカウントの譲渡、貸与、名義変更は認めません。',
  },
  {
    title: '第4条（利用料金）',
    body: '利用料金は当社が別途定める料金表に従います。途中解約時の返金は行いません。',
  },
  {
    title: '第5条（提供サービス）',
    body: '建設円陣JOBSでは求人・求職のマッチング、建設円陣ONEでは建設業者同士のマッチング機能を提供します。個別契約の成立や履行はユーザー間の責任で行ってください。',
  },
  {
    title: '第6条（禁止事項）',
    body: '知的財産権侵害、不正アクセス、自動操作ツールの利用、なりすまし、詐欺行為、労働者派遣や偽装請負に当たる行為などを禁止します。違反時は事前通知なく利用制限または退会処分を行う場合があります。',
  },
  {
    title: '第7条（解除・免責）',
    body: '重大な規約違反や反社会的勢力との関係が確認された場合、当社は通知なく契約を解除できます。サービスの完全性・正確性は保証せず、ユーザー間トラブルは当事者間で解決していただきます。',
  },
  {
    title: '第8条（個人情報・準拠法）',
    body: '個人情報はプライバシーポリシーに従って取り扱います。本規約には日本法を適用し、第一審の専属的合意管轄は名古屋地方裁判所とします。',
  },
]

export const metadata: Metadata = {
  title: '利用規約 | 建設円陣',
  description: '建設円陣の利用規約です。',
}

export default function TermsPage() {
  return (
    <article className="space-y-8">
      <header className="space-y-3 border-b border-stone-200 pb-6">
        <p className="text-sm text-stone-500">建設円陣、建設円陣PLUS、建設円陣ONE</p>
        <h1 className="font-serif text-3xl font-bold text-stone-900">利用規約</h1>
        <div className="space-y-1 text-sm text-stone-600">
          <p>運営事業者: 株式会社エンジョイワークス、株式会社オールシステム</p>
          <p>制定・施行: 2024年10月16日</p>
          <p>改定・施行: 2025年12月25日</p>
        </div>
      </header>

      <section className="space-y-3 rounded-lg border border-stone-200 bg-white p-6">
        <h2 className="font-serif text-xl font-semibold text-stone-900">適用範囲</h2>
        <p className="text-sm leading-7 text-stone-700">
          本規約は、本サービスを利用する全てのユーザーに適用されます。サービスの利用を開始した時点で、本規約とプライバシーポリシーに同意したものとみなします。
        </p>
      </section>

      {TERMS_SECTIONS.map((section) => (
        <section key={section.title} className="space-y-3 rounded-lg border border-stone-200 bg-white p-6">
          <h2 className="font-serif text-xl font-semibold text-stone-900">{section.title}</h2>
          <p className="text-sm leading-7 text-stone-700">{section.body}</p>
        </section>
      ))}
    </article>
  )
}
