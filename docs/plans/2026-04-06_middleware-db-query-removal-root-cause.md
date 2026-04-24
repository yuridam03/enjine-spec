### middleware DBクエリ撤廃（test環境18:03障害の根本対策）
- **背景/目的**:
  2026-04-06 18:03 JST の test 環境全面 504 は、`src/middleware.ts` が protected route のたびに `createAdminClient()` で `users(phone_verified, company_id)` を読み、Supabase 遅延時に全リクエストを詰まらせたことが根因候補として最も強い。middleware から DB クエリと service-role 依存を外し、JWT を一次判定に戻しつつ、stale session が危険になる箇所だけを route/page 側の局所的な DB 正本チェックへ寄せる。
- **非ゴール**:
  全 API / 全 page の認可を一度に DB 正本へ置き換えること、JWT version / revoke 基盤の新設、Supabase migration の全面見直し、全ユーザー強制ログアウト、test 環境デプロイや再現実験の実施は今回の Plan には含めない。
- **関連する過去plan**:
  `docs/plans/2026-03-13_task6-phone-change-reauth.md`（phone_verified の stale JWT 救済を middleware で扱い始めた経緯）
  `docs/plans/2026-04-03_purchase-order-latest-user-authz.md`（権限判定を DB 最新値へ寄せる既存ポリシー）
  `docs/plans/2026-04-04_purchase-order-approval-db-auth-plan.md`（stale JWT を helper 側の latest-user lookup で吸収する実装方針）
  `docs/plans/2026-03-14_task41-e2e-testing-2_auth-flow.md`（middleware / registration E2E の既存土台）
  `docs/plans/2026-04-01_task4-1_user-logout-entrypoint.md`（stale JWT でも `/auth/register` `/auth/reverify` は通す前提整理）
- **前提条件・制約**:
  `src/lib/auth/jwt.ts` の payload には既に `phone_verified` / `company_id` / `role` / `phone_verified_at` が含まれている。
  `grep -R -n "signJWT" src` の現行ヒットは social callback、SMS verify、phone change、company create/join で、JWT 再発行ポイントの棚卸しはこの grep を基準に全件確認する。
  `src/lib/auth/sms.ts` は SNS 送信 helper であり、SMS 認証完了時の JWT 再発行本体は `src/app/api/auth/sms/verify/route.ts` にある。Plan / 実装の対象は route 側を正とする。
  `src/app/api/companies/[id]/members/[memberId]/route.ts` の role 変更 / member 削除は「他人の state を変える」操作であり、acting admin のレスポンスから target user の cookie は直接更新できない。
  旧 JWT は「DB の方が新しい正方向 drift」と「JWT の方が強い負方向 drift」に分けて扱う必要がある。前者は互換 refresh で救済できるが、後者は敏感な認可面を DB 正本へ寄せない限り完全には消せない。
  middleware はこの task 完了時点で `createAdminClient` import を持たない状態にし、Edge-compatible な依存セットへ戻す。runtime 宣言で Node.js へ固定する方針は採らない。
- **設計方針**:
  `src/middleware.ts` は `verifyJWT()` 済み payload の `phone_verified` / `company_id` だけで protected/auth/registration route を判定し、`UserRegistrationState` / `getUserRegistrationState()` / DB-based stale-user cleanup を削除する。署名不正・失効・cookie 欠落だけは従来どおり login へ返す。
  current-user の登録状態を変えるフローは「更新直後に JWT を再発行する」を徹底し、SMS verify、phone change、company create、company join、Google/Apple/LINE callback を棚卸し対象にする。decision rule は「`cookieOptions` を使う same-site route だけ helper 化候補、`socialCallbackCookieOptions` を使う callback 3 本は route-local issuance を維持しつつ inventory/test に必ず含める」とする。
  company role / company membership の stale JWT が危険な箇所は、purchase-order と同じく route/page 側で必要時のみ `users` テーブルの最新 `company_id` / `role` を読む。全件一括変換はしないが、member-management 起点で影響が濃い API / page を優先して audit する。
  既存ユーザーの古い「正方向 drift」JWT で `/auth/register`、`/auth/reverify`、`/dashboard` がループしないよう、`src/app/api/auth/session/refresh/route.ts` のような GET redirect route を 1 本追加する。呼び出し元はこの 3 route に限定し、`next=/dashboard` のみ許可、JWT が stale か `users` 行 missing の場合だけ DB を確認し、DB 完了済みなら Set-Cookie 後に `303 /dashboard`、DB 未完了なら caller contract に従って `303 /auth/register` または `303 /auth/reverify`、DB miss/error なら cookie を削除して `303 /auth/login` に統一する。これにより原則として強制ログアウトは避ける。
  一方で、demote / removal 後の「負方向 drift」JWT は middleware だけでは止められない。API 側は state-changing route と company/admin 権限 route を優先して DB 正本へ寄せ、page 側は `src/app/company/**/page.tsx` を server-rendered surface として 1 つずつ disposition する。最低でも `/company`、`/company/edit`、`/company/referrals`、`/company/badges`、`/company/badges/[badgeType]/apply` は `patch now` / `follow-up` を確定し、`/company/members` は既に DB-based verification 済みとして扱う。
