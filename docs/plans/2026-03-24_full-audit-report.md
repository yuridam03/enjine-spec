# 全体整合性監査レポート（2026-03-24）

監査対象:
- `pre_infomation/pre_data/requirements.md` の17要件・136 Acceptance Criteria
- `pre_infomation/pre_data/task.md` の44タスク
- Notion タスク管理DB 103件（`実装済` 102件、`アーカイブ（サブタスクに分割）` 1件）
- `docs/plans/` 配下の Plan ファイル
- Phase 順の主要実装ファイル・API・テスト

## 1. requirements.md / task.md vs Notion タスク

### カバーされていない要件

- Requirement 1 AC 8: `LINEアカウントの連携解除ができる`
  - Notion で該当タスクを確認できなかった。
  - `docs/plans/2026-03-12_line-login.md` と `docs/plans/2026-03-13_task6-phone-change-reauth.md` の両方で、Requirement 1.8 は「別タスク」と明記されている。
  - 実装側も `src/app/api/auth/line/` に `login` / `callback` しかなく、解除 API / UI は確認できなかった。

- Requirement 2 AC 13 の一部: `仮登録状態では案件へのオファー（マッチング）はできない`
  - Notion 上では「仮登録企業は応募不可」を扱うタスクはあるが、オファー機能またはその制限に対応するタスクは確認できなかった。
  - `docs/plans/2026-03-13_task17-project-search-browse.md` に「Req 2 AC13 は応募のみを制限」と明記されている。
  - したがって AC 13 のうち「応募不可」はカバーされているが、「オファー不可」は未カバーと判断した。

- 上記以外の 134 AC は、少なくとも1件の Notion タスクでカバーを確認した。

### カバーされていないタスク

- なし。
- `task.md` の44タスクはすべて Notion 上で対応行を確認できた。
- 分割管理されているものは、親番号単位でカバーされている。
  - 例: 28-33, 39-41, 44 はサブタスク化
  - 39 は親行が `アーカイブ（サブタスクに分割）` で残っている

## 2. Notion タスク vs Plan ファイル

### 乖離一覧

- `Planファイル` 列のパス欠損はなかった。
  - `Plan作成済` 以上として扱う 103 行すべてで、指定パスの実ファイル存在を確認した。

- Notion タスクと Plan 内容のズレがある行
  - Task 46-1 〜 46-4:
    - Notion は `docs/plans/2026-03-16_google-apple-auth-1_schema-core.md` など旧案ファイルを参照している。
    - ただし `docs/plans/2026-03-16_google-apple-auth-1_schema-core.md` 冒頭に「この Plan は旧案」「実装着手には `docs/plans/2026-03-16_google-apple-auth-1_provider-foundation.md` を使うこと」と警告がある。
    - 置き換え先の `docs/plans/2026-03-16_google-apple-auth-1_provider-foundation.md` と `docs/plans/2026-03-16_google-apple-auth-4_account-linking-tests.md` は Notion 未紐付け。
  - Task 55-4 / 55-5 / 55-6:
    - Notion のタイトル番号と Plan ファイル名が同期していない。
    - `55-4. 流入属性管理参照 GET API` → `docs/plans/2026-03-19_task55-3-2_attribution-get-api.md`
    - `55-5. signup attribution helper` → `docs/plans/2026-03-19_task55-4-1_signup-attribution-link-service.md`
    - `55-6. 登録完了API統合・回帰テスト` → `docs/plans/2026-03-19_task55-4-2_registration-route-integration-tests.md`
    - 対応する Plan 側も「legacy 文書」「多段番号は新規作成禁止」と警告しており、Notion 側の再採番とファイル命名がずれている。

- `docs/plans/` に存在するが Notion 未紐付けの Plan ファイルは 18 件あった。
  - 親 Plan / マスター Plan: `2026-03-14_task28-stripe-identity.md`, `2026-03-14_task29-antisocial-check.md`, `2026-03-14_task30-review-rating.md`, `2026-03-14_task40-security-hardening.md`, `2026-03-14_task41-e2e-testing.md`, `2026-03-14_task44-monitoring-logging.md`, `2026-03-16_google-apple-auth.md`, `2026-03-16_task47-badge-infrastructure.md`, `2026-03-17_task53-order-management.md`, `2026-03-17_task54-invoice-billing.md`, `2026-03-19_task55_attribution-tracking.md`, `2026-03-19_task55-3_attribution-save-api.md`, `2026-03-19_task55-4_attribution-user-linking.md`
  - 旧案 / 差し替え済み / 分割後未反映: `2026-03-16_google-apple-auth-1_provider-foundation.md`, `2026-03-16_google-apple-auth-4_account-linking-tests.md`, `2026-03-16_task45-8-1_admin-layout-dashboard.md`, `2026-03-16_task45-8-2_admin-list-detail-pages.md`
  - 運用メモ系で Notion 未管理: `2026-03-20_acpx-stderr-logging-formalization.md`

