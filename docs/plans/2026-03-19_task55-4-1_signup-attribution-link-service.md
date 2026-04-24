### 55-4-1. signup attribution link service
- **背景/目的**:
  登録完了 API から再利用できる provider 非依存の attribution linking helper を先に固める。Cookie 名と DB schema のズレを 1 箇所で吸収し、重複紐づけ防止の判断を route から剥がす。
- **非ゴール**:
  route への組み込み、JWT 再発行、企業作成/参加 API のレスポンス変更、callback route 変更は含めない。
- **関連する過去plan**:
  `docs/plans/2026-03-18_task55-1_attribution-schema.md`
  `docs/plans/2026-03-18_task55-2_client-attribution-tracking.md`
  `docs/plans/2026-03-19_task55-4_attribution-user-linking.md`
- **前提条件・制約**:
  `attribution_id` Cookie の中身は `session_key` UUID であり、`attribution_user_links.attribution_id` へ直接入れてはいけない。
  helper は `createAdminClient()` 前提の server-only 実装とし、anon/authenticated client から直接 DB を触らない。
  `signup` link は 1 user 1 件で、既存 link や unique violation は成功 no-op に寄せる。
- **設計方針**:
  `src/lib/attribution/registration-link.ts` のような専用 helper を追加し、入力を `cookieStore` と `userId` に絞る。戻り値は `status: 'linked' | 'noop' | 'error'`、`linkedAttributionId | null`、`shouldClearCookie`、`errorForLog | null` を返し、route 側は DB 詳細を知らない構造にする。
  attribution 解決は `session_key` 一致の row を `touchpoint_type='latest_touch'` 優先、なければ `first_touch` で読む。登録完了時に複数 row が存在しても 1 件しか link しない。
  既存 signup link の確認は `user_id` + `link_type='signup'` を先に見る。該当がある場合は session_key を見に行かず no-op にして無駄な query を減らす。
- **影響範囲**:
  `src/lib/attribution/registration-link.ts`
  `src/lib/attribution/constants.ts` または 55-2 の共有 util
  `src/__tests__/unit/lib/attribution/registration-link.test.ts`
- **実装ステップ**:
  1. 55-2 の Cookie contract を再利用できるよう、`attribution_id` Cookie 名や `touchpoint_type` 優先順を attribution util に切り出す。コミットポイント: registration link contract 固定。
  2. `src/lib/attribution/registration-link.ts` を追加し、`session_key` 解決、既存 signup link 判定、`attribution_user_links` insert/no-op、Cookie 削除判定を実装する。コミットポイント: server helper 完成。
  3. helper 内で DB unique violation を no-op 扱いにするポリシーを固め、想定外の DB error は throw ではなく `status='error'` で route へ返すようにする。コミットポイント: duplicate-safe 振る舞い固定。
  4. `src/__tests__/unit/lib/attribution/registration-link.test.ts` を追加し、cookie なし / row なし / latest 優先 / first fallback / 既存 signup / unique violation の代表ケースを固定する。コミットポイント: helper unit spec 完成。
  5. 対象 unit test と `npm run type-check` を回し、helper 単体の contract を確定する。コミットポイント: helper 検証完了。
- **リスクとロールバック**:
  55-2 側 util と二重定義すると cookie 契約が分裂する。共有定数化して二重定義を避ける。
  helper が route response の都合まで抱えると再利用性が落ちる。Cookie の delete 実行は route 側に残し、helper はフラグ返却に留める。
  想定外 error を throw すると company 作成/参加 route の成功レスポンスを壊しかねない。error は結果オブジェクトに詰めて route 側で log-only 処理できるようにする。
- **テスト計画**:
  helper の unit test で DB query 順と no-op 条件を固定する。
  unique violation をエラーではなく成功 no-op に変換するケースを明示的に持つ。
  type-check で helper の返り値契約が route 側に素直に流せることを確認する。
  `status='error'` でも route が続行判断できることを unit test の返り値形で明示する。
- **未決事項**:
  Postgres error code の取り方が Supabase client 返却形式に依存する。実装時は既存 error handling の慣例を見て判定を合わせる。