- **影響範囲**:
  `src/middleware.ts`
  `src/lib/auth/jwt.ts`
  `src/lib/auth/session.ts`
  `src/app/api/auth/sms/verify/route.ts`
  `src/app/api/auth/phone/change/route.ts`（helper 統一時の採用候補、少なくとも回帰確認対象）
  `src/app/api/auth/google/callback/route.ts`
  `src/app/api/auth/apple/callback/route.ts`
  `src/app/api/auth/line/callback/route.ts`
  `src/app/api/companies/route.ts`
  `src/app/api/companies/join/route.ts`
  `src/app/api/companies/[id]/members/[memberId]/route.ts`
  `src/app/api/auth/session/refresh/route.ts`（新規）
  `src/app/(auth)/auth/register/page.tsx`
  `src/app/(auth)/auth/reverify/page.tsx`
  `src/app/dashboard/page.tsx`
  `src/app/company/page.tsx`
  `src/app/company/edit/page.tsx`
  `src/app/company/referrals/page.tsx`
  `src/app/company/badges/page.tsx`
  `src/app/company/badges/[badgeType]/apply/page.tsx`
  stale JWT で company/admin 権限が強すぎる API helper（少なくとも member-management / purchase-order 系 helper）
  テスト: `src/__tests__/unit/auth/middleware-social-routes.test.ts`、`src/app/api/auth/session/refresh/route.test.ts`、`src/app/(auth)/auth/register/page.test.tsx`、`src/app/(auth)/auth/reverify/page.test.tsx`、`src/app/dashboard/page.test.ts`、`src/__tests__/integration/auth/sms-verify.test.ts`、`src/__tests__/integration/auth/phone-change.test.ts`、`src/__tests__/integration/auth/google-callback.test.ts`、`src/__tests__/integration/auth/apple-callback.test.ts`、`src/__tests__/integration/auth/line-callback.test.ts`、`src/__tests__/integration/companies/crud.test.ts`、`src/__tests__/integration/companies/join.test.ts`、`src/__tests__/integration/companies/members.test.ts`、company page 系の page/integration test、`e2e/auth/middleware-guard.spec.ts`、`e2e/auth/sms-verification.spec.ts`、`e2e/auth/registration.spec.ts`、`e2e/auth/phone-change.spec.ts`
  
  | surface | current guard | risk | planned change | helper pattern | test file |
  | --- | --- | --- | --- | --- | --- |
  | `/company` | JWT `company_id` のみ | removed user が旧所属 company を読める | patch-now | page-local latest-user lookup or refresh redirect | new `src/app/company/page` test |
  | `/company/edit` | JWT `role/company_id` のみ | demoted user が編集画面へ入れる | patch-now | latest-user lookup | new/extended company edit page test |
  | `/company/referrals` | JWT shell + API data plane は DB auth | shell access / redirect UX のみズレる | audit-only | page redirect only or keep as-is after audit | new/extended referrals page test |
  | `/company/badges` | JWT `role/company_id` のみ | demoted admin が badge 管理へ入れる | patch-now | latest-user lookup | new/extended badges page test |
  | `/company/badges/[badgeType]/apply` | JWT `role/company_id` のみ | demoted admin が申請導線へ入れる | patch-now | latest-user lookup | new/extended badge apply page test |
  | `/company/members` | DB で `company_id/role` 再取得済み | 現状低リスクだが回帰注意 | audit-only | existing DB-based verification を維持 | existing/new members page test |
