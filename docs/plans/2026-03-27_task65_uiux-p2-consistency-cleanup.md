### 65. UIUX修正: ヘッダータイトル不統一・見出し重複・ユーザー管理メニュー・流入分析日本語化
- **背景/目的**:
  - P2 は致命ではないが、管理画面と導線の一貫性を欠いており、確認コストが高い。
  - `63/64` で壊れた UI を止血した後、文言・構造・導線のズレを整理する。
- **非ゴール**:
  - P3 の大規模 UX 改善
  - importer / data migration の問題修正
- **関連する過去plan**:
  - [2026-03-27_task63_uiux-p0-data-render-guards.md](./2026-03-27_task63_uiux-p0-data-render-guards.md)
  - [2026-03-27_task64_uiux-p1-layout-overflow-touch.md](./2026-03-27_task64_uiux-p1-layout-overflow-touch.md)
- **前提条件・制約**:
  - ナビゲーションの IA を崩さずに consistency を揃える。
  - 文言修正は static copy だけでなく route title / breadcrumb / metadata も確認する。
- **設計方針**:
  - 見出し・ヘッダー・サイドバーを page ごとではなく shared definition に寄せる。
  - 欠けている導線は route responsibility が明確なところだけ追加する。
  - 利用規約 / プライバシーポリシーは dummy link のままにしない。
  - admin/public のナビゲーション責務を混線させず、管理画面に public header が漏れない状態を維持する。
- **影響範囲**:
  - admin layout / page title
  - dashboard 見出し
  - sidebar menu
  - attribution dashboard 文言
  - footer legal links
- **実装ステップ**:
  1. inconsistent title / duplicated heading を洗い出す。
  2. shared title/section config に寄せられる箇所を整理する。
  3. ユーザー管理メニューと legal links を実導線化する。
  4. 英語混じり文言を日本語へ統一する。
  5. route click-through で dead link が無いか確認する。
- **リスクとロールバック**:
  - リスク: 文言統一のつもりで route の意味が変わる。
    - 対策: IA を先に固定し、label だけ変える。
- **テスト計画**:
  - タイトル / 見出し / サイドバーが意図どおり一貫していること
  - legal link が `#` ではなく実 path を持つこと
  - attribution 画面で英語混じりの主要文言が消えること
  - admin route で public header / public menu が再混入しないこと
- **未決事項**:
  - user management を独立ページにするか、既存 admin 情報配下に置くか