## 3. Plan ファイル vs 実装

### 乖離一覧（影響度別）

#### 高

なし

#### 補足: Task 43 について（2026-03-24 訂正）

- Plan名: `docs/plans/2026-03-17_task43-deploy-test-environment.md`
  - **当初の監査では「Step 1 / 3〜6 未完了」と報告したが、これは誤り。** 監査時点で既にデプロイ基盤は完了していた。
  - 確認済みの事実:
    - `https://enjine-test.yumeno-marketing.jp/api/health` → 200 OK
    - VPS: PM2 `enjine-test` status: online
    - Step 1（Supabase スキーマ適用）、Step 3（nginx/SSL）、Step 4（clone/build/PM2）、Step 5（Stripe/LINE Messaging/Google/Apple/Sentry）は完了
    - 管理画面ログイン修正と公開確認も済み
  - **未設定の残課題（4項目のみ）:**
    - `TWILIO_ACCOUNT_SID`
    - `TWILIO_AUTH_TOKEN`
    - `TWILIO_PHONE_NUMBER`
    - `NTA_APP_ID`
  - Notion「実装済」ステータスは妥当。デプロイ基盤は稼働中、Twilio/NTA は外部サービス未契約による未設定であり、実装の乖離ではない
  - 影響度: ~~高~~ → **なし（残課題あり）**

#### 中

- Plan名: `docs/plans/2026-03-16_google-apple-auth-1_provider-foundation.md`
  - 乖離内容: Plan は `user_auth_providers` テーブル新設と provider foundation 方式を前提にしているが、実装は `supabase/migrations/20260316200000_add_social_auth_columns.sql` と `supabase/migrations/20260316200001_create_upsert_social_user.sql` にある通り `users.google_id` / `users.apple_id` / `users.email` 列追加方式で進んでおり、`user_auth_providers` 実装は確認できなかった。
  - 影響度: 中

#### 低

- Plan名: `docs/plans/2026-03-20_acpx-stderr-logging-formalization.md`
  - 乖離内容: Plan の対象は OpenClaw / acpx の runtime 側で、このリポジトリ内に対応ソースが存在しない。`enjine_app` の実装物としては照合不能なまま `docs/plans/` に残っている。
  - 影響度: 低

- なお、上記以外の主要 Plan については Phase 順に実ファイル・API・テーブル・テストの存在を確認し、以下は実装実在を確認できた。
  - Phase 1: 認証、企業管理、案件、応募、メッセージ、通知、運営管理
  - Phase 2: Stripe Identity、反社チェック、レビュー、バッジ申請、受発注、請求
  - Phase 3: 紹介、求人掲載、XML フィード、公開SEO、流入 attribution
  - Phase 4: セキュリティ、E2E、監視、ヘルスチェック、UI ブランド適用

## 4. 総合所見

- requirements / task / Notion の整合性は大枠では保たれているが、要件レベルでは `LINE連携解除` と `仮登録企業のオファー禁止` が未タスク化のまま残っている。
- Notion と Plan の最大の問題は「古い Plan が残ったまま参照されている」「再採番後の番号とファイル名がズレている」ことだ。Task 46 と Task 55 は次回の運用事故候補。
- 実装面の最大乖離は Task 43 で、Notion は完了扱いだが外部環境構築は終わっていない。これは `実装済` より `要再開` に近い状態だ。
- 次に手を入れるべきなのは3点だけだ。
  - Requirement 1.8 用の Notion タスク追加、または要件側の整理
  - Task 46 / 55 の Notion `Planファイル` 列と orphan Plan の整理
  - Task 43 の残課題（Twilio/NTA 未設定）は外部サービス契約待ち。ステータス変更不要
