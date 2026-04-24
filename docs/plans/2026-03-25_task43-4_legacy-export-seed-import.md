### 43-4. legacy export からテスト環境初期データを投入
- **背景/目的**:
  - `enjine-test` はデプロイ自体は完了したが、現状のデータは OAuth 検証で作成した最小限のレコードしかなく、実画面の確認に必要な企業・ユーザー・案件データが不足している。
  - クライアントから共有された legacy export は `/Users/uenoyama/Downloads/2026-03-12T08:26:40_91196` にあり、`engin-prod` 系の旧 Firebase/Firestore データを含んでいる。
  - 現行 `enjine_app` は Supabase スキーマへ移行済みのため、旧 export をそのまま restore するのではなく、テスト環境向けの one-off ETL として安全に変換投入する。
- **非ゴール**:
  - legacy export の全 collection を現行 Supabase に完全再現すること
  - broadcast / 通知配信履歴 / Firestore 固有の運用データまで移行すること
  - 本番環境へデータ投入すること
  - 旧 engine アプリを再デプロイすること
- **関連する過去plan**:
  - [2026-03-17_task43-deploy-test-environment.md](./2026-03-17_task43-deploy-test-environment.md)
  - [2026-03-25_task43-1_sms-delivery-switch-to-aws-sns.md](./2026-03-25_task43-1_sms-delivery-switch-to-aws-sns.md)
  - [2026-03-25_task43-2_test-env-sms-bypass.md](./2026-03-25_task43-2_test-env-sms-bypass.md)
  - [2026-03-25_task43-3_dashboard-route-alias.md](./2026-03-25_task43-3_dashboard-route-alias.md)
- **前提条件・制約**:
  - source export は Datastore/Firestore export 形式で、`all_namespaces/all_kinds/output-*` と `*.overall_export_metadata` を含む。生の binary shard を直接パースするより、Firestore emulator の `--import-data` を使う方が安全。
  - 現行 Supabase の主要対象は `companies`, `users`, `projects` を優先し、`job_postings`, `chat_rooms`, `notifications` など依存関係が強いものは二段階目に分ける。
  - テスト環境には既に検証用ユーザー・管理者アカウントが存在するため、投入時は ID 衝突や重複メールアドレスの扱いを明確にする必要がある。
  - source export はクライアント提供データであり、repo へ raw データを commit しない。変換スクリプトと mapping ルールだけを repo 管理する。
- **設計方針**:
  - source export はローカル Firestore emulator に import し、旧データを read-only で観察できる状態を作る。
  - emulator から `companies`, `users`, `projects` を中間 JSON へ抽出し、現行 Supabase スキーマへの mapping を one-off スクリプトで実装する。
  - 初回投入は「削除して再投入」ではなく、テスト環境の既存データをバックアップした上で、対象テーブルを限定クリアして idempotent に流せる構造にする。
  - テスト環境での確認価値を優先し、画面に必要な主要フィールドを優先投入する。legacy にしか無い属性や現行 UI で未使用の属性は JSON note / metadata へ退避する。
- **影響範囲**:
  - `scripts/` 配下の one-off import / transform ツール（新規）
  - `docs/reference/` または `docs/plans/` の mapping メモ（必要なら新規）
  - テスト環境 Supabase データ
  - 必要に応じて `.env.local` / `.env.production` の import 用補助変数
- **実装ステップ**:
  1. Firestore emulator で source export を import し、旧 collection/kind 一覧と件数を可視化する。
  2. 現行 Supabase の `companies`, `users`, `projects` スキーマと、legacy 側の対応フィールドを mapping 表として整理する。
  3. emulator から対象データを抽出する script を作り、中間 JSON を生成する。
  4. 中間 JSON を現行 Supabase insert payload に変換する script を作る。
  5. テスト環境の既存対象データをバックアップし、限定テーブルへ投入する dry-run / apply 手順を整える。
  6. `companies`, `users`, `projects` の件数と主要画面表示を確認し、必要なら二段階目の対象（例: job_postings）を切り出す。
- **リスクとロールバック**:
  - リスク: Firestore export の mode が emulator import と合わず、抽出不能になる。
    - 対策: emulator import を最初に検証し、失敗した場合のみ binary 直読や別ツール経路に切り替える。
  - リスク: 現行 Supabase の必須列と legacy データが一致せず、投入時に欠損が発生する。
    - 対策: 初回は `companies`, `users`, `projects` に限定し、欠損は default 値か metadata 退避で吸収する。
  - リスク: テスト環境の既存検証ユーザーや管理者と衝突する。
    - 対策: 管理者系テーブルは対象外にし、一般ユーザー系は投入前バックアップと限定 delete を行う。
  - ロールバック: テスト環境の投入対象テーブルをバックアップから戻すか、直前の seed 相当状態に戻す。
- **テスト計画**:
  - emulator import が成功し、対象 collection の件数が取得できること
  - transform script の unit / dry-run で必須列欠損が無いこと
  - テスト環境投入後に `companies`, `users`, `projects` 件数が期待通り増えること
  - `companies` / `projects` の公開画面とログイン後導線で実データが見えること
- **未決事項**:
  - 旧 export に含まれる案件データを現行 `projects` だけで十分表現できるか
  - `job_postings` まで同時投入するか、別 subtask に分けるか
  - テスト環境の既存ユーザーを温存するか、初期データで置き換えるか

### 実行結果
- shard 実測で import 対象を確定:
  - `output-273` -> `collaborators`
  - `output-274..277` -> `companies`
  - `output-995..1009` -> `users`
- 追加スクリプト:
  - `scripts/legacy/export_target_entities.py`
  - `scripts/legacy/import_legacy_export.mjs`
- transform 方針:
  - legacy `companies` -> current `companies`
  - legacy `companies` の代表者情報 -> current `users` の placeholder admin
  - legacy `collaborators` -> current `projects`
- dry-run summary:
  - source `companies=3699`, `users=798`, `collaborators=1042`
  - transformed `companies=1714`, `users=1714`, `projects=173`
- `enjine-test` へ apply 済み:
  - `companies=1715`
  - `users=1715`
  - `projects=173`
