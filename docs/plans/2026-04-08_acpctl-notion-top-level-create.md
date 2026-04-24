### acpctl に Notion top-level task create を追加
- **背景/目的**:
  - `scripts/acp/acpctl notion-update create-subtask` は既存親タスク配下の `1-1`, `2-1` 形式の subtask しか作れず、新しい top-level task を `acpctl` だけで起票できない。
  - 一方で `scripts/acp/README.md` には `scripts/acp/acpctl notion-update create-task ...` の usage が既に書かれており、実装との乖離が発生している。
  - 取引先要望の intake や運用補填時に、top-level task 作成だけ direct Notion API へ逃げる必要がある状態は運用として気持ち悪いので、`acpctl` から完結できる入口を追加する。
- **非ゴール**:
  - `client-request-intake` のような sheet / webhook 連動まで `create-task` に持たせない。
  - `1-1-1` のような nested subtask 作成を広げない。subtask 作成ロジックは既存のまま維持する。
  - Notion task DB の schema 自体は変更しない。
- **関連する過去plan**:
  - なし。
- **前提条件・制約**:
  - task DB の source of truth は `TOOLS.md` 記載の properties で、少なくとも `タスク名`, `ステータス`, `優先度`, `Phase`, `カテゴリ`, `task内容`, `メモ`, `担当`, `Planファイル`, `親タスク`, `親プラン` が存在する。
  - top-level create は `Plan未作成` intake 用を主眼にするため、番号付き prefix を要求しない。
  - `Phase`, `カテゴリ`, `優先度`, `担当`, `メモ` は intake 時点で未確定でも運用できるよう optional にする。ただし `優先度` は未指定時 `中` を既定値にする。
  - `Planファイル` は top-level create では受け取らない。plan 作成後の遷移は既存 `update --plan-path ...` を使う。
- **設計方針**:
  - `scripts/acp/notion_update.py` に `cmd_create_task()` を追加し、Notion `POST /v1/pages` を直接叩いて top-level page を 1 件作成する。
  - `create-task` の CLI 契約は次で固定する。
    - required: `--title`, `--task-content`
    - optional: `--status` (default `Plan未作成`), `--priority` (default `中`), `--phase`, `--category`, `--memo`, `--assignee`
  - create payload は `タスク名`, `task内容`, `ステータス`, `優先度` を基本にし、optional 引数は空でなければ該当 property だけを含める。
  - `create-subtask` の既存 numbering / parent plan validation は変更しない。
  - `scripts/acp/README.md` の `create-task` 説明と usage を実装に合わせ、`phase/category` が optional であること、top-level 専用であることを明記する。
- **影響範囲**:
  - 実装:
    - `scripts/acp/notion_update.py`
    - `scripts/acp/README.md`
  - テスト:
    - `scripts/acp/test_notion_update.py`
- **実装ステップ**:
  1. `scripts/acp/notion_update.py` に `cmd_create_task(args, token, database_id)` を追加し、top-level task 用 Notion payload を組み立てる。
  2. `build_parser()` に `create-task` subparser を追加する。`title/task-content` 必須、`status=Plan未作成`, `priority=中` を既定値にし、その他は optional にする。
  3. `main()` の dispatch に `create-task` を追加する。`update/archive/create-subtask` の既存分岐は崩さない。
  4. `scripts/acp/test_notion_update.py` に `CreateTaskTests` を追加し、payload shape と default 値、optional field omission を固定する。
  5. `scripts/acp/README.md` の command 説明と usage 例を、実際に使える `create-task` 契約へ揃える。
  6. `python3 -m unittest scripts/acp/test_notion_update.py` を通し、`scripts/acp/acpctl notion-update --help` / `create-task --help` の表示も spot check する。
- **リスクとロールバック**:
  - task DB property 名が変わっていると `create-task` は 400 を返す。今回は既存 `page-summary` が同じ property 名で読めている前提に乗る。
  - optional select property に空文字を送ると Notion API が reject しうるため、未指定項目は payload から丸ごと省く。
  - rollback は `scripts/acp/notion_update.py` の `create-task` subparser / dispatch を戻し、README と tests を元に戻せばよい。既に作られたページは Notion 上で archive する。
- **テスト計画**:
  - `scripts/acp/test_notion_update.py`
    - `create-task` が required/optional field を正しい property payload に変換する
    - `status` と `priority` が既定値で埋まる
    - 未指定 `phase/category/memo/assignee` は payload に含まれない
  - CLI spot check:
    - `scripts/acp/acpctl notion-update --help`
    - `python3 scripts/acp/notion_update.py create-task --help`
- **未決事項**:
  - なし。`create-task` は intake 用 minimal top-level create としてこのまま実装着手してよい。
