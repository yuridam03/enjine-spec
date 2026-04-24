import type { Metadata } from 'next'

type PrivacySection = {
  title: string
  body: string
}

const PRIVACY_SECTIONS: PrivacySection[] = [
  {
    title: '個人情報の管理',
    body: '当社は、個人情報への不正アクセス、紛失、改ざん、漏えい等を防止するために、セキュリティ体制の整備と継続的な見直しを行います。',
  },
  {
    title: '取得する情報',
    body: '氏名、住所、電話番号、メールアドレスなどの登録情報に加え、Cookie、アクセスログ、端末情報、ブラウザ情報、サービス利用状況などを取得する場合があります。',
  },
  {
    title: '個人情報の利用目的',
    body: 'サービス提供、本人確認、請求・返金・支払処理、お問い合わせ対応、イベント案内、マーケティング分析、不正利用の調査・防止のために利用します。',
  },
  {
    title: '共同利用・第三者提供',
    body: '株式会社エンジョイワークスおよび株式会社オールシステムの間で共同利用する場合があります。また、法令に基づく場合や、ユーザーの同意がある場合には第三者へ提供することがあります。',
  },
  {
    title: '安全対策',
    body: 'SSL 等の技術的措置に加え、外部記録媒体の持ち出し制限や従業員教育など、組織的・人的な安全管理措置を講じます。',
  },
  {
    title: '開示・訂正等',
    body: '本人確認のうえ、保有個人データの照会、修正、削除等の請求に対応します。ただし、法令上の制約や第三者の権利利益を害するおそれがある場合は、この限りではありません。',
  },
]

export const metadata: Metadata = {
  title: 'プライバシーポリシー | 建設円陣',
  description: '建設円陣のプライバシーポリシーです。',
}

export default function PrivacyPolicyPage() {
  return (
    <article className="space-y-8">
      <header className="space-y-3 border-b border-stone-200 pb-6">
        <p className="text-sm text-stone-500">建設円陣</p>
        <h1 className="font-serif text-3xl font-bold text-stone-900">プライバシーポリシー</h1>
        <p className="text-sm leading-7 text-stone-700">
          株式会社エンジョイワークス及び株式会社オールシステムは、個人情報保護の仕組みを構築し、本サービスにおける個人情報の保護と適切な利用を推進します。
        </p>
      </header>

      {PRIVACY_SECTIONS.map((section) => (
        <section key={section.title} className="space-y-3 rounded-lg border border-stone-200 bg-white p-6">
          <h2 className="font-serif text-xl font-semibold text-stone-900">{section.title}</h2>
          <p className="text-sm leading-7 text-stone-700">{section.body}</p>
        </section>
      ))}

      <section className="space-y-3 rounded-lg border border-stone-200 bg-white p-6">
        <h2 className="font-serif text-xl font-semibold text-stone-900">お問い合わせ先</h2>
        <div className="space-y-1 text-sm leading-7 text-stone-700">
          <p>〒542-0081 大阪府大阪市中央区南船場二丁目3番2号</p>
          <p>南船場ハートビル 4F</p>
          <p>株式会社エンジョイワークス プライバシーポリシー管理担当</p>
        </div>
      </section>
    </article>
  )
}