- **実装ステップ**:
  1. `grep -R -n "signJWT" src` で JWT 発行箇所を全件棚卸しし、`current-user state change` / `login issuance` / `other-user state change` に分類する。各経路について「既に十分」「helper 化だけ」「再発行漏れあり」を明記して、修正対象を確定する。
  2. `src/middleware.ts` から `createAdminClient`・`UserRegistrationState`・`getUserRegistrationState()` を削除し、JWT-only 判定へ切り替える。`/search` の no-company 例外、admin route 処理、header injection は現行契約を維持しつつ、middleware が DB へ触れないことをコードとテストで固定する。
  3. JWT 再発行ロジックを整理する。`cookieOptions` を使う same-site route だけを helper 化候補にし、helper を導入する場合は `src/lib/auth/session.ts` または `src/lib/auth/jwt.ts` に「最新 user state から cookie を積む」最小 helper を追加して SMS verify / phone change / company create / join へ適用する。Google/Apple/LINE callback は `socialCallbackCookieOptions` を維持するため route-local issuance のまま inventory/test に明示的に含める。
  4. `src/app/api/auth/session/refresh/route.ts` を GET redirect handler として追加し、`source=register|reverify|dashboard` と `next=/dashboard` を受ける。caller 側は既存 page の DB read を残したまま「local JWT では未完了だが、caller-specific logic で DB が newer か `users` row missing と分かった時だけ」この route へ redirect し、refresh route 自体は常に DB を読んで contract を確定する。route は `source` / `next` allowlist を必須にし、自身へは絶対 redirect しない。DB 完了済みなら Set-Cookie 後に `303 /dashboard`、DB 未完了なら caller contract に従って `303 /auth/register` または `303 /auth/reverify`、DB miss/error なら cookie を削除して `303 /auth/login` を返す。完全登録済み stale JWT でも `users` 行 missing を残さず失効させることをこの route の責務に含める。
  
  | caller | local trigger | DB state | refresh params | redirect target | cookie action |
  | --- | --- | --- | --- | --- | --- |
  | `/auth/register` | `phone_verified=false` かつ page DB read で `phone_verified=true && company_id!=null` | complete | `source=register&next=/dashboard` | `/dashboard` | refresh route で再発行 |
  | `/auth/register` | `phone_verified=false` かつ page DB read で `phone_number!=null && phone_verified=false` | reverify needed | 呼ばない | `/auth/reverify` | なし |
  | `/auth/register` | `company_id=null` かつ page DB read で `company_id!=null` | company complete | `source=register&next=/dashboard` | `/dashboard` | refresh route で再発行 |
  | `/auth/register` | page DB read で `users` row missing | missing | `source=register&next=/dashboard` | `/auth/login` | refresh route で cookie clear |
  | `/auth/reverify` | page DB read で `phone_verified=true && company_id!=null` | complete | `source=reverify&next=/dashboard` | `/dashboard` | refresh route で再発行 |
  | `/auth/reverify` | page DB read で `phone_verified=true && company_id=null` | phone only complete | `source=reverify&next=/dashboard` | `/auth/register` | refresh route で再発行 |
  | `/auth/reverify` | page DB read で `users` row missing | missing | `source=reverify&next=/dashboard` | `/auth/login` | refresh route で cookie clear |
  | `/dashboard` | page DB read で `company_id!=null` かつ JWT `company_id=null` | company complete | `source=dashboard&next=/dashboard` | `/dashboard` | refresh route で再発行 |
  | `/dashboard` | page DB read で `users` row missing or DB error | missing/error | `source=dashboard&next=/dashboard` | `/auth/login` | refresh route で cookie clear |
  5. 負方向 drift の監査を行い、`src/app/company/**/page.tsx` と高リスク API helper を対象に disposition を残す。done 条件は「`/company`、`/company/edit`、`/company/referrals`、`/company/badges`、`/company/badges/[badgeType]/apply`、`/company/members` の各 surface について `risk` / `action(now|follow-up)` / `rationale` が記録され、`patch now` に分類した面はこの task の差分へ含まれていること」とする。優先順位は「company/admin 権限を使う state-changing API」→「removed/demoted user が他社・旧所属データを読める page」→「read-only だが情報露出が大きい route」とし、purchase-order の latest-user helper パターンか `requireCompanyAdminFromDb()` パターンに寄せて対処する。
  6. 単体・結合・E2E を走らせる。最低限、middleware guard、SMS/company の JWT 再発行、members stale JWT、registration/middleware E2E、そして「古い cookie を意図的に残して DB 側だけ新しい状態へ進めた」黒箱ケースを含める。
