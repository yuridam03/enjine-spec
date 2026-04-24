# タスク43: テスト環境デプロイ

## 背景/目的

建設業マッチングプラットフォーム「enjine_app」のテスト環境を VPS 上に構築する。
開発中の機能を関係者（Naoki・ヒクグモ）が実機確認できる状態を作ることが目的。
本番デプロイ前の運用検証・フィードバック収集を可能にする。

## 非ゴール

- CI/CD 自動化（本番化フェーズで GitHub Actions 導入）
- 本番ドメイン設定（本番は別ドメイン）
- パフォーマンスチューニング（テスト段階では不要）
- engine/ 配下のレガシーアプリ群のデプロイ（対象は Next.js メインアプリのみ）
- Supabase セルフホスト（Cloud 無料プランを使用）
- 監視・アラート設定（Task 44 のスコープ）

## 関連する過去plan

- `docs/plans/2026-03-12_phase1-foundation.md` — プロジェクト基盤構成
- `pre_infomation/pre_data/task.md` — Task 43 の元定義（Vercel 想定だったが VPS に変更）
- `pre_infomation/pre_data/design.md` — DB スキーマ・外部 API 連携仕様

## 前提条件・制約

### 開始条件（着手ブロッカー — 全て解決してから着手）

| 項目 | 状態 | 担当 |
|---|---|---|
| DNS A レコード設定（enjine-test.yumeno-marketing.jp → 162.43.33.165）| 要確認 | Naoki or インフラ担当 |
| Supabase Cloud アカウント（既存プロジェクト数が上限2未満であること）| 要確認 | Naoki |
| LINE Login チャネル（既存にURL追加 or テスト用新規作成）| 要確認 | Naoki |
| Stripe テストモードキーの共有 | 要確認 | Naoki |

### VPS 環境（確認済み）
- **IP**: 162.43.33.165
- **OS**: Ubuntu 25.04 / Kernel 6.14
- **Node.js**: v24.14.0（Next.js 16.1.6 対応済み）
- **Docker**: v28.2.2（今回は使用しない — Supabase Cloud を利用）
- **RAM**: 7.7GB（空き約 4.8GB）— Next.js ビルド + PM2 に十分
- **Disk**: 387GB（使用 9%）
- **PM2**: 稼働中（oripa, sales-system 等の既存サービス）
- **nginx**: リバースプロキシ稼働中

### ポート・サブドメイン割り当て
| サブドメイン | ポート | 用途 |
|---|---|---|
| test.yumeno-marketing.jp | 3020-3024 | 既存テスト環境 |
| ad.yumeno-marketing.jp | 3004 | 広告系 |
| **enjine-test.yumeno-marketing.jp** | **3037** | **本タスク（2026-03-30 時点の正式 runtime）** |

### 外部サービス
- **Supabase Cloud**（無料プラン）: 500MB DB / 1GB ストレージ / 2 プロジェクト上限
- **LINE Login / Messaging API**: テスト用チャネルの設定が必要（コールバック URL 変更）
- **Twilio**: テスト用クレデンシャル使用可
- **Stripe**: テストモードキー使用
- **Google OAuth / Apple Sign-In**: テスト用リダイレクト URI 追加が必要

### コードベース情報
- **フレームワーク**: Next.js 16.1.6（App Router）/ React 19.2.3
- **ビルドスクリプト**: `npm run build` → `npm run start`
- **DB マイグレーション**: 43 ファイル（`supabase/migrations/`）
- **環境変数**: 約 25 個（`.env.example` に定義済み）
- **ランタイム管理**: 2026-03-30 時点で `systemd + User=enjine_deployer` を正式採用。PM2 は緊急ロールバック用にのみ維持

## 設計方針

### 採用案: Supabase Cloud + VPS 手動デプロイ

**理由:**
- Supabase Cloud 無料プランでテスト段階のデータ量は十分
- VPS には既に nginx + systemd の運用基盤があり、test 環境だけ `enjine_deployer` 実行へ切り出しやすい
- 手動デプロイは `git pull → npm install → npm run build → sudo systemctl restart enjine-test` の 4 コマンドで完結
- certbot による SSL 取得は既存サブドメインと同じ手順で統一

### 見送った案

1. **Docker Compose でフルコンテナ化**
   - 理由: テスト段階では過剰。PM2 の方が既存運用と統一性がある
   - 本番化時に再検討の余地あり

2. **Supabase セルフホスト（Docker）**
   - 理由: RAM 消費が大きい（2-3GB）。既存サービスとの共存リスク
   - Cloud 無料プランで十分

