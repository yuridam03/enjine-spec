### 43-5. legacy kind inventory 確定
- **背景/目的**:
  - `43-4` では `companies`, `collaborators`, `users` の一部を current schema へ変換投入したが、legacy export 全体の kind/collection 網羅表はまだ未確定である。
  - 本番移行では「何を current schema に正規化し、何を archive に残すか」を先に固定しないと、後続 task の粒度がぶれる。
  - 旧 export の全 kind を inventory 化し、件数・主要フィールド・移行方針を一覧化する。
- **非ゴール**:
  - 本 task 内で実データを本番へ投入すること
  - 全 kind を current schema に変換実装すること
  - 添付ファイルの実コピーを行うこと
- **関連する過去plan**:
  - [2026-03-17_task43-deploy-test-environment.md](./2026-03-17_task43-deploy-test-environment.md)
  - [2026-03-25_task43-4_legacy-export-seed-import.md](./2026-03-25_task43-4_legacy-export-seed-import.md)
- **前提条件・制約**:
  - source export は `/Users/uenoyama/Downloads/2026-03-12T08:26:40_91196` にあり、raw shard を repo に commit しない。
  - kind 名の同定は emulator 依存に固定せず、binary shard 直読の補助 script でも再現できる形にする。
  - inventory は後続 task の source of truth になるため、件数・代表フィールド・推奨移行先を docs に残す。
- **設計方針**:
  - shard 単位の root kind 分布と概算件数を整理する。
  - 各 kind を `core migration`, `archive only`, `ignore` に分類する。
  - 代表レコードの field shape を抜き、current schema への候補テーブルを併記する。
- **影響範囲**:
  - `scripts/legacy/` の inventory 用 one-off script
  - `docs/reference/` または `docs/plans/` の inventory 表
  - 後続 task 43-6〜43-9 の前提
- **実装ステップ**:
  1. export shard 全体の root kind 一覧と shard 分布を抽出する。
  2. kind ごとの概算件数と代表レコードを収集する。
  3. `core migration / archive only / ignore` の分類表を作る。
  4. `companies`, `users`, `collaborators`, `jobs`, `broadcasts`, `broadcastTargets`, `notifications`, `chat` 系の扱いを明文化する。
  5. 後続 task が参照しやすい inventory docs を確定する。
- **リスクとロールバック**:
  - リスク: kind の同定が raw field の誤読でずれる。
    - 対策: representative shard と representative record を一緒に記録する。
  - リスク: 一覧だけ作って分類根拠が曖昧になる。
    - 対策: 各 kind に「なぜ core/archive/ignore なのか」を1行で残す。
  - ロールバック: docs/scripting だけの変更なので revert しやすい。
- **テスト計画**:
  - kind 一覧が再実行で再現できること
  - `43-4` で使った `companies/users/collaborators` が inventory に含まれること
  - 後続 task が inventory だけで対象 kind を選べること
- **未決事項**:
  - `jobs` を `job_postings` とみなすか、別 archive とみなすか
  - chat/notification 系をどこまで archive 対象に含めるか

