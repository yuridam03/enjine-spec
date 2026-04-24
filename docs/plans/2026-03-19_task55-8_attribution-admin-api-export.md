### 55-8. 流入分析管理API・CSV/JSONエクスポート
- **背景/目的**:
  55-5-1 で整えた集計基盤を管理画面から安全に利用できるよう、admin API と export endpoint を追加する。画面表示と CSV/JSON 出力が同一フィルタ・同一計算結果を返す contract を整備し、運営の手作業集計をなくす。
- **非ゴール**:
  UI 描画、サイドバー導線、ブランド調整、55-1/55-2 schema 変更は含めない。
- **関連する過去plan**:
  `docs/plans/2026-03-19_task55_attribution-tracking.md`
  `docs/plans/2026-03-19_task55-7_attribution-aggregation-foundation.md`
  `docs/plans/2026-03-19_task55-3_attribution-save-api.md`
  `docs/plans/2026-03-19_task55-4_attribution-user-linking.md`
  `docs/plans/2026-03-13_task24-admin-dashboard.md`
- **前提条件・制約**:
  `/api/admin/*` は既存 middleware / `requireAdmin()` の管理者認証契約に従う。
  overview/users/export が返す数字は 55-3/55-4 で保存されたデータを前提とするため、欠損時は空配列だけで済ませず `meta` に `isDataReady` と `missingPrerequisites`（例: `attribution_save_api`, `signup_linking`）を含め、UI が「対象データなし」と「前提未投入」を分岐できるようにする。
  export は current filter の結果だけを返し、別集計条件を内部で勝手に増やさない。
  CSV/JSON とも LINE ID は返却禁止。user 識別子は `internal_user_id` に限定する。
- **設計方針**:
  endpoint は `overview`, `users`, `export` の 3 入口に分け、query parsing は共通 helper に寄せる。`overview` と `users` は共通 `meta` を返し、UI が empty / blocked を同じ判定で扱えるようにする。
  CSV serializer は UI 用 DTO をそのまま flatten する専用 helper にし、画面値とのズレを防ぐ。
  JSON export は overview + breakdowns + filtered users の入れ子構造を返し、後続の BI 取り込みしやすい形にする。
- **影響範囲**:
  `src/app/api/admin/attribution/overview/route.ts`
  `src/app/api/admin/attribution/users/route.ts`
  `src/app/api/admin/attribution/export/route.ts`
  `src/lib/admin/attribution/http.ts`
  `src/lib/admin/attribution/export.ts`
  `src/__tests__/integration/admin/attribution-overview.test.ts`
  `src/__tests__/integration/admin/attribution-export.test.ts`
- **実装ステップ**:
  1. `src/lib/admin/attribution/http.ts` を追加し、search params から filter を構築する parser、admin エラー応答、format 判定 (`csv` / `json`) を実装する。コミットポイント: HTTP 入力契約固定。
  2. `src/app/api/admin/attribution/overview/route.ts` を追加し、KPI + breakdown + funnel summary + `meta` を返す GET endpoint を実装する。55-5-1 の service を利用し、page 側はこの応答をそのまま描画できる形にする。コミットポイント: overview API 完成。
  3. `src/app/api/admin/attribution/users/route.ts` を追加し、`page` / `limit` 付きの filtered users 一覧と、`internal_user_id` 指定時のみ返す個票 detail を同一 endpoint で扱う contract を実装する。巨大レスポンスを避けつつ、UI の一覧 + 右パネル構成に合わせる。コミットポイント: user detail API 完成。
  4. `src/lib/admin/attribution/export.ts` と `src/app/api/admin/attribution/export/route.ts` を追加し、同一 filter から CSV/JSON を出力する。CSV は overview 用ではなく user journey 行ベースに flatten し、UTF-8 / ヘッダー付きで返す。先頭が `=`, `+`, `-`, `@` の値は serializer でエスケープし、Excel 開封時の式解釈を避ける。コミットポイント: export 契約固定。
  5. `src/__tests__/integration/admin/attribution-overview.test.ts` と `src/__tests__/integration/admin/attribution-export.test.ts` を追加し、未認証拒否、filter 反映、`internal_user_id` のみ返却、`meta.isDataReady` / `missingPrerequisites`、CSV header、JSON shape、CSV 先頭記号エスケープを固定する。コミットポイント: API 仕様テスト固定。
  6. 対象 integration test と必要最小限の type-check を実行し、route と serializer の整合を確認する。コミットポイント: 管理 API / export 検証完了。
- **リスクとロールバック**:
  export と overview で別 service を使うと数値乖離が起こる。必ず 55-5-1 の共通 service を再利用する。
  CSV に自由記述の検索語や URL を載せるため、Excel 開封時の先頭記号問題が出る可能性がある。必要なら serializer で `=`, `+`, `-`, `@` 始まりをエスケープする。
  ロールバック時は admin attribution API 群と export helper を削除し、helper 層は 55-5-1 だけ残してもよい。
- **テスト計画**:
  overview endpoint が KPI と breakdown を同時返却することを確認する。
  users endpoint が `internal_user_id` を返し、`line_user_id` を含めないことを確認する。
  export endpoint が `format=csv` と `format=json` の両方で期待ヘッダー/shape を返すことを確認する。
  55-3/55-4 前提のデータが 0 件のとき、`meta.isDataReady` と `missingPrerequisites` を含む一貫した empty response が返ることを確認する。
  filter 未指定時のデフォルト期間と、source/campaign/search_keyword 絞り込みの反映を確認する。
- **未決事項**:
  users endpoint の pagination を offset/limit にするか cursor にするかは未決。初期実装は管理画面用途として `limit + page` を優先候補とする。