3. **Vercel デプロイ**
   - 理由: 元の Task 43 定義だったが、VPS 一元管理の方針に変更済み（Naoki 承認）

## 影響範囲

### コードベースへの変更（最小限）
- `ecosystem.config.js` — 新規作成（PM2 設定）
- `.env.production.example` — 新規作成（テスト/本番用環境変数テンプレート）

### VPS 上の作業（主作業）
- nginx 設定ファイル追加（`/etc/nginx/sites-available/enjine-test`）
- SSL 証明書取得（certbot）
- プロジェクトディレクトリ作成・git clone
- `.env.production` 作成（実際の値を設定）
- PM2 プロセス登録

### 外部サービス設定
- Supabase Cloud プロジェクト作成 + マイグレーション適用
- LINE Login チャネルのコールバック URL 追加
- Google OAuth のリダイレクト URI 追加
- Apple Sign-In の Domains and Subdomains / Return URLs 追加
- Stripe Webhook エンドポイント追加

## 実装ステップ

### Step 1: Supabase Cloud プロジェクト作成・スキーマ適用
📍コミットポイント: なし（外部サービス設定のみ）

1. Supabase Cloud の既存プロジェクト数を確認（無料プラン上限: 2）
2. https://supabase.com でプロジェクト作成
   - プロジェクト名: `enjine-test`
   - リージョン: Northeast Asia (Tokyo)
   - PostgreSQL パスワード: 強力なパスワードを生成・記録
