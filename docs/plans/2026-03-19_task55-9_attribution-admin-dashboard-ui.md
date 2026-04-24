### 55-9. 流入分析ダッシュボードUI
- **背景/目的**:
  55 の仕上げとして、既存 `/admin` レイアウトと 45-8 ブランドルールに沿った流入分析ダッシュボード UI を追加する。運営が overview、breakdown、user journey、export を 1 画面から扱えるようにする。
- **非ゴール**:
  集計ロジックの新規追加、schema 変更、一般公開ページへの分析表示、外部 chart library 導入は含めない。
- **関連する過去plan**:
  `docs/plans/2026-03-19_task55_attribution-tracking.md`
  `docs/plans/2026-03-19_task55-8_attribution-admin-api-export.md`
  `docs/plans/2026-03-19_task55-3_attribution-save-api.md`
  `docs/plans/2026-03-19_task55-4_attribution-user-linking.md`
  `docs/plans/2026-03-13_task24-admin-dashboard.md`
  `docs/plans/2026-03-16_task45-8_admin-ui.md`
  `docs/plans/2026-03-16_task45-8-1_admin-layout-dashboard.md`
  `docs/plans/2026-03-16_task45-8-2_admin-list-detail-pages.md`
- **前提条件・制約**:
  UI は管理画面の既存文法を守る。`font-serif` 見出し、`bg-white rounded-lg shadow-sm border border-stone-200` カード、`text-brand-primary` リンク、`bg-stone-50` 背景を崩さない。
  55-3/55-4 未完でデータが空のケースを正常系として扱い、「まだ分析対象データがありません」を出せる空状態 UI を必須にする。
  sidebar には新規導線を追加するが、既存 nav の順序とアイコン密度を壊さない。
  chart library を増やさず、まずは KPI cards、progress bars、table、badge で情報を表現する。依存追加を避けるためだ。
- **設計方針**:
  page は `searchParams` と静的メタ情報だけを受け持つ薄い server entry に留め、一覧取得・フィルタ変更・個票展開・export は client component で `/api/admin/attribution/*` を fetch する。既存の `/admin/companies` / `/admin/projects` と同じ client-fetch パターンに揃え、実装者が既存 admin から逸脱しないようにする。
  overview と breakdown はカード + table、ファネルは段階別バー、user detail は詳細パネルで表現する。45-8-2 の一覧/詳細の延長で理解できる UI に寄せる。
  export ボタンは画面右上にまとめ、現在フィルタを引き継いだ URL を叩く。
- **影響範囲**:
  `src/components/admin/AdminSidebar.tsx`
  `src/components/admin/attribution/AttributionDashboardClient.tsx`
  `src/components/admin/attribution/AttributionKpiCards.tsx`
  `src/components/admin/attribution/AttributionBreakdownTable.tsx`
  `src/components/admin/attribution/AttributionFunnel.tsx`
  `src/components/admin/attribution/AttributionUserDetailPanel.tsx`
  `src/app/admin/attribution/page.tsx`
  `src/__tests__/unit/admin/attribution-dashboard-ui.test.tsx`
- **実装ステップ**:
  1. `src/components/admin/AdminSidebar.tsx` と必要なら `AdminHeader.tsx` の page title map を更新し、`/admin/attribution` 導線とタイトル「流入分析」を追加する。既存 icon/active style を踏襲する。コミットポイント: 管理導線追加。
  2. `src/app/admin/attribution/page.tsx` を追加し、`searchParams` を `AttributionDashboardClient` へ渡す薄い entry として構成する。初期フィルタの受け取り、空状態/blocked 状態の文言キーだけをここで定義する。コミットポイント: page 骨格完成。
  3. `src/components/admin/attribution/AttributionDashboardClient.tsx` を追加し、overview/users API の fetch、filter form、再取得、pagination、export actions、selected user state を管理する client container を実装する。`meta.isDataReady` と `missingPrerequisites` を見て「まだ分析対象データがありません」と「前提機能未投入」を描き分ける。コミットポイント: 画面操作系固定。
  4. `src/components/admin/attribution/AttributionKpiCards.tsx`、`AttributionBreakdownTable.tsx`、`AttributionFunnel.tsx`、`AttributionUserDetailPanel.tsx` を追加し、overview・媒体別/キャンペーン別/検索語別テーブル・ユーザー個票を brand ルールに沿って描画する。コミットポイント: 表示コンポーネント完成。
  5. `src/__tests__/unit/admin/attribution-dashboard-ui.test.tsx` を追加し、ブランドクラス、sidebar link、export button、空状態、blocked 状態、pagination、user detail 展開、`internal_user_id` 表示を固定する。コミットポイント: UI 仕様テスト固定。
  6. 対象 unit test と必要なら admin brand 既存 test を実行し、45-8 系クラス規約を崩していないことを確認する。コミットポイント: dashboard UI 検証完了。
- **リスクとロールバック**:
  情報量が多いため 1 画面に詰め込みすぎると視認性が落ちる。初期実装はカード + 3 テーブル + detail panel までに留める。
  sidebar 項目追加で既存 snapshot/string test が壊れる可能性がある。nav 追加分のテスト更新を忘れない。
  ロールバック時は `/admin/attribution` page と attribution components、sidebar/header の追加文言を戻せばよい。
- **テスト計画**:
  `/admin/attribution` の heading、cards、tables、detail panel が brand class を持つことを確認する。
  export button が current filter を含む URL を生成することを確認する。
  `internal_user_id` が個票表示に現れ、LINE ID が UI に現れないことを確認する。
  空状態、blocked 状態、API エラー時の管理画面メッセージを確認する。
- **未決事項**:
  user detail を右パネルにするか別ページにするかは未決だが、既存 admin 一覧との整合上は右パネルを優先候補とする。
