### 57-4. Google/Apple認証移行: profile UI・types・test cleanup
- **背景/目的**:
  - `users.google_id` / `users.apple_id` を削除すると、Profile 表示・helper 型・fixture・DB テストがそのままでは壊れる。認証の保存先変更を app 層で吸収し、回帰確認をまとめて片付ける。
  - 特に `src/app/profile/page.tsx` は現行で直カラムを読んで利用中ログイン方法を表示しており、Task 57 の最終的な UI 乖離ポイントになっている。
- **非ゴール**:
  - Profile 画面の新規大幅 UX 変更
  - Google / Apple login ボタンのデザイン変更
  - JWT payload の仕様変更
- **関連する過去plan**:
  - [2026-03-16_google-apple-auth-4_account-linking-tests.md](./2026-03-16_google-apple-auth-4_account-linking-tests.md)
  - [2026-03-25_task56-line-account-unlink.md](./2026-03-25_task56-line-account-unlink.md)
  - [2026-03-25_task57-user-auth-providers-migration.md](./2026-03-25_task57-user-auth-providers-migration.md)
- **前提条件・制約**:
  - UI は linked provider 一覧の取得元だけを変える。Task 56 で入れた notice / error / unlink CTA は維持する。
  - `src/types/database.ts` は 57-1 完了後の再生成物を前提に使う。
  - `users.email` は残すため、`UserRow` から email を消す必要はない。
- **設計方針**:
  - Profile の linked methods は `user_auth_providers` を読み、`line` / `google` / `apple` の provider 列挙から表示する。
  - `src/lib/users/helpers.ts` から `google_id` / `apple_id` 前提を外し、app 側で provider summary を別取得する形にする。`UserRow` は `users` テーブルの残存列だけを表す。
  - app-level 型には `UserAuthProvider` / `AuthProviderType` を追加し、fixture と unit tests も provider table 基準へ揃える。
  - Profile / helper / fixture の provider table 移行が完了した段階で、legacy な `users.google_id` / `users.apple_id` / `users_has_auth_provider` / old index と dual-write 分岐を撤去し、最終 schema に収束させる。
  - DB integration tests は expected table / expected index / provider table RLS を含む形へ更新し、旧 column/index 前提を消す。
- **影響範囲**:
  - `src/app/profile/page.tsx`
  - `src/app/profile/page.test.tsx`
  - `src/lib/users/helpers.ts`
  - `src/__tests__/unit/users/helpers.test.ts`
  - `src/__tests__/integration/database.test.ts`
  - `supabase/migrations/*`
  - `src/types/database.ts`
  - 必要に応じて `src/app/(auth)/auth/login/page.test.tsx` など notice/regression fixture
- **実装ステップ**:
  1. Profile page を `users` 本体 + `user_auth_providers` 一覧取得に変更し、利用中ログイン方法の chip 表示を provider row 由来にする。
  2. `src/lib/users/helpers.ts` と app-level 型から `google_id` / `apple_id` 依存を除去し、provider summary 用の型を追加する。
  3. 最終 cleanup migration を追加し、`users_has_auth_provider`、`idx_users_google_id`、`idx_users_apple_id`、`google_id` / `apple_id` 列、RPC 内の legacy dual-write を撤去したうえで `src/types/database.ts` を再生成する。
  4. Profile / helper / fixture の unit tests を provider row ベースへ更新し、Task 56 の unlink CTA 表示条件が維持されることを確認する。
  5. DB integration tests の expected table/index/RLS assertions を最終 schema に合わせて更新し、旧 social columns の期待を削除する。
  6. 認証回帰一式 (`google`, `apple`, `line`, `profile`, `database`) を再実行し、Task 57 全体の完了判定を揃える。
- **リスクとロールバック**:
  - リスク: Profile の provider query が失敗するとログイン方法 chip が空になる。
    - 対策: `users.line_user_id` を fallback にせず、provider query failure を error log 付きで可視化しテストで拾う。
  - リスク: fixture 更新漏れで unrelated test が広範囲に落ちる。
    - 対策: `google_id` / `apple_id` を検索起点に残件を洗い出してから着手する。
  - ロールバック: Profile / helper / test の provider row 読みを revert し、旧列を復元した DB schema に戻す。
- **テスト計画**:
  - Profile page unit test: LINE + Google 表示、Apple 単独表示、unlink CTA 表示/非表示
  - users helper unit test: `line_user_id` 非公開、provider summary は別経路
  - database integration test: `user_auth_providers` table/index/RLS/assertion
  - full auth regression: Google / Apple / LINE callback と cross-provider テスト
- **未決事項**:
  - なし。UI は provider row 読みへ一本化する。
