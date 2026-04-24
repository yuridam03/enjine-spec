### 43-10. test環境プロセス実行主体の統一
- **背景/目的**:
  - `enjine-test` は現在 `root` 側 PM2 と `enjine_deployer` 側 PM2 が併存しており、`pm2 status` をどのユーザーで確認したかによって状態が食い違う。
  - 実際に `3037` の live listener は `root` 所有の `next-server` で、`enjine_deployer` 側の PM2 は `errored` のまま残っていた。運用確認・障害切り分け・再デプロイのたびに認識ズレを生んでいる。
  - test 環境だけでも実行主体を一本化し、`deploy / build / restart / health check` の責任境界を明確にする。
  - 本 task では `enjine-test` を `systemd + User=enjine_deployer` で独立運用し、`root` は nginx / systemd 管理のみに寄せる。
- **非ゴール**:
  - VPS 上の他サービス（`d-six`, `sales-system` など）まで `root` PM2 から切り出すこと
  - 本番環境の運用方式変更
  - CI/CD 自動化や blue-green deploy 導入
- **関連する過去plan**:
  - [2026-03-17_task43-deploy-test-environment.md](./2026-03-17_task43-deploy-test-environment.md)
  - [2026-03-27_task24-1_admin-initial-load-performance.md](./2026-03-27_task24-1_admin-initial-load-performance.md)
  - [2026-03-29_task24-2_admin-companies-pagination.md](./2026-03-29_task24-2_admin-companies-pagination.md)
- **前提条件・制約**:
  - `root` 権限が必要な作業（systemd Unit 作成、有効化、起動確認、既存 root PM2 からの切り離し）はアルマンド担当とする。
  - `enjine-test` 以外の root PM2 管理プロセスには影響を与えない。
  - デプロイ先ディレクトリは `/var/www/enjine-test`、実行ユーザーは `enjine_deployer` を維持する。
  - listen port は引き続き `3037`、nginx の upstream 先も `127.0.0.1:3037` のままとする。
- **設計方針**:
  - `enjine-test` は `pm2-root.service` から外し、`systemd` unit で `User=enjine_deployer` として起動する。
  - `systemd` 側は `WorkingDirectory=/var/www/enjine-test`、`ExecStart=/usr/bin/npm exec next start -p 3037` または同等の安定コマンドで固定し、`.env.production` を明示的に読み込む。
  - 再起動導線は `sudo systemctl restart enjine-test` に一本化し、`pm2 restart enjine-test` は test 環境の正式手順から外す。
  - app 側 docs / TOOLS / 運用手順は `root PM2` 前提を削り、`systemd + enjine_deployer` に揃える。
- **影響範囲**:
  - VPS の systemd unit（新規）
  - `/var/www/enjine-test` 配下の起動前提（必要なら launcher script）
  - [TOOLS.md](/Users/uenoyama/claude_projects/enjine_app/TOOLS.md)
  - test 環境デプロイ関連 docs
  - 必要に応じて `ecosystem.config.js`（test 環境で使わない前提の明記）
- **実装ステップ**:
  1. 現行の root PM2 / `enjine_deployer` PM2 / `3037` listener の実体を記録し、切替前の source of truth を残す。
  2. `enjine-test` 用 systemd unit 案を作成し、`User=enjine_deployer`, `WorkingDirectory=/var/www/enjine-test`, `EnvironmentFile=.env.production` 相当の読み込み方式を確定する。
  3. アルマンドが root 権限で unit を配置・`daemon-reload`・`enable`・`start` を実施する。
  4. root PM2 管理下の `enjine-test` を停止または削除し、`3037` が systemd 管理プロセスだけで listen する状態にする。
  5. `systemctl status enjine-test`, `curl http://127.0.0.1:3037/admin/login`, 認証付き `/api/admin/companies?status=active` で live 確認する。
  6. repo 側 docs / TOOLS / deploy 手順を更新し、`ssh -> git pull -> npm run build -> sudo systemctl restart enjine-test` を正式フローとして固定する。
- **リスクとロールバック**:
  - リスク: unit の env 読み込みに失敗し、Next.js が 500 を返す。
    - 対策: 切替前に手動 `env + next start -p 3037` で起動条件を再確認し、unit の `ExecStartPre` または wrapper script を使って安定化する。
  - リスク: root PM2 側の古い listener が残り、二重起動になる。
    - 対策: 切替時に `3037` の owner PID を確認し、systemd 起動後に単一 PID であることを必須確認にする。
  - リスク: 他の root PM2 管理サービスに影響が及ぶ。
    - 対策: `enjine-test` だけを対象にし、root PM2 全体の設定変更は行わない。
  - ロールバック: systemd unit を停止し、必要なら root PM2 側の `enjine-test` を一時復旧させる。
- **テスト計画**:
  - `systemctl status enjine-test` が `active (running)` になること
  - `ps -fp <PID>` で `User=enjine_deployer` の Next.js プロセスが `3037` を listen していること
  - `curl -I https://enjine-test.yumeno-marketing.jp/admin/login` が `200`
  - 認証付き `/api/admin/companies?status=active` が `20件 + nextCursor` を返すこと
  - reboot 後も unit が自動起動し、`root` / `enjine_deployer` の二重 PM2 参照が不要になること
- **役割分担**:
  - アルマンド:
    - systemd unit 作成
    - 有効化 / 起動確認
    - root 側 PM2 からの切り離し
  - ヒクグモ / Codex:
    - Plan / docs / 手順整備
    - app 側前提確認
    - 切替後の API / 画面検証
- **実装決定（2026-03-30）**:
  - unit の `ExecStart` は wrapper script `scripts/deploy/start-test-env.sh` を使う
  - `ecosystem.config.js` は test 環境の正式 runtime から外し、緊急ロールバック用 artifact としてのみ残す
  - wrapper script は `.env.production` を `source` せず、`KEY=VALUE` を安全に読み取る方式にする
  - unit では `PATH` と `NPM_BIN=/usr/bin/npm` を明示し、`enjine_deployer` の login shell 依存を避ける
- **アルマンド handoff（root 作業）**:
  ```bash
  sudo cp /var/www/enjine-test/ops/systemd/enjine-test.service /etc/systemd/system/enjine-test.service
  sudo systemctl daemon-reload
  sudo systemctl enable enjine-test
  sudo systemctl restart enjine-test
  sudo systemctl status enjine-test --no-pager
  sudo ss -ltnp | grep 3037

  # root PM2 側の旧 listener が残る場合のみ確認・切り離し
  sudo -H pm2 describe enjine-test
  sudo -H pm2 delete enjine-test
  ```
  - 切替後は `curl -I https://enjine-test.yumeno-marketing.jp/admin/login` と、認証付き `/api/admin/companies?status=active` で live 確認する
