### 56. LINEアカウント連携解除
- **背景/目的**:
  - Requirement 1 AC 8「LINEアカウントの連携解除ができる」を満たす。
  - 現状の LINE OAuth は `src/app/api/auth/line/login/route.ts` / `src/app/api/auth/line/callback/route.ts` に実装済みだが、解除 API / UI は未実装。
  - 現行の認証実装は `user_auth_providers` 方式ではなく、`users.line_user_id` / `users.google_id` / `users.apple_id` 直持ち方式で動いている（`supabase/migrations/20260316200000_add_social_auth_columns.sql`, `supabase/migrations/20260316200001_create_upsert_social_user.sql`）。
  - そのため、本タスクでは「LINE 側の認可を解除すること」を主目的にし、既存アカウントの破壊や全面的な認証基盤刷新には広げない。
- **非ゴール**:
  - ユーザーアカウント削除・退会機能の追加
  - `users.line_user_id` を null にする設計変更
  - Google / Apple の新規アカウント連携 UI をこのタスクで一般化すること
  - `user_auth_providers` 方式への移行
  - LINE Messaging API の再設計
- **関連する過去plan**:
  - [2026-03-12_line-login.md](./2026-03-12_line-login.md)
  - [2026-03-13_task23-line-notification.md](./2026-03-13_task23-line-notification.md)
  - [2026-03-16_google-apple-auth.md](./2026-03-16_google-apple-auth.md)
  - [2026-03-24_full-audit-report.md](./2026-03-24_full-audit-report.md)
- **前提条件・制約**:
  - 現行アプリは LINE の user access token / refresh token を永続化していない。解除 API を叩くには、解除専用の再認可フローで都度 `userAccessToken` を取得する必要がある。
  - LINE 公式ドキュメント上、認可解除は `POST https://api.line.me/user/v1/deauthorize` で行い、`userAccessToken` と channel access token が必要。
  - stateless channel access token は `LINE_CHANNEL_ID` / `LINE_CHANNEL_SECRET` から `POST https://api.line.me/oauth2/v3/token` で都度発行できるため、新しい秘密情報は増やさない。
  - LINE 公式ドキュメント上、ユーザーが認可解除しても user ID 自体は変わらない。現行実装では `upsert_line_user` が `line_user_id` をキーに既存ユーザーへ復帰させるため、`users.line_user_id` を消すと再連携時に別アカウント化する危険がある。
  - 現行の LINE 通知送信は `users.line_user_id` と `users.line_notification_enabled` に依存する。解除後も `line_user_id` を保持するなら、通知は明示的に止める必要がある。
- **設計方針**:
  - 解除の意味は「LINE Login の認可解除」と定義する。アプリ内アカウント自体は削除しない。
  - 実装は既存の `line/login` / `line/callback` を拡張し、`intent=unlink` を持つ解除専用フローを追加する。
  - 解除開始時は、現在の app session を必須にし、`getCurrentUser()` + `users` 参照で解除対象ユーザーを確定する。`line_user_id` を持たないユーザーは開始 route で 409 扱いにし、OAuth を始めない。
  - 解除開始時は、現在のアプリユーザーID・期待する `line_user_id`・現在の `auth_provider`・復帰先を httpOnly cookie に保持し、通常の LINE OAuth と同じ CSRF/OIDC 検証を通す。
  - 解除 callback では次を順に行う:
    1. state / nonce 検証
    2. code 交換で user access token 取得
    3. id_token / profile から返ってきた LINE user ID が、解除対象の `users.line_user_id` と一致することを確認
    4. stateless channel access token を発行
    5. LINE deauthorize API を呼ぶ
    6. `users.line_notification_enabled` を `false` に更新
    7. 現在セッションの `auth_provider === 'line'` ならアプリの JWT cookie を削除して `/auth/login?notice=line_unlinked` へ返し、`google` / `apple` ならセッション維持で `/profile?notice=line_unlinked` へ返す
  - `users.line_user_id` は維持する。理由は次の通り:
    - 現行の `upsert_line_user` は `line_user_id` で既存ユーザーを解決している
    - 解除後も同じ LINE アカウントで再認可すれば同じ user ID が返る
    - Google / Apple 未連携ユーザーでも、再認可により同じアカウントへ戻れる
  - 再連携フローは新規 API を増やさず、既存の LINE ログインを再利用する。解除後に再度 `LINEでログイン` すると、LINE 側で再同意画面が表示され、既存アカウントへ復帰する。
  - Google / Apple が紐付いている場合、解除後もそれらのログインは継続利用可能とする。LINE 側解除は `google_id` / `apple_id` を変更しない。
  - UX は `/profile` に寄せる。既存でログイン済みユーザーの自己管理画面として成立しており、新しい settings 階層を広げる必要がないため。
  - `/profile` では `dbUser.line_user_id / google_id / apple_id` を使って現在の認証手段を文言表示し、解除ボタンは `line_user_id` があるときだけ出す。解除後もローカルに `line_user_id` は残るため、画面文言は「LINEログインの認可を解除する」とし、「データ削除」や「紐付け ID 削除」と誤解させない。
  - エラー遷移も intent ごとに分ける。解除フローの失敗時は、`auth_provider === 'line'` なら `/auth/login?error=line_unlink_failed`、`google` / `apple` なら `/profile?error=line_unlink_failed` に返し、通常ログインの既存 `line_auth_failed` 系とは分離する。
