### 57-2. Google/Apple認証移行: social callback・account linking migration
- **背景/目的**:
  - 現行の Google / Apple callback は `upsert_social_user` が `users.google_id` / `users.apple_id` を直接更新する前提で組まれている。Task 57-1 の provider table 導入後は callback も provider row 前提へ切り替える必要がある。
  - 既存 UX（state/nonce 検証、redirect 条件、JWT の `auth_provider` と `line_user_id` 付与）は壊さず、account linking の保存先だけを置き換える。
- **非ゴール**:
  - Google / Apple login route 自体の UI/認可 URL 変更
  - LINE callback の移行
  - Profile 表示ロジックの変更
- **関連する過去plan**:
  - [2026-03-16_google-apple-auth-2_google-oauth.md](./2026-03-16_google-apple-auth-2_google-oauth.md)
  - [2026-03-16_google-apple-auth-3_apple-signin.md](./2026-03-16_google-apple-auth-3_apple-signin.md)
  - [2026-03-25_task57-1_auth-provider-schema-migration.md](./2026-03-25_task57-1_auth-provider-schema-migration.md)
- **前提条件・制約**:
  - JWT payload は `line_user_id` を継続保持する。Google / Apple user の場合は `null` のまま許容する。
  - callback からは verified email のみ DB へ渡す現在方針を維持する。
  - Apple の relay email や `email_verified` が string で返るケースなど、既存 edge case は落とさない。
- **設計方針**:
  - callback は新 canonical RPC `upsert_auth_provider_user` を呼ぶ。引数は `provider`, `provider_user_id`, `email`, `email_verified`, `display_name`, `avatar_url`, `metadata` を想定し、provider row の insert/update と user 解決を DB 側で完結させる。
  - `upsert_social_user` を残す場合でも callback からは新 RPC を直接呼び、旧名は wrapper と migration safety net に限定する。
  - callback の戻り値には `id`, `company_id`, `line_user_id`, `role`, `phone_verified`, `phone_verified_at`, `email` など user core 情報のみを要求し、`google_id` / `apple_id` への依存を排除する。
  - metadata には provider 固有の claim (`email_verified`, `is_private_email`, `picture`, `name_source`) を入れ、将来の監査や再同期に使えるようにする。
- **影響範囲**:
  - `src/app/api/auth/google/callback/route.ts`
  - `src/app/api/auth/apple/callback/route.ts`
  - `src/__tests__/integration/auth/google-callback.test.ts`
  - `src/__tests__/integration/auth/apple-callback.test.ts`
  - `src/__tests__/integration/auth/cross-provider.test.ts`
- **実装ステップ**:
  1. Google callback を `upsert_auth_provider_user` 呼び出しへ切り替え、`metadata` に `email_verified`, `picture`, `name` を含める。redirect / JWT ロジックは現状維持する。
  2. Apple callback を同 RPC 呼び出しへ切り替え、relay email・`user` パラメータ起点の display name・`is_private_email` を metadata に落とす。
  3. callback 内の型定義と error handling を、provider row 導入後の戻り値に合わせて整理し、`google_id` / `apple_id` を前提にしたコメントや assertion を除去する。
  4. Google / Apple callback の integration tests と cross-provider tests を更新し、「RPC payload が provider table ベース」「既存 LINE user とのメールリンク後も JWT に line_user_id が残る」を確認する。
  5. `npm run type-check` と認証テスト群の再実行手順を固定し、Task 57-4 へ回す回帰範囲を明記する。
- **リスクとロールバック**:
  - リスク: metadata の shape が callback ごとにばらつく。
    - 対策: RPC 入力用の共通 interface を app 側に定義し、provider 共通キーと provider 固有キーを分ける。
  - リスク: callback が wrapper RPC と新 RPC の両方を中途半端に使い、挙動が二重化する。
    - 対策: app からの呼び先は新 RPC へ一本化し、wrapper は SQL 側の後方互換だけに限定する。
  - ロールバック: callback の RPC 呼び先を旧 `upsert_social_user` に戻し、新 RPC 呼び出し差分を revert する。
- **テスト計画**:
  - Google: verified email link / unverified email no-link / 既存 provider login
  - Apple: relay email / first-login user param / nonce mismatch / verified email link
  - Cross-provider: LINE→Google、LINE→Apple、Google→Apple、new user
- **未決事項**:
  - なし。callback は新 RPC 直呼びで統一する。
