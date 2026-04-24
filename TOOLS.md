# TOOLS.md - Local Notes

## Discord（エルガード サーバー）

| チャンネル | ID | 用途 |
|------------|-----|------|
| #general（全体会話） | 1476866422255915009 | 全体連絡・メンション応答 |
| #承認待ち | （※チャンネルID確認後に記録） | 承認フロー |
| ジン作業チャンネル | 1478632013568282777 | メイン作業チャンネル |

### Webhook

| 用途 | URL |
|------|-----|
| ACP通知 | 非追跡のローカル環境変数 `DISCORD_ACP_WEBHOOK_URL` で管理 |

### ユーザーID

| ユーザー | ID |
|----------|-----|
| ジン（Bot） | 1481222096410513408 |
| AY / asa4058（アサクラさん） | 628392060227026954 |
| Naoki / naoki_0420（高橋直希） | 909061526537793536 |
| ヒクグモ | 827812901154848788 |
| アルマンド（Bot） | 1476868135020662887 |

## 先方データ（Firestoreダンプ）

| 項目 | 値 |
|------|-----|
| 所在 | `pre_infomation/firestore_dump/2026-03-12T08:26:40_91196/all_namespaces/all_kinds/` |
| ファイル数 | 1025個 |
| 形式 | バイナリ（Firestoreエクスポート標準形式） |
| 元サービス | 既存 kensetsu-engine.jp（Firebase/NestJS） |
| 用途 | データ移行時のマッピング参照 |

## テスト環境（VPS）

| 項目 | 値 |
|------|-----|
| ドメイン | `enjine-test.yumeno-marketing.jp` |
| VPS IP | `162.43.33.165` |
| SSHユーザー | `enjine_deployer` |
| デプロイ先 | `/var/www/enjine-test` |
| ポート | `3037`（2026-03-28 port 3030 競合回避で変更） |
| 実行主体 | `systemd` + `User=enjine_deployer`（2026-03-30 以降の正） |
| systemd サービス名 | `enjine-test` |
| PM2 config | `ecosystem.config.js`（緊急ロールバック用。正式運用では使わない） |
| Supabase Project Ref | `oylzjgoudjlhfztvzrsf` |
| SSL | Let's Encrypt (certbot --nginx) |
| OS | Ubuntu 25.04 |
| Node.js | v24 |
| Docker | v28（今回は未使用） |
| RAM | 7.7GB |
| 本番ドメイン | kensetsu-engine.jp（先方管理、本番時に切り替え） |
| 構成確定 | 2026-03-17 Naoki・ヒクグモ承認済み |

| 管理画面 | `https://enjine-test.yumeno-marketing.jp/admin/login` |
| Sentry | 設定済み |
| Basic認証 | ID: `testuser` / PW: `enjoyworks`（nginx設定、2026-03-28 Naoki指示） |
| 未設定 | Twilio (SID/Auth Token/Phone), NTA_APP_ID |

### デプロイ手順（手動）

```bash
ssh enjine_deployer@162.43.33.165
cd /var/www/enjine-test
git pull origin master
npm install       # package.json変更時のみ
npm run build
sudo systemctl restart enjine-test
sudo systemctl status enjine-test --no-pager
curl -I https://enjine-test.yumeno-marketing.jp/admin/login
```

- root 権限が必要な `systemctl` / nginx 操作はアルマンドに依頼する
- `pm2 status` は test 環境の source of truth ではない。live listener は `systemctl status enjine-test` を正にする
- `scripts/deploy/start-test-env.sh` は `.env.production` を shell source しない。`APPLE_PRIVATE_KEY` など空白を含む値でも起動できる前提

## 開発環境

| 項目 | 値 |
|------|-----|
| フレームワーク | Next.js (App Router) |
| 言語 | TypeScript |
| DB | Supabase (PostgreSQL) |
| 認証 | LINE Login + SMS (Twilio) |
| 決済 | Stripe |
| スタイリング | Tailwind CSS |

## Notion

| 項目 | 値 |
|------|-----|
| 親ページ | enjine_app (`320def38696680a4bd54ecb998478e8e`) |
| タスク管理DB | `320def38696681588761d1d17b2a6a17` |
| メモDB | `320def38696681e98420c89138a4b28b` |
| インテグレーション | lstep-el (Internal) |

## スプレッドシート連携

| 項目 | 値 |
|------|-----|
| スプレッドシート | `1hFhJs6waxaQs9eyiPTXXj9VmQ97p4zc6qawiFEKXQus` |
| サービスアカウント | `claude-sheets-access@studygo-claude-naoki.iam.gserviceaccount.com` |
| キーファイル | `~/.config/gcloud/enjine-sheets-sa.json` |
| 設定ファイル | `.sheets-config.json`（.gitignore済み） |
| ドキュメント | `SPREADSHEET.md` |

### スクリプト

