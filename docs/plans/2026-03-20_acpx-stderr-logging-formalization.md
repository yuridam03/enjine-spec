### OpenClaw / acpx stderr永続化の正式対応
- **背景/目的**:
  `gin` 配下の ACP 実行で `acpx exited with code 1` が間欠的に発生しているが、現状は `queue owner` の `stdio` が破棄されるため、`interactive prompt`、`permission prompt`、`codex CLI` 内部クラッシュのどれが原因か切り分けに必要な証跡が残らない。場当たり的なローカルパッチではなく、OpenClaw / `acpx` の正式設定として stderr/stdout を永続化し、失敗時に run 単位の痕跡を追えるようにする。
- **非ゴール**:
  `codex` 側クラッシュそのものの修正、Discord/Notion ワークフローの再設計、既存ログ基盤の全面刷新、外部ログ基盤への送信は含めない。
- **関連する過去plan**:
  `docs/plans/2026-03-14_task41-e2e-testing-1_infrastructure.md`
  `docs/plans/2026-03-14_task40-security-hardening-1_headers-https.md`
  `docs/plans/2026-03-20_acpx-stderr-logging-formalization.md`
- **前提条件・制約**:
  現行 OpenClaw 設定では `plugins.entries.acpx.config.permissionMode = approve-all` であり、恒常的な permission deny は主因ではない前提で進める。
  `acpx` は OpenClaw 同梱の CLI を使用しており、`queue owner` は detached + `stdio: "ignore"` で起動されている。このため queue owner 自身の stderr/stdout は構造的に失われる。
  正式対応は OpenClaw 側の場当たりフックではなく、`acpx` 側にログ設定を持たせ、OpenClaw から plugin config を渡す形にする。
  ログはローカルファイル保存を第一段階とし、PII/secret 混入を前提に権限制御とサイズ制御を必須にする。
- **設計方針**:
  `acpx` に logging config を追加し、queue owner と agent child の stderr/stdout を run/session 単位でファイルへ保存する。OpenClaw は `plugins.entries.acpx.config.logging` を `acpx` へ渡す責務だけを持つ。
  ログ保存は常時フル verbose 強制ではなく、「stderr/stdout の原文保存 + 既存 verbose ログは従来どおり」の二層に分ける。これにより通常運用のノイズを増やさず、失敗時の痕跡だけを残せるようにする。
  失敗時は `sessions.json` または ACP stream に `lastErrorLogPath`、`lastStdoutLogPath`、`possibleInteractivePrompt` を残し、親の `gin` から run 単位でたどれるようにする。
- **設定仕様案**:
  `plugins.entries.acpx.config.logging.enabled: boolean`
  `plugins.entries.acpx.config.logging.dir: string`
  `plugins.entries.acpx.config.logging.captureQueueOwnerStderr: boolean`
  `plugins.entries.acpx.config.logging.captureQueueOwnerStdout: boolean`
  `plugins.entries.acpx.config.logging.captureAgentStderr: boolean`
  `plugins.entries.acpx.config.logging.captureAgentStdout: boolean`
  `plugins.entries.acpx.config.logging.maxFilesPerSession: number`
  `plugins.entries.acpx.config.logging.maxBytesPerFile: number`
  `plugins.entries.acpx.config.logging.redactEnvKeys: string[]`
- **ログ出力仕様案**:
  出力先は `~/.openclaw/logs/acpx/<sessionId>/` を基本とする。
  queue owner 用に `queue-owner.stderr.log` / `queue-owner.stdout.log` を持ち、prompt 実行ごとに `<runId>.stderr.log` / `<runId>.stdout.log` を追加する。
  失敗時は `sessions.json` に `lastErrorLogPath` と `lastRunId` を保存し、stream 側には `acp-spawn:<runId>:error` と一緒にログパスを出す。
  `interactive prompt` が疑われる場合は stderr 末尾をパターン照合し、`possibleInteractivePrompt: true` を付与する。
- **実装境界**:
  `acpx` 側:
  `queue owner` 起動オプションの `stdio: "ignore"` を logging config 対応へ変更する。
  agent child の stderr/stdout を `process.stderr.write` するだけでなく、ファイルへ append する。
  run/session metadata にログパスと判定結果を保存する。
  OpenClaw 側:
  `plugins.entries.acpx.config.logging` を schema に追加し、`acpx` 起動 payload へ渡す。
  `openclaw status` やエラーレスポンスで `lastErrorLogPath` を見えるようにする。
- **実装ステップ**:
  1. `acpx` の config schema に `logging` を追加し、CLI / queue owner payload で受け渡せるようにする。コミットポイント: 設定受け渡し完成。
  2. `queue owner` 起動処理を変更し、`stdio: "ignore"` 固定をやめて queue owner stderr/stdout をログファイルへ流せるようにする。コミットポイント: queue owner 永続化。
  3. agent child の stderr/stdout を run 単位ファイルへ保存し、session metadata にログパスを持たせる。コミットポイント: run 単位追跡完成。
  4. stderr tail から `interactive prompt` 疑いを検出する簡易分類を追加し、`possibleInteractivePrompt` と `stderrTail` を失敗 metadata に残す。コミットポイント: 原因切り分け補助追加。
  5. OpenClaw plugin config schema を更新し、`plugins.entries.acpx.config.logging` を `acpx` へ渡す。`openclaw.json` への設定例も追加する。コミットポイント: OpenClaw 接続完了。
  6. `acpx exited with code 1`、permission prompt、意図的な対話待ちを模した失敗ケースで、ログが残ることと親 session からログパスが追えることを検証する。コミットポイント: 再現テスト完了。
- **リスクとロールバック**:
  stderr/stdout に secret が混ざる可能性がある。保存ディレクトリ権限を `700` 相当に制限し、必要なら redact 対象 env key を導入する。
  長時間実行や大量出力でログ肥大化する可能性がある。`maxFilesPerSession` と `maxBytesPerFile`、古い run の pruning を必須にする。
  queue owner の stdio 制御を変えるため、既存の detached 起動安定性に影響が出る可能性がある。最初は file append のみで、親 process への中継はしない。
  ロールバック時は `logging.enabled = false` で即停止できるようにし、コード側も logging 無効時は現行挙動へ戻るようにする。
- **テスト計画**:
  `logging.enabled = true` で queue owner / agent child の stderr がファイルへ残ることを確認する。
  意図的に `acpx exited with code 1` を起こし、`sessions.json` と stream に `lastErrorLogPath` が載ることを確認する。
  `interactive prompt` を発生させるモック agent で `possibleInteractivePrompt` が立つことを確認する。
  `logging.enabled = false` では既存挙動と互換であることを確認する。
- **未決事項**:
  stderr/stdout を run 単位の別ファイルに分けるか、session 単位の単一ファイル + marker にするかは未決。初期実装は追跡容易性を優先して run 単位を第一候補とする。
  `stderrTail` をどこまで親 session に返すかは未決。機密混入リスクがあるため、初期実装は path のみ返し、本文はローカル参照に限定する。