3. ダッシュボードから以下を記録:
   - `NEXT_PUBLIC_SUPABASE_URL` （Project URL）
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` （anon public key）
   - `SUPABASE_SERVICE_ROLE_KEY` （service_role key）
4. ローカルから Supabase CLI でマイグレーション適用:
   ```bash
   # enjine_app ディレクトリで実行
   supabase link --project-ref <project-ref>
   supabase db push
   ```
   - 43 マイグレーションファイルが順次適用される
5. マイグレーション適用後の検証:
   - Storage バケット存在確認（`companies`, `job-postings`, `messages`, `badge-documents` — マイグレーションで自動作成済み）
   - 主要テーブル存在確認（Supabase ダッシュボード Table Editor で `companies`, `users`, `projects` 等）
   - RLS ポリシー有効確認（Table Editor > Policies タブ）

### Step 2: デプロイ用ファイル作成・ローカル検証・push
📍2026-03-30 更新: test 環境の正式 runtime は `systemd + User=enjine_deployer + port 3037`。PM2 設定は緊急ロールバック用途としてのみ残す。
📍コミットポイント: `scripts/deploy/start-test-env.sh` + `ops/systemd/enjine-test.service` + `.env.production.example` をコミット

1. `scripts/deploy/start-test-env.sh` と `ops/systemd/enjine-test.service` をプロジェクトに配置:
   - launcher script は `.env.production` を source して `next start -p 3037` を起動する
   - systemd unit は `User=enjine_deployer` / `WorkingDirectory=/var/www/enjine-test` / `ExecStart=/var/www/enjine-test/scripts/deploy/start-test-env.sh`
2. `ecosystem.config.js` は緊急ロールバック用として維持:
   ```javascript
   module.exports = {
     apps: [{
       name: 'enjine-test',
       script: 'node_modules/.bin/next',
       args: 'start -p 3037',
       cwd: '/var/www/enjine-test',
       env_file: '.env.production',
       instances: 1,
       autorestart: true,
       max_memory_restart: '1G',
       env: {
         NODE_ENV: 'production',
         PORT: 3037,
       },
     }],
   };
   ```
3. `.env.production.example` をプロジェクトルートに作成（`.env.example` をベースに本番用値のプレースホルダ）:
   ```env
   # === Supabase ===
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
   SUPABASE_SERVICE_ROLE_KEY=<service-role-key>

   # === App ===
   # NEXT_PUBLIC_APP_URL: アプリ内リンク生成に使用
   NEXT_PUBLIC_APP_URL=https://enjine-test.yumeno-marketing.jp
   # NEXT_PUBLIC_BASE_URL: robots.ts / sitemap.ts で使用（未設定だとSEO系が壊れる）
   NEXT_PUBLIC_BASE_URL=https://enjine-test.yumeno-marketing.jp
   JWT_SECRET=<generate-with: openssl rand -base64 32>
   ADMIN_JWT_SECRET=<generate-with: openssl rand -base64 32>
   NODE_ENV=production

   # === LINE Login ===
   LINE_CHANNEL_ID=<line-channel-id>
   LINE_CHANNEL_SECRET=<line-channel-secret>
   LINE_CALLBACK_URL=https://enjine-test.yumeno-marketing.jp/api/auth/line/callback

   # === LINE Messaging ===
   LINE_MESSAGING_CHANNEL_ACCESS_TOKEN=<line-messaging-token>

   # === Twilio (SMS) ===
   TWILIO_ACCOUNT_SID=<twilio-sid>
   TWILIO_AUTH_TOKEN=<twilio-auth-token>
   TWILIO_PHONE_NUMBER=<twilio-phone-number>

   # === Stripe ===
   STRIPE_SECRET_KEY=<stripe-test-secret-key>
   STRIPE_WEBHOOK_SECRET=<stripe-webhook-secret>
   STRIPE_ANTISOCIAL_CHECK_PRICE_ID=<stripe-price-id>
   ANTISOCIAL_CHECK_PRICE_JPY=<price-in-jpy>

   # === Google OAuth ===
   GOOGLE_CLIENT_ID=<google-client-id>
   GOOGLE_CLIENT_SECRET=<google-client-secret>
   GOOGLE_CALLBACK_URL=https://enjine-test.yumeno-marketing.jp/api/auth/google/callback

   # === Apple Sign-In ===
   APPLE_CLIENT_ID=<apple-client-id>
   APPLE_TEAM_ID=<apple-team-id>
   APPLE_KEY_ID=<apple-key-id>
   # APPLE_PRIVATE_KEY: .p8 ファイルの中身を1行にする（改行を \n に置換）
   # 例: -----BEGIN PRIVATE KEY-----\nMIGTAg...\n-----END PRIVATE KEY-----
   APPLE_PRIVATE_KEY=<apple-private-key-single-line>
   APPLE_CALLBACK_URL=https://enjine-test.yumeno-marketing.jp/api/auth/apple/callback

   # === NTA (国税庁法人番号API) ===
   NTA_APP_ID=<nta-app-id>

   # === Cron ===
   CRON_SECRET=<generate-with: openssl rand -base64 32>
   ```
4. ローカルで検証:
   ```bash
   npm run verify   # lint + type-check + test
   npm run build    # Next.js production build
   npm run start:test-env
   ```
5. commit & push:
   ```bash
   git add scripts/deploy/start-test-env.sh ops/systemd/enjine-test.service ecosystem.config.js .env.production.example
   git commit -m "chore: add systemd runtime artifacts for test deploy"
   git push origin master
   ```

### Step 3: VPS 環境準備・nginx・SSL
📍コミットポイント: なし（VPS 設定のみ）

1. nginx 既存設定の競合チェック:
   ```bash
   # sites-enabled に同名 or server_name 重複がないことを確認
   grep -r "enjine-test" /etc/nginx/sites-enabled/ 2>/dev/null
   grep -r "server_name.*enjine-test" /etc/nginx/sites-available/ 2>/dev/null
   ```
2. DNS A レコード確認:
   ```bash
   dig enjine-test.yumeno-marketing.jp +short
   # → 162.43.33.165 が返ること
   ```
   DNS 未伝播の場合の検証方法:
   ```bash
   curl --resolve enjine-test.yumeno-marketing.jp:80:162.43.33.165 http://enjine-test.yumeno-marketing.jp/
   ```
3. nginx 設定ファイル作成:
   ```bash
   sudo nano /etc/nginx/sites-available/enjine-test
   ```
   ```nginx
   server {
       listen 80;
       server_name enjine-test.yumeno-marketing.jp;

       location / {
           proxy_pass http://127.0.0.1:3037;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection 'upgrade';
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
           proxy_cache_bypass $http_upgrade;
       }
   }
   ```
4. 設定有効化:
   ```bash
   sudo ln -s /etc/nginx/sites-available/enjine-test /etc/nginx/sites-enabled/
   sudo nginx -t
   sudo systemctl reload nginx
   ```
5. SSL 証明書取得:
   ```bash
   sudo certbot --nginx -d enjine-test.yumeno-marketing.jp
   ```
   - certbot が nginx 設定を自動的に HTTPS 対応に書き換える
6. プロジェクトディレクトリ作成・clone:
   ```bash
   mkdir -p /var/www/enjine-test
   cd /var/www/enjine-test
   git clone <repository-url> -b master .
   npm install
   ```

### Step 4: 環境変数・ビルド・PM2 起動・管理者作成
📍コミットポイント: なし（VPS 設定のみ）

1. `.env.production` を作成:
   ```bash
   cd /var/www/enjine-test
   cp .env.production.example .env.production
   nano .env.production  # Step 1 で取得した Supabase キー等を設定
   ```
2. ビルド実行:
   ```bash
   npm run build
   ```
3. PM2 起動:
   ```bash
   pm2 start ecosystem.config.js
   pm2 save
   ```
4. PM2 自動起動の確認（VPS 再起動後も自動復帰するか）:
   ```bash
   pm2 startup  # 未設定の場合のみ。既に設定済みなら不要
   ```
5. 初期管理者アカウント作成:
   ```bash
   npx tsx scripts/create-admin.ts --email <admin-email> --password <admin-password> --name "<admin-name>"
   ```
6. テスト用 seed データ投入（最小限 — 動作確認に必要な企業1社 + ユーザー1名）:
   ```bash
   # Supabase ダッシュボードの SQL Editor、または psql で直接投入
   # 具体的なSQL は動作確認時に必要に応じて作成
   ```

### Step 5: 外部サービスのコールバック URL 設定
📍コミットポイント: なし（外部サービス設定のみ）

1. **LINE Login チャネル**（LINE Developers Console）:
   - コールバック URL に追加: `https://enjine-test.yumeno-marketing.jp/api/auth/line/callback`