| コマンド | 用途 |
|----------|------|
| `scripts/acp/acpctl sheets-status --strict` | スプレッドシート設定・キーファイル存在確認 |
| `scripts/acp/acpctl verification-sheets` | `検証チェックリスト` / `確認テンプレ` を先方共有向けの最新構造に再生成 |
| `scripts/acp/acpctl discord-export --channel-id <ID> --account gin ...` | Discord 対象チャンネル履歴を export（`~/.openclaw/openclaw.json` の token を利用） |
| `scripts/acp/acpctl discord-checklist-gap --export-dir tmp/discord-channel-exports/<ID>` | export 済み client 発話と `検証チェックリスト` の未反映候補を機械抽出 |
| `scripts/acp/acpctl daily-report-draft --time 20:00 --json` | commit + Notion から日報下書きを生成 |
| `scripts/acp/acpctl daily-report --time 20:00 --done "..." --next "..."` | 日報記録 |
| `scripts/acp/acpctl milestone --rank 1 --name "..." --type "..." --owner "..." --target-date YYYY-MM-DD` | マイルストーン記録 |
| `scripts/acp/acpctl work-log-draft --page-id <PAGE_ID> --plan-path <PLAN_PATH> --workflow plan_execution --append` | plan_execution 完了後の作業ログ自動記録 |
| `scripts/acp/acpctl work-log -t "種別" -g "対象" -s "概要" -h 工数` | 作業ログ記録 |
| `scripts/acp/acpctl build-log -a TEST -p ios -v 1.0.0 -b 1` | ビルドログ記録 |
| `scripts/acp/acpctl schedule-task --task "..." --start YYYY-MM-DD --end YYYY-MM-DD --status "..."` | 実工程表記録 |
| `scripts/acp/acpctl estimate --name "..." --summary "..." --days 1 --unit-price 50000` | 見積もり記録 |
| `scripts/acp/acpctl fix-request --kind バグ --priority 高 --content "..." --status 未着手` | 修正依頼記録 |
| `scripts/acp/acpctl qa-entry --kind 質問 --question "..." --status 未回答` | 質問・確定事項記録 |
| `scripts/acp/acpctl knowledge-log --type 運用 --event "..." --action "..." --lesson "..."` | ログ・ナレッジ記録 |
| `scripts/acp/acpctl company-audit help` | company structured audit の標準入口と実行順を表示 |
| `scripts/acp/acpctl company-audit coverage --env-file tmp/task67-remote.env` | structured coverage / baseline artifact を生成 |
| `scripts/acp/acpctl company-audit suite --env-file tmp/task67-remote.env` | audit / triage / disposition の aggregate artifact を生成 |
| `scripts/acp/acpctl test-env-runtime help` | test環境 runtime の正規手順を表示 |
| `scripts/acp/acpctl test-env-runtime verify --remote` | test環境 systemd/runtime の疎通確認 |
| `scripts/acp/acpctl test-env-runtime handoff --for-armando` | アルマンド向け root 作業文面を生成 |

### 種別一覧

新機能 / 改善 / バグ修正 / 技術的負債 / 緊急対応 / 調査 / 環境構築 / ドキュメント

### 補足

- `日報` はまず `daily-report-draft` を使って下書きを作る
- `plan_execution` 完了時の `作業ログ` は `work-log-draft --append` を使って自動記録する。通常の `work-log` は手動作業や補助作業の記録用
- `開発レポート` は集計シート。ACP から直接 append しない
- company structured fields の監査 / triage / cleanup は [docs/reference/2026-03-31_company-data-review-runbook.md](/Users/uenoyama/claude_projects/enjine_app/docs/reference/2026-03-31_company-data-review-runbook.md) を正にする
- 入口は raw `node` 直叩きではなく `scripts/acp/acpctl company-audit ...` を優先する

### Secrets

- ACP 補助スクリプトは環境変数を次の順で解決する: `process env` → `repo/.env.local` → `~/.openclaw/openclaw.json` の `env.vars`
- プロジェクト固有の secret は `repo/.env.local` を正にする
- `~/.openclaw/openclaw.json` の `env.vars` はマシン共通 fallback に限る
- Discord webhook URL は `DISCORD_ACP_WEBHOOK_URL` で管理する
- Notion token は `NOTION_TOKEN` を正とし、`NOTION_INTERNAL_TOKEN` は互換 alias として扱う
- 現在の解決状態は `scripts/acp/acpctl env-status` で確認できる
- トークンや webhook URL を Markdown・Plan・Skill に直書きするな

### ACP CLI

- ACP 補助スクリプトの入口は `scripts/acp/acpctl`
- まず `scripts/acp/acpctl help` を見ろ
- 個別コマンドの詳細は `scripts/acp/acpctl <command> --help`
- review / Notion / runtime status / cleanup は原則 `acpctl` 経由で呼ぶ
- Notion の読み取りは必ず `scripts/acp/acpctl notion-query ...` を使う
- raw `curl`、Notionスキル、生 JSON、全件 JSON で Notion を読むな

### タスク管理DB プロパティ

| プロパティ | 型 | 選択肢 |
|------------|------|--------|
| タスク名 | title | - |
| ステータス | select | Plan未作成 / Plan作成済（codex未レビュー） / Plan作成済（codexレビュー済） / 実装済 |
| 担当 | select | ジン / ヒクグモ |
| 優先度 | select | 高 / 中 / 低 |
| 期限 | date | - |
| Phase | select | Phase 1 / Phase 2 / Phase 3 / Phase 4 |
| カテゴリ | select | 環境構築・基盤 / 認証 / 企業管理 / ユーザー管理 / 案件管理 / 企業・ユーザー検索 / マッチング / メッセージ / 通知 / 運営管理 / レスポンシブUI / 信頼性・認証機能 / 集客・外部連携機能 / 本番化対応 |
| Planファイル | rich_text | - |
| task内容 | rich_text | - |
| メモ | rich_text | - |

### メモDB プロパティ

| プロパティ | 型 | 選択肢 |
|------------|------|--------|
| タイトル | title | - |
| カテゴリ | select | 調査 / アイデア / 議事録 / ログ |
| 作成日 | date | - |
| 関連タスク | rich_text | - |