- **影響範囲**:
  - `src/lib/auth/line.ts`
    - stateless channel access token 発行 helper
    - LINE deauthorize helper
    - 解除フローでも使えるよう認可 URL helper を最小拡張
  - `src/app/api/auth/line/login/route.ts`
    - `intent=unlink` の認証チェック
    - `intent=unlink` の cookie 保持
  - `src/app/api/auth/line/callback/route.ts`
    - 解除 intent 分岐
    - 通知停止と条件付きログアウト
  - `src/app/profile/page.tsx`
    - 解除導線と成功/失敗メッセージ
  - `src/app/(auth)/auth/login/page.tsx`
    - `line_unlinked` / `line_unlink_failed` の表示
  - `src/__tests__/integration/auth/line-login-unlink-start.test.ts`
    - 解除開始 route のテスト
  - `src/__tests__/integration/auth/line-unlink.test.ts`
    - 解除専用統合テスト
  - 必要に応じて既存 auth テストを最小更新
- **実装ステップ**:
  1. `src/lib/auth/line.ts` に、stateless channel access token 発行処理と `deauthorizeLineApp(userAccessToken)` を追加する。4xx/5xx の扱いは既存 `fetchWithRetry` に揃え、機密値はログに出さない。
  2. `src/app/api/auth/line/login/route.ts` を拡張し、通常ログインと解除開始を同居させる。`intent=unlink` 時は `getCurrentUser()` で認証し、DB から現在の `line_user_id` を確認したうえで解除対象 cookie を追加する。未認証 / `line_user_id` なしは早期エラーにする。
  3. `src/app/api/auth/line/callback/route.ts` に解除 intent 分岐を実装する。通常ログインの既存挙動は維持しつつ、解除時は LINE user ID 一致確認 → deauthorize → `line_notification_enabled=false` 更新 → `auth_provider` に応じて `/auth/login?notice=line_unlinked` または `/profile?notice=line_unlinked` へ返す。失敗時も同じ分岐で `line_unlink_failed` を返す。
  4. `/profile` に LINE連携解除セクションを追加し、`line_user_id` / `google_id` / `apple_id` をもとに認証手段の現状を表示する。文言は「アカウント削除ではない」「解除後は LINE 通知が止まる」「再連携はログイン画面から再度 LINE で行う」を明示し、query ベースの success / error banner に対応する。
  5. `src/app/(auth)/auth/login/page.tsx` に `notice=line_unlinked` と `error=line_unlink_failed` を追加し、LINE セッション起点の解除結果をログイン画面で受けられるようにする。
  6. テストを追加・更新する。開始 route では「未認証拒否」「`line_user_id` なし拒否」「unlink intent cookie 設定」を、callback では「LINE起点で解除すると通知OFF + JWT削除」「Google/Apple起点で解除すると通知OFF + セッション維持」「解除対象と別 LINE user ID が返ったら拒否」を担保する。
- **リスクとロールバック**:
  - リスク: `users.line_user_id` を残すため、データ上は LINE ID が見え続ける。
    - 軽減: 解除の意味を「認可解除」と明文化し、通知停止も合わせて実施する。
  - リスク: 解除 callback に通常ログイン分岐を混ぜることで回帰を生む。
    - 軽減: `intent` cookie が無いときは既存ロジックをそのまま通す構造にし、既存 LINE ログイン統合テストも再実行対象に含める。
  - リスク: LINE deauthorize API 実行前に別ユーザーの LINE 認証結果を返されると誤解除になる。
    - 軽減: callback で現在ユーザーの `line_user_id` と返却 `profile.userId` / `id_token.sub` の一致を必須にする。
  - ロールバック:
    - 解除導線を隠し、解除 intent 分岐を削除すれば既存ログインフローへ戻せる。
    - DB スキーマ変更を伴わないため、アプリ差分の `git revert` で戻しやすい。
- **テスト計画**:
  - 開始 route テスト:
    - 未認証では unlink intent を開始できない
    - `line_user_id` 未設定ユーザーでは unlink intent を開始できない
    - 正常時に `line_oauth_*` と unlink intent cookie が設定される
  - 統合テスト:
    - `intent=unlink` 付き callback で LINE deauthorize API が呼ばれる
    - `line_notification_enabled` が `false` に更新される
    - `auth_provider === 'line'` では JWT cookie が削除される
    - `auth_provider === 'google' | 'apple'` では JWT cookie を維持したまま success redirect になる
    - 返却された LINE user ID が対象ユーザーと一致しない場合は失敗する
    - deauthorize 失敗時に `line_notification_enabled` を更新せず、intent cookie を掃除してエラー画面へ返る
  - 回帰テスト:
    - 既存の `src/__tests__/integration/auth/line-callback.test.ts`
    - 既存の `src/__tests__/integration/auth/line-callback-auth-provider.test.ts`
  - 手動確認:
    - LINE 単独ログインユーザーの解除 → ログアウト → 再度 LINE ログインで復帰
    - Google/Apple ログイン中に紐付いた LINE を解除 → セッション維持で `/profile` に戻る
    - 解除後に通知設定画面で LINE 通知が OFF のままであること
- **未決事項**:
  - なし。上記方針で着手可能。