- **リスクとロールバック**:
  互換 refresh を入れずに middleware だけ DB-less 化すると、旧 JWT の `company_id=null` / `phone_verified=false` ユーザーで `/auth/register` ループが起きうる。これは release blocker として扱う。
  退会・降格済みユーザーの stale JWT を page / API がそのまま信じると、middleware の DB フェールセーフ撤去がそのまま認可後退になる。少なくとも high-risk surface の補強範囲を決めないまま出荷しない。
  session helper を導入する場合、`cookieOptions` と `socialCallbackCookieOptions` の差異を壊すと OAuth callback の cookie 維持に副作用が出る。helper 採用時は callback 系だけは専用 option を維持する。
  ロールバックは `src/middleware.ts` の DB fallback、refresh route、本 route へ向けた caller redirect、session helper 追加差分を一括で戻す。DB migration は不要で、rollback 後に middleware / registration / company 系テストを再実行する。
- **テスト計画**:
  `src/__tests__/unit/auth/middleware-social-routes.test.ts` は middleware の JWT-only 分岐と public social auth route に責務を絞り、現行の `users row missing で cookie clear` ケースは page / refresh route test へ移して、middleware が admin client mock に依存しない状態へ更新する。
  `src/app/api/auth/session/refresh/route.test.ts` を追加し、unauthenticated access、invalid `source`、invalid `next`、DB-complete refresh、DB-incomplete fallback per caller、DB miss/error cookie clear、refresh route が自身へ redirect しないことを固定する。
  `src/app/(auth)/auth/register/page.test.tsx`、`src/app/(auth)/auth/reverify/page.test.tsx`、`src/app/dashboard/page.test.ts` を更新し、caller contract table の各分岐、`users` row missing、`JWT stale + DB newer`、`JWT stale + DB verified` を固定する。
  `src/__tests__/integration/auth/sms-verify.test.ts` と `src/__tests__/integration/auth/phone-change.test.ts` で SMS verify / phone change 後の cookie 再発行と payload 更新を固定する。
  `src/__tests__/integration/auth/google-callback.test.ts`、`src/__tests__/integration/auth/apple-callback.test.ts`、`src/__tests__/integration/auth/line-callback.test.ts` で social callback が `socialCallbackCookieOptions` を維持したまま JWT を発行し、helper 化の有無に関わらず callback cookie 契約が壊れていないことを確認する。
  `src/__tests__/integration/companies/crud.test.ts` と `src/__tests__/integration/companies/join.test.ts` で company create / join 後の `company_id` / `role` 再発行と、RPC authoritative 判定が stale JWT より優先されることを確認する。
  `src/__tests__/integration/companies/members.test.ts` で `JWT=admin だが DB=member`、`JWT に旧 company_id が残るが DB では removal 済み` などの stale JWT ケースが、member-management では引き続き DB 正本で拒否されることを固定する。
  `src/app/company/page.tsx` を最低ラインとして page-level negative drift テストを 1 件以上追加し、removed/demoted user が stale JWT で `/company` 系画面へ入った場合に拒否または rescue されることを固定する。必要なら `/company/edit` か `/company/referrals` にも同パターンを波及させる。
  `e2e/auth/middleware-guard.spec.ts` で unauthenticated / unverified / no-company / fully-registered のガードを再確認し、`/search` だけ no-company を許可する既存契約を維持する。
  `e2e/auth/sms-verification.spec.ts` と `e2e/auth/registration.spec.ts` で SMS verify -> company setup、company join/create の遷移後に fresh session で次画面へ到達できることを確認する。
  `e2e/auth/phone-change.spec.ts` を回帰対象に含め、phone change 後の `/auth/reverify` 遷移と multi-session invalidation を維持する。
  互換 refresh は、DB を先に進めて JWT だけ古い状態にした E2E か integration ケースを追加し、`/auth/register` または `/dashboard` から logout なしで `/dashboard` 経由の正しい destination に復帰できること、DB miss/error 時は cookie を削除して `/auth/login` へ送ることを検証する。
- **未決事項**:
  負方向 drift 対策を `/company/**` と高リスク API までで止めるか、他の protected page / API へ広げるか。`patch now / follow-up` の disposition を付けたうえで、この task の打ち切り線を実装前に確定させる。
  `src/lib/auth/jwt.ts` / `src/lib/auth/session.ts` の helper 追加が、本当に same-site route の重複削減に見合うか。callback 系は route-local 維持が前提なので、helper 化の価値は current-user mutation route に限定して判断する。
