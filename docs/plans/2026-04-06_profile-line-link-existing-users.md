### 既存メール/SMS登録ユーザーのプロフィールからのLINE後付け連携
- **背景/目的**:
  - 現状の `src/app/profile/page.tsx` は LINE 連携済みユーザー向けの解除導線しか持たず、`users.line_user_id` が `null` の既存ユーザーはプロフィールから LINE を後付け連携できない。
  - `src/app/api/auth/line/callback/route.ts` は通常ログイン時に常に `upsert_auth_provider_user` を呼び、LINE callback を「ユーザー解決/新規作成」フローとして扱うため、既存メール/SMS登録ユーザーがログイン画面経由で LINE を踏むと現行セッション user へ紐づかず、登録導線側で phone 重複 `409` に落ちうる。
  - 既存ユーザーがプロフィール画面から LINE を安全に後付け連携でき、`users.line_user_id` / `user_auth_providers(provider='line')` / JWT の `line_user_id` が同じ user に揃う導線を追加する。
- **非ゴール**:
  - Google / Apple callback、通常の LINE ログイン/新規登録導線、既存 unlink 導線の仕様自体は変更しない。
  - `upsert_auth_provider_user` RPC や `user_auth_providers` schema を作り替えない。通常ログイン用の canonical RPC は維持する。
  - phone 重複 `409` ガードの挙動は変更しない。今回の目的は「既存 user へ attach する別経路」を用意すること。
- **関連する過去plan**:
  - `docs/plans/2026-03-25_task57-2_social-callback-provider-migration.md`
  - `docs/plans/2026-03-25_task57-4_profile-types-test-cleanup.md`
- **前提条件・制約**:
  - 認証の canonical source は `user_auth_providers`、通知/JWT の投影列は `users.line_user_id` のまま維持する。
  - `user_auth_providers` には `UNIQUE (provider, provider_user_id)` があり、`users.line_user_id` も UNIQUE 制約前提なので、他ユーザーが同じ LINE ID を保持している場合は callback 側で明示的に弾いて `409` 相当の UX に変換する必要がある。
  - 現行 profile page は `user_auth_providers` を「利用中ログイン方法 chip」用に読み、ボタン表示判定は `dbUser.line_user_id` を見ている。後付け連携でもこの役割分担は崩さない。
  - unlink では `line_oauth_intent` + signed context cookie を使っている。link でも同じ state/nonce/cookie ベースのフローを使い、通常ログイン callback への影響を最小化する。
  - 成功時はプロフィール画面へ戻す必要があるため、callback は current session user を再解決できる情報を signed context に持たせ、通常ログインの `/auth/register` / `/dashboard` 分岐には入らないようにする。
- **設計方針**:
  - profile page に `line_linked` / `line_link_failed` / `line_already_linked_to_other` の notice/error 文言を追加し、`dbUser.line_user_id` が `null` の場合は `/api/auth/line/login?intent=link` CTA を出す。`line_user_id` がある既存挙動は引き続き unlink CTA を優先する。
  - `src/app/api/auth/line/login/route.ts` に `intent=link` 分岐を追加し、認証済みユーザー必須で `line_oauth_intent=link` と signed link context cookie を発行する。link context には少なくとも `userId` と current `authProvider` を入れ、callback 成功後に既存認証方式を維持した JWT を再発行できるようにする。
  - `src/app/api/auth/line/callback/route.ts` は `intent=link` を通常ログインと unlink より先に分岐し、`upsert_auth_provider_user` を使わず「現在の target user に LINE provider を attach する」専用処理へ入る。
  - link callback の attach ロジックは以下に固定する。
    - 返却された `profile.userId` / `id_token.sub` 一致を確認する。
    - `users` と `user_auth_providers(provider='line')` の両方を引いて、同じ LINE ID を保持している user が target user 以外なら `/profile?error=line_already_linked_to_other` へ返す。
    - 他ユーザー競合がなければ target user の `users.line_user_id` を更新し、`user_auth_providers` には `(user_id, provider='line')` を upsert して provider row を current user に揃える。
    - 更新後の target user row を読み直し、current `auth_provider` は維持したまま JWT を再発行し、`line_user_id` だけ fresh 値へ更新して `/profile?notice=line_linked` へ返す。
  - 通常ログイン/新規登録の LINE callback は現状どおり RPC ベースで残し、`intent` が無いケースでは一切挙動を変えない。
