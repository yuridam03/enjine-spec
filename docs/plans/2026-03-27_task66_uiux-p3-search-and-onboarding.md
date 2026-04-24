### 66. UIUX改善: 検索UI強化・ソート・未読バッジ・受注意欲表示・オンボーディング
- **背景/目的**:
  - P3 は致命的ではないが、継続利用性と探索効率に効く改善群である。
  - `63`〜`65` で欠陥修正を終えた後、体験品質を上げる改善の受け皿として整理する。
- **非ゴール**:
  - P0〜P2 の欠陥修正
  - Firestore/Supabase importer の話
- **関連する過去plan**:
  - [2026-03-27_task63_uiux-p0-data-render-guards.md](./2026-03-27_task63_uiux-p0-data-render-guards.md)
  - [2026-03-27_task64_uiux-p1-layout-overflow-touch.md](./2026-03-27_task64_uiux-p1-layout-overflow-touch.md)
  - [2026-03-27_task65_uiux-p2-consistency-cleanup.md](./2026-03-27_task65_uiux-p2-consistency-cleanup.md)
- **前提条件・制約**:
  - UX改善は既存 IA を極力壊さずに incremental に載せる。
  - 一部は backend/filter API 側の追加が必要になりうる。
  - test env には legacy import 後の大きめデータセットが入っているため、空データ前提ではなく実データ前提で評価する。
- **設計方針**:
  - まずユーザー価値の高い検索・一覧改善から順に積む。
  - page density 改善はデータ量制御とセットで進める。
  - notification / unread / onboarding は shared component 化を優先する。
- **影響範囲**:
  - 企業詳細 / 一覧
  - 案件管理 / 検索画面
  - notification / unread UI
  - onboarding / first-run guidance
  - PWA / icon まわり
- **実装ステップ**:
  1. P3 要求を search, density, onboarding, misc に分解する。
  2. filter/sort の API 前提と UI 前提を整理する。
  3. unread badge / interest label / pagination など low-risk 改善から入れる。
  4. onboarding / LINE 連携強化 / offline などの中期改善を分離する。
  5. 改善後の指標や操作回数を軽く評価する。
- **リスクとロールバック**:
  - リスク: 要求を 1 task に詰め込みすぎて大きくなりすぎる。
    - 対策: 実装時は subtask にさらに割る前提で plan を使う。
- **テスト計画**:
  - 検索 / sort / filter が期待どおり効くこと
  - unread / interest label が視認しやすいこと
  - onboarding 導線が離脱を増やさないこと
  - imported legacy dataset を使った検索/一覧で操作性が悪化しないこと
- **未決事項**:
  - P3 のうち backend 変更を伴うものを別 task に分けるか
