# スプレッドシート連携ガイド

enjine_app の進捗管理用スプレッドシートとの連携方法。

## スプレッドシート

**URL**: https://docs.google.com/spreadsheets/d/1hFhJs6waxaQs9eyiPTXXj9VmQ97p4zc6qawiFEKXQus/edit

### シート構成

| シート | 用途 |
|--------|------|
| 日報 | 毎日の作業報告（9時/12時/20時） |
| マイルストーン | 主要マイルストーン管理 |
| 実工程表 | ガントチャート（日付連動・ステータス色分け） |
| 作業ログ | 作業実績（種別・工数・担当） |
| ビルド管理 | アプリビルド履歴 |
| 見積もり | 機能別工数・金額 |
| 開発レポート | 種別ごとの工数集計 |
| 修正依頼 | バグ/機能追加/仕様変更の管理 |
| 質問・確定事項 | クライアントとのQ&A |
| ログ・ナレッジ | 失敗事例・教訓 |
| 検証チェックリスト | 詳細な検証観点・確認結果・未確認範囲の管理 |
| 確認テンプレ | 先方共有用の要約テンプレート |

---

## セットアップ

### 1. 依存関係のインストール

```bash
cd /path/to/enjine_app
npm install
```

googleapis が依存関係に含まれています。

### 2. サービスアカウントキーの配置

Google Cloud Console からサービスアカウントキー（JSON）を取得し、安全な場所に保存。

```
サービスアカウント: claude-sheets-access@studygo-claude-naoki.iam.gserviceaccount.com
```

### 3. 設定ファイル

enjine_app ルートに `.sheets-config.json` を作成（既に存在する場合はスキップ）:

```json
{
  "spreadsheetId": "1hFhJs6waxaQs9eyiPTXXj9VmQ97p4zc6qawiFEKXQus",
  "keyFilePath": "/path/to/your/service-account-key.json",
  "apps": {
    "TEST": { "bundleId": "jp.enjine.app.test", "api": "Staging API" },
    "STG": { "bundleId": "jp.enjine.app", "api": "Staging API" },
    "PROD": { "bundleId": "jp.enjine.app", "api": "Production API" }
  },
  "workerName": "担当者名",
  "sheets": {
    "build": "ビルド管理",
    "work": "作業ログ"
  }
}
```

> `.sheets-config.json` は `.gitignore` に含まれているため、各自で作成が必要。

---

## 使い方

### まず設定状態を確認

```bash
scripts/acp/acpctl sheets-status --strict
```

### 作業ログの記録

```bash
cd /path/to/enjine_app
scripts/acp/acpctl work-log -t "種別" -g "対象" -s "概要" -h 工数
```

**例**:
```bash
scripts/acp/acpctl work-log -t "新機能" -g "認証" -s "LINE OAuth実装" -h 4
scripts/acp/acpctl work-log -t "バグ修正" -g "API" -s "N+1解消" -h 1
scripts/acp/acpctl work-log -t "調査" -g "インフラ" -s "Vercel設定調査" -h 0.5
```

**種別**: 新機能 / 改善 / バグ修正 / 技術的負債 / 緊急対応 / 調査 / 環境構築 / ドキュメント

### plan_execution 完了時の自動作業ログ

Codex/ACP の `plan_execution` 完了時は、手で `work-log` を組み立てるな。commit / push 成功後に次を実行する:

```bash
scripts/acp/acpctl run-id complete --plan-path "docs/plans/..." --workflow plan_execution
scripts/acp/acpctl work-log-draft --page-id <PAGE_ID> --plan-path "docs/plans/..." --workflow plan_execution --append
```

`work-log-draft` は Notion タスク、run_id の開始/完了時刻、run 中の commit から `種別 / 対象 / 概要 / 工数 / 備考` を自動確定する。失敗した場合は `実装済` 更新や完了通知の前に止まれ。

### ビルドログの記録

```bash
scripts/acp/acpctl build-log -a TEST -p ios -v 1.0.0 -b 1
scripts/acp/acpctl build-log -a PROD -p android -v 1.0.0 -b 1 --status "審査中"
```

**オプション**:
- `-a`: アプリ種別（TEST/STG/PROD）
- `-p`: プラットフォーム（ios/android）
- `-v`: バージョン
- `-b`: ビルド番号
- `--status`: ステータス（デフォルト: ビルド成功）
- `--note`: 備考

### 日報の記録

まず下書きを作る:

```bash
scripts/acp/acpctl daily-report-draft --time 20:00 --json
```

必要なら、そのまま追記前確認:

```bash
scripts/acp/acpctl daily-report-draft --time 20:00 --append --dry-run
```

手動で書く場合:

```bash
scripts/acp/acpctl daily-report --time 20:00 --done "Task44完了" --next "Task45着手"
```

### マイルストーンの記録

```bash
scripts/acp/acpctl milestone --rank 1 --name "Task45完了" --type "フロント" --owner "上野山" --target-date 2026-03-24
```

### 実工程表の記録

```bash
scripts/acp/acpctl schedule-task --task "Task45-1" --priority 1 --start 2026-03-24 --end 2026-03-24 --status 完了
```

### 見積もりの記録

```bash
scripts/acp/acpctl estimate --name "通知改善" --summary "通知文面調整" --days 1 --unit-price 50000
```

### 修正依頼の記録

```bash
scripts/acp/acpctl fix-request --kind バグ --priority 高 --content "認証不具合" --status 未着手
```

### 質問・確定事項の記録

```bash
scripts/acp/acpctl qa-entry --kind 質問 --question "本番公開日" --status 未回答
```

### ログ・ナレッジの記録

```bash
scripts/acp/acpctl knowledge-log --type 運用 --event "heartbeat軽量化" --action "lightContext適用" --lesson "重い文脈を避ける"
```

### 開発レポート

`開発レポート` は集計シートとして扱う。ACP から直接 append するな。

---

## Claude Code での利用

Claude Code / ACP から使う時は、Node スクリプトを直叩きするな。必ず `scripts/acp/acpctl` 経由に寄せる。

最初に設定状態を確認:

```bash
scripts/acp/acpctl sheets-status --strict
```

その後、必要なら `--dry-run` で内容確認してから実行:

```bash
scripts/acp/acpctl work-log-draft --page-id <PAGE_ID> --plan-path "docs/plans/..." --workflow plan_execution --append --dry-run
scripts/acp/acpctl work-log -t "調査" -g "認証" -s "LINE設定確認" -h 0.5 --dry-run
scripts/acp/acpctl build-log -a TEST -p ios -v 1.0.0 -b 1 --dry-run
```

Claude Code セッション内で以下のように指示できます:

### 作業ログ
```
作業ログに記録して: 新機能 / 認証 / LINE OAuth実装 / 4h
```

### ビルドログ
```
ビルドログに記録して: TEST / ios / 1.0.0 / build 5
```

### 日報
```
今日の日報下書きを作って。commitとNotionを踏まえてから必要なら追記して
```

---

## 注意事項

- `.sheets-config.json` にはキーファイルのパスが含まれるため、**絶対にコミットしない**
- 作業ログの工数は実工数で記録（見積もり係数は見積もりシート側で管理）
- 日報は9時/12時/20時の定期報告用。随時更新可
- ACP は `hours` / `version` / `build` を勝手に捏造するな。値が不明なら聞け。分からないままビルドログを書き込むな
- `日報` はまず `daily-report-draft` を使い、commit と Notion を踏まえた下書きを確認してから append しろ
- `開発レポート` は集計シートなので、手で行追加しない