2. **Google OAuth**（Google Cloud Console）:
   - 承認済みリダイレクト URI に追加: `https://enjine-test.yumeno-marketing.jp/api/auth/google/callback`
3. **Apple Sign-In**（Apple Developer Console > Certificates, Identifiers & Profiles > Services IDs）:
   - Domains and Subdomains に `enjine-test.yumeno-marketing.jp` を追加
   - Return URLs に `https://enjine-test.yumeno-marketing.jp/api/auth/apple/callback` を追加
4. **Stripe Webhook**（Stripe Dashboard > Developers > Webhooks）:
   - エンドポイント URL 追加: `https://enjine-test.yumeno-marketing.jp/api/webhooks/stripe`
   - リッスンするイベント: `identity.verification_session.verified`, `identity.verification_session.requires_input`, `checkout.session.completed`
   - Webhook Signing Secret を `.env.production` の `STRIPE_WEBHOOK_SECRET` に設定

### Step 6: 動作確認チェックリスト
📍コミットポイント: 問題があれば修正してコミット

#### 基本動作
- [ ] `https://enjine-test.yumeno-marketing.jp` にアクセスしてトップページが表示される
- [ ] SSL 証明書が有効（ブラウザで鍵マーク確認）
- [ ] レスポンシブ表示（モバイル・デスクトップ）

#### 認証フロー
- [ ] LINE ログインが動作する（リダイレクト → コールバック → セッション作成）
- [ ] SMS 認証コードが送信・検証できる
- [ ] Google OAuth が動作する
- [ ] Apple Sign-In が動作する
- [ ] ログアウトが正常に動作する

#### DB 接続
- [ ] Supabase Cloud への接続が確立（企業一覧等のデータ取得）
- [ ] RLS ポリシーが正常に機能

#### 管理画面
- [ ] `/admin` にアクセスし、Step 4-5 で作成した管理者でログインできる
- [ ] 企業一覧・案件一覧が表示される

#### 主要機能
- [ ] 企業登録フローが完了する
- [ ] 案件投稿ができる

#### インフラ
- [ ] `systemctl status enjine-test` が `active (running)`
- [ ] `ss -ltnp | grep 3037` で `enjine_deployer` 所有の listener を確認
- [ ] nginx アクセスログにリクエストが記録される
- [ ] `journalctl -u enjine-test -n 50 --no-pager` に致命的なエラーがない

#### Cron ジョブ（手動テスト — VPS の crontab 設定は後日）
- [ ] 受注意欲自動変更: `curl -H "Authorization: Bearer $CRON_SECRET" https://enjine-test.yumeno-marketing.jp/api/cron/receiving-interest-decay`
- [ ] 反社チェック期限通知: `curl -H "Authorization: Bearer $CRON_SECRET" https://enjine-test.yumeno-marketing.jp/api/cron/antisocial-check-expiry`
- [ ] バッジ有効期限チェック: `curl -H "Authorization: Bearer $CRON_SECRET" https://enjine-test.yumeno-marketing.jp/api/cron/badge-expiration`

## リスクとロールバック

### リスク