- **影響範囲**:
  - 実装:
    - `src/app/profile/page.tsx`
    - `src/app/api/auth/line/login/route.ts`
    - `src/app/api/auth/line/callback/route.ts`
  - テスト:
    - `src/app/profile/page.test.tsx`
    - `src/__tests__/integration/auth/line-login-unlink-start.test.ts`
    - `src/__tests__/integration/auth/line-callback.test.ts`
- **実装ステップ**:
  1. `src/app/profile/page.tsx` に LINE link 成功/失敗メッセージを追加し、`dbUser.line_user_id` が無い場合は `/api/auth/line/login?intent=link` CTA を表示する。既存の auth method chips と unlink CTA は維持し、`line_user_id` がある時だけ unlink を出す。
  2. `src/app/api/auth/line/login/route.ts` に `intent=link` を追加し、認証済み session 必須、state/nonce cookie 発行、signed link context cookie 発行、未認証時 `401`、既に `line_user_id` がある場合の short-circuit を定義する。`intent=unlink` と通常ログインの分岐は壊さない。
  3. `src/app/api/auth/line/callback/route.ts` に `intent=link` 分岐を追加し、通常ログインの `upsert_auth_provider_user` フローとは別に、target user の `users.line_user_id` 更新 + `user_auth_providers(provider='line')` upsert + JWT 再発行 + `/profile` redirect を行う専用処理を実装する。
  4. 同 callback で、同じ LINE ID が他ユーザーの `users.line_user_id` または `user_auth_providers(provider='line')` に属している場合は attach を拒否し、`/profile?error=line_already_linked_to_other` に正規化して返す。unexpected error は `/profile?error=line_link_failed` に寄せ、OAuth cookie は必ず掃除する。
  5. `src/app/profile/page.test.tsx` を更新し、`line_user_id: null` のときに link CTA と新しい notice/error メッセージが描画され、既存 unlink ケースと共存することを確認する。
  6. `src/__tests__/integration/auth/line-login-unlink-start.test.ts` と `src/__tests__/integration/auth/line-callback.test.ts` を拡張し、`intent=link` 開始時の cookie 発行、成功時の `/profile?notice=line_linked` + JWT `line_user_id` 更新、他ユーザー競合時の `/profile?error=line_already_linked_to_other`、通常ログイン/既存 unlink regression を固定する。
- **リスクとロールバック**:
  - link callback が current user ではなく別 user へ attach するとアカウント乗っ取りになるため、target user は signed context ベースで固定し、競合検知を UNIQUE violation 任せにしない。
  - callback で JWT 再発行を忘れると DB と session の `line_user_id` がズレたまま残る。影響が出た場合は route 変更を revert し、従来どおり「プロフィールからは link できない」状態へ戻せる。
  - `user_auth_providers` と `users.line_user_id` が既に drift している user では、same-user の self-heal は許可しても cross-user 奪取は拒否する必要がある。曖昧なケースは成功扱いにせず generic failure へ落とす。
- **テスト計画**:
  - `npm run test -- src/app/profile/page.test.tsx src/__tests__/integration/auth/line-login-unlink-start.test.ts src/__tests__/integration/auth/line-callback.test.ts`
  - 追加 assertion:
    - profile page が `line_user_id: null` で `/api/auth/line/login?intent=link` を出す
    - link start route が authenticated user に対して `line_oauth_intent=link` と link context cookie を発行する
    - link callback success で target user の `line_user_id` を使った JWT が再発行され、`/profile?notice=line_linked` に飛ぶ
    - 他ユーザーが同じ LINE ID を保持していると `/profile?error=line_already_linked_to_other` に飛び、JWT を上書きしない
    - `intent` が無い通常 LINE ログイン callback と existing unlink callback が回帰しない
- **未決事項**:
  - 成功時に `users.line_notification_enabled` を `true` へ戻すかは要確認。unlink は通知停止まで含むが、今回の要望本文は「認証連携復旧」が主目的なので、未指定なら現状値維持をベースに実装し、必要なら別 UX task で通知再開導線を足す。
