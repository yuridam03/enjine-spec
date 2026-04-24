### 55-3-2. 流入属性管理参照 GET API
> [!WARNING]
> この Plan は旧分割案の legacy 文書。現行運用では `55-3-2` のような多段番号は新規作成禁止で、1 段番号へ再採番した Plan を優先すること。

- **背景/目的**:
  保存済み attribution を運営が監査・調査できるよう、`GET /api/attributions/:id` で単一レコード参照を提供する。公開 POST と同じ名前空間でも、管理者だけが読める境界を route 内で明確に固定する。
- **非ゴール**:
  管理画面 UI 実装、一覧 API、検索 API、流入集計レポート、user/company への自動リンク補正は含めない。
- **関連する過去plan**:
  `docs/plans/2026-03-18_task55-1_attribution-schema.md`
  `docs/plans/2026-03-18_task55-2_client-attribution-tracking.md`
  `docs/plans/2026-03-19_task55-3_attribution-save-api.md`
- **前提条件・制約**:
  `/api/attributions/:id` は middleware の admin 保護対象外なので、route 内で admin JWT を検証する必要がある。
  `attributions` は service_role 専用テーブルのため、読み出しも `createAdminClient()` 経由で行う。
  task 要件は「管理用参照 API」であり、一覧取得やフィルタ検索までは要求しない。
- **設計方針**:
  既存 `requireAdmin()` は未認証時に例外を投げるだけなので、GET route では `getCurrentAdmin()` ベースで 401/403 を明示分岐するか、admin helper を最小拡張して JSON API 向けの判定を整える。
  取得対象は `attributions` 本体に加え、`attribution_user_links` を `linked_at` 昇順または降順で返せる shape に整える。
  レスポンスは DB 内部カラムをそのまま expose せず、管理 API 用 DTO に整形する。
- **影響範囲**:
  `src/app/api/attributions/[id]/route.ts`
  `src/lib/attribution.ts`
  `src/__tests__/unit/lib/attribution-get.test.ts`
  `src/__tests__/integration/attributions/get-route.test.ts`
- **実装ステップ**:
  1. `src/lib/attribution.ts` に GET response DTO と DB record 整形 helper を追加し、`attribution_user_links` を含む管理用 shape を固定する。コミットポイント: 管理参照レスポンス契約固定。
  2. `src/app/api/attributions/[id]/route.ts` を追加し、`getCurrentAdmin()` ベースまたは最小拡張 helper で admin JWT を検証する。task path を守りつつ middleware 非依存で境界を閉じる。コミットポイント: 認証境界完成。
  3. 同 route で `createAdminClient()` から attribution 本体と user link を取得し、存在しない id は 404、取得成功時は整形済み DTO を返す。コミットポイント: 参照ロジック完成。
  4. 必要に応じて `attribution_id` prefix 検証や path param validation を入れ、無効 id の早期 400/404 判定を固定する。コミットポイント: path validation 完成。
  5. `src/__tests__/unit/lib/attribution-get.test.ts` でレスポンス整形、nullable カラム、link 配列の並びを固定する。コミットポイント: DTO 仕様固定。
  6. `src/__tests__/integration/attributions/get-route.test.ts` で 401/403/404/200、malformed id の 400/404 方針、admin-only 境界を確認し、必要なら `npm run type-check` を再実行する。コミットポイント: GET API 検証完了。
- **リスクとロールバック**:
  route 内認証を忘れると `/api/attributions/:id` が公開漏えいになる。実装時は認証チェックを最初に置き、既存 helper の 401 挙動との差分も test で固定する。
  link 情報を返しすぎると将来の管理 UI で不要データが増える。まずは必要最小限の user_id / link_type / linked_at に絞る。
- **テスト計画**:
  未認証、admin cookie 不正、存在しない id、正常取得、link なし attribution を確認する。
  DTO 整形 helper の unit test で nullable 値と link 配列順序を確認する。
- **未決事項**:
  401 と 403 の切り分けを `requireAdmin()` の既存実装にどこまで合わせるかは実装時に最終確定が必要。
  管理 UI が必要とする `user` 表示情報を join するかは未確定。初回は `attribution_user_links` の生リンク情報までに留める。
