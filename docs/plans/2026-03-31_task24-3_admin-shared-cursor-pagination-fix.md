### 24-3. 管理一覧 cursor pagination 2ページ目不具合修正
- **背景/目的**:
  - `43-11` の test 環境総合受け入れ確認で、admin 一覧 API の first page は取得できる一方、返却された `nextCursor` をそのまま 2 ページ目に渡すと `400 cursor must be a valid pagination cursor` になることを確認した。
  - 対象は `/api/admin/companies` だけでなく `/api/admin/projects` `/api/admin/job-postings` でも再現しており、個別画面ではなく shared cursor validation の不整合である。
  - 現状の `nextCursor` は `2026-01-05T05:57:51.257+00:00|...` のような offset 付き timestamp を返すが、validator は `...Z|...` 形式しか受けない。
  - 本 task では admin 一覧の cursor 契約を是正し、`さらに読み込む` が live で 2 ページ目以降も通る状態にする。
- **非ゴール**:
  - admin 一覧 UI の redesign
  - page size や status taxonomy の変更
  - public 側や member 側の pagination 仕様変更
- **関連する過去plan**:
  - [2026-03-13_task24-admin-dashboard.md](./2026-03-13_task24-admin-dashboard.md)
  - [2026-03-27_task24-1_admin-initial-load-performance.md](./2026-03-27_task24-1_admin-initial-load-performance.md)
  - [2026-03-29_task24-2_admin-companies-pagination.md](./2026-03-29_task24-2_admin-companies-pagination.md)
  - [2026-03-30_task43-11_test-environment-final-acceptance.md](./2026-03-30_task43-11_test-environment-final-acceptance.md)
- **前提条件・制約**:
  - `created_at desc, id desc` の安定ソートは維持する。
  - 既存の `nextCursor` 契約を完全破壊しない。必要なら validator 側で両形式を許容する。
  - 対象は admin の shared cursor 実装に限定し、個別画面の state 管理修正は最小限に留める。
- **設計方針**:
  - shared `cursorSchema` を、UTC `Z` だけでなく ISO8601 の timezone offset (`+00:00`) も受ける形に緩和する。
  - 可能なら emit 側も 1 形式に正規化し、validation / emit の仕様を一致させる。
  - `companies` `projects` `job-postings` の 3 API を共通観点で回帰テストし、2 ページ目成功を保証する。
  - 受け入れ確認では API の first/second page に加えて、実 UI の `さらに読み込む` 操作も最低 1 回は通す。
- **影響範囲**:
  - [src/lib/validations/admin.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/validations/admin.ts)
  - [src/lib/admin/companies/list.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/admin/companies/list.ts)
  - [src/lib/admin/projects/list.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/admin/projects/list.ts)
  - [src/lib/admin/job-postings/list.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/admin/job-postings/list.ts)
  - [src/app/api/admin/companies/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/admin/companies/route.ts)
  - [src/app/api/admin/projects/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/admin/projects/route.ts)
  - [src/app/api/admin/job-postings/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/admin/job-postings/route.ts)
  - admin pagination 関連 unit / integration / live verify
- **実装ステップ**:
  1. `43-11` で取得した実 cursor を fixture 化し、`companies / projects / job-postings` の second-page failure を再現テストで固定する。
  2. `admin.ts` の cursor validator を `Z` 固定 regex から見直し、offset 付き timestamp を許容する。
  3. emit 側 (`list.ts`) も必要に応じて `created_at` の cursor 形式を統一し、validation と齟齬が出ないようにする。
  4. 3 API の 2 ページ目取得が成功することを unit / integration で確認する。
  5. test 環境 live で `companies / projects / job-postings` の first page -> second page を curl と UI の両方で再確認する。
- **リスクとロールバック**:
  - リスク: regex を緩めすぎると不正 cursor を通してしまう。
    - 対策: `timestamp|id` の構造は維持し、timestamp 部分だけ ISO8601 offset 許容に広げる。
  - リスク: emit 形式変更で既存の client state が想定外 cursor を握る。
    - 対策: validator と emit の両方にテストを入れ、first page -> second page の往復を固定する。
  - ロールバック: emit 側を変えず validator だけを両対応にする最小修正へ戻せるようにする。
- **テスト計画**:
  - `companies` の `nextCursor` 付き first page 後、same cursor で second page が `200` になること
  - `projects` の `nextCursor` 付き first page 後、same cursor で second page が `200` になること
  - `job-postings` の `nextCursor` 付き first page 後、same cursor で second page が `200` になること
  - invalid cursor は引き続き `400` になること
  - test 環境 live で `さらに読み込む` が実際に 2 ページ目を追加表示できること
- **受け入れ条件**:
  - admin 3 一覧の API で second-page fetch が成功する
  - UI の `さらに読み込む` が live で 1 回以上成功する
  - `43-11` の blocker を解消したと説明できる evidence が残る