| リスク | 影響度 | 対策 |
|---|---|---|
| Supabase Cloud 無料プラン制限超過 | 中 | テストデータは最小限に。500MB 超えたら Pro プラン or セルフホスト検討 |
| VPS メモリ不足（ビルド時） | 低 | 空き 4.8GB あり十分。問題時は `NODE_OPTIONS=--max-old-space-size=2048` |
| 既存 root PM2 / docker-proxy とのポート競合 | 中 | `3037` に固定し、listener PID を切替前後で必ず確認 |
| DNS 伝播遅延 | 低 | 最大 24-48 時間。`curl --resolve` で先行確認可 |
| LINE/Google/Apple のコールバック URL 設定漏れ | 中 | チェックリストで個別確認 |
| Stripe Webhook Secret 不一致 | 中 | 本人確認・反社チェック課金が Silent Fail になる。Stripe Dashboard のログで確認 |
| Next.js 16 + Node.js 24 の互換性問題 | 低 | 開発環境で動作確認済みの組み合わせ |

### ロールバック手順

#### VPS 側
```bash
# 1. PM2 プロセス停止・削除
pm2 stop enjine-test
pm2 delete enjine-test
pm2 save

# 2. nginx 設定削除
sudo rm /etc/nginx/sites-enabled/enjine-test
sudo rm /etc/nginx/sites-available/enjine-test
sudo nginx -t && sudo systemctl reload nginx

# 3. SSL 証明書削除（任意）
sudo certbot delete --cert-name enjine-test.yumeno-marketing.jp

# 4. .env.production を退避（機密情報含むため安全な場所へ）してからディレクトリ削除
cp /var/www/enjine-test/.env.production ~/enjine-test-env-backup
sudo rm -rf /var/www/enjine-test
```

#### 外部サービス側
- **LINE Login**: コールバック URL からテスト環境の URL を削除
- **Google OAuth**: リダイレクト URI からテスト環境の URL を削除
- **Apple Sign-In**: Domains / Return URLs からテスト環境を削除
- **Stripe Webhook**: テスト環境向けエンドポイントを削除
- **Supabase Cloud**: 必要ならプロジェクト削除前に SQL dump 取得（`supabase db dump`）、その後ダッシュボードから削除
- **DNS**: A レコード削除（任意 — 残しても害はない）

## テスト計画

1. **Step 6 のチェックリスト**を全項目実施
2. 関係者（Naoki・ヒクグモ）にテスト URL を共有し、主要フローを手動検証
3. 問題発見時はローカルで修正 → git push → VPS で git pull + rebuild
4. 認証系の異常系確認: 無効なコールバック URL、期限切れ SMS コード、Webhook 署名検証失敗時の挙動

## 未決事項

| 項目 | 状態 | 担当 |
|---|---|---|
| Cron ジョブの定期実行方法（VPS の crontab or 外部サービス）| 後日決定 | — |
| テスト用 seed データの内容・スクリプト化 | 後日対応 | — |
| テスト環境のアクセス制限（Basic認証等で部外者を弾くか）| 後日検討 | Naoki |

## 手動デプロイ手順書（運用時）

テスト環境への変更反映手順:

```bash
# VPS に SSH
ssh user@162.43.33.165

# プロジェクトディレクトリに移動
cd /var/www/enjine-test

# 最新コード取得
git pull origin master

# 依存更新（package.json 変更時のみ）
npm install

# ビルド
npm run build

# systemd 再起動
sudo systemctl restart enjine-test

# 動作確認
sudo systemctl status enjine-test --no-pager
sudo journalctl -u enjine-test -n 20 --no-pager
```

## codex-delegate レビュー結果（2026-03-17）

**Verdict: NEEDS WORK → 修正済み**

修正した指摘事項:
- ローカルでのファイル作成・verify・push ステップを Step 2 として追加
- 初期管理者アカウント作成手順を Step 4-5 に追加
- Storage バケットは migration で自動作成済みのため、手動作成→存在確認に変更
- `.env.production.example` に `ANTISOCIAL_CHECK_PRICE_JPY` と `NEXT_PUBLIC_BASE_URL` を追加（用途コメント付き）
- `APPLE_PRIVATE_KEY` の改行形式の注意書きを追加
- Cron URL を実コードのルートに合わせて修正（`receiving-interest-decay`, `antisocial-check-expiry`, `badge-expiration`）
- Apple Sign-In の設定箇所を「Domains and Subdomains / Return URLs」に修正
- 着手ブロッカー4件を「未決事項」から「開始条件」に昇格
- ロールバック手順に外部サービス側の復旧手順を追加
- nginx 既存設定の競合チェックステップを追加
- DNS 未伝播時の検証方法（`curl --resolve`）を追加
- PM2 自動起動確認（`pm2 startup`）を追加
- `.env.production` の退避手順をロールバックに追加
