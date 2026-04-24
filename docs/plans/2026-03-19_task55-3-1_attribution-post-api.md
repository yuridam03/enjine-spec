### 55-3-1. 流入属性保存 POST API
> [!WARNING]
> この Plan は旧分割案の legacy 文書。現行運用では `55-3-1` のような多段番号は新規作成禁止で、1 段番号へ再採番した Plan を優先すること。

- **背景/目的**:
  55-2 の client tracker が送る流入 payload を `attributions` へ安全に保存するため、匿名アクセス前提の `POST /api/attributions` を実装する。first touch を失わず、再訪時は latest touch を 1 件に保つ保存契約をここで固める。
- **非ゴール**:
  管理者向け参照 API、登録完了時の `attribution_user_links` 連携、tracker UI の表示改善、分散レート制限基盤導入は含めない。
- **関連する過去plan**:
  `docs/plans/2026-03-18_task55-1_attribution-schema.md`
  `docs/plans/2026-03-18_task55-2_client-attribution-tracking.md`
- **前提条件・制約**:
  request payload は 55-2 の `sessionKey`, `landingPage`, `landingPath`, `referrerUrl`, `referrerDomain`, `searchKeyword`, `utm_*`, `clickId`, `sourceType`, `attributedAt` を基準にする。
  DB 側の `touchpoint_type` は `first_touch | latest_touch` 固定で、完全履歴テーブルはまだ無い。
  認証不要 API のため、`getCurrentUser()` や user JWT には依存しない。
- **設計方針**:
  payload parse/normalize と DB write 判定を helper 化し、route から副作用を切り離す。
  `first_touch` は insert only、`latest_touch` は同一 `session_key` 内で 1 件に保つ。比較対象は UTM、referrer、landing、click ID、source_type、search_keyword、user_agent 派生値とする。
  `latest_touch` が複数行見つかった場合は `attributed_at desc, created_at desc` の順で代表 1 行を選び、残りをどう収束させるかまで route 側で決める。
  レート制限は `attr:ip:<ip>` の単位で route 冒頭に適用し、validation より先に落とす。
- **影響範囲**:
  `src/lib/attribution.ts`
  `src/app/api/attributions/route.ts`
  `src/__tests__/unit/lib/attribution-post.test.ts`
  `src/__tests__/integration/attributions/post-route.test.ts`
  必要なら `src/lib/auth/rate-limit.ts`
- **実装ステップ**:
  1. `src/lib/attribution.ts` に POST request parse/normalize、列長制御、保存差分判定、DB insert/update payload 変換を追加し、55-2 の client 契約と同じ型名で統一する。コミットポイント: server/client 共通 contract 固定。
  2. `src/app/api/attributions/route.ts` に匿名 POST route を実装し、`x-forwarded-for` 由来 IP ベースのレート制限と JSON body validation を追加する。コミットポイント: 不正入力と burst 抑止の入口完成。
  3. 同 route で `createAdminClient()` を使い、`session_key` ごとに `first_touch` / `latest_touch` を読み、初回 insert・同一 payload no-op・差分あり latest 更新を実装する。既存 `latest_touch` が複数ある場合は代表 1 件を決定順で選び、余剰行の収束もここで扱う。コミットポイント: 保存ロジック完成。
  4. route response は `created | updated | noop` の区別を返せる shape に整え、55-2 の tracker が再送境界を判定できる余地を残す。コミットポイント: response 契約固定。
  5. `src/__tests__/unit/lib/attribution-post.test.ts` で正規化・差分判定・過長値拒否・touchpoint 変換を固定する。コミットポイント: helper 仕様固定。
  6. `src/__tests__/integration/attributions/post-route.test.ts` で 201/200(no-op)/400/429、既存 `latest_touch` 複数時の収束、DB read-before-write 分岐を検証し、必要なら `npm run type-check` まで回す。コミットポイント: POST API 検証完了。
- **リスクとロールバック**:
  差分判定漏れがあると latest update のノイズが増える。比較対象を helper に集約し、route 内再実装を避ける。
  既に重複 `latest_touch` がある場合の扱いを曖昧にすると、毎回別行を更新して状態が不安定になる。
  in-memory レート制限は multi-instance で破れるが、このタスクでは既存 auth API と同等までを担保する。
- **テスト計画**:
  正常系: 初回保存で `first_touch` 作成、再訪同値で no-op、差分ありで `latest_touch` 作成または更新、既存重複 `latest_touch` の収束。
  異常系: 必須値不足、enum 不正、文字列長超過、無効 URL、レート制限超過。
  型整合: `npm run type-check` で route/helper の request-response 契約を確認する。
- **未決事項**:
  `created | updated | noop` のレスポンス body を tracker がどこまで使うかは 55-2 実装時に最終確定が必要。
  `user_agent` / `device_type` / `browser_name` / `os_name` を POST body で受けるか、route 内で `user-agent` header から派生させるかは実装時に再判断が必要。初回は header 優先が本命。
