### 24-2. 管理企業一覧のページネーション対応
- **背景/目的**:
  - `/admin/companies` は現状 `status` と `search` だけで企業一覧を全件取得しており、`active` タブでは 1,700 件超の本登録企業を一括で読み込む構成になっている。
  - `projects` / `job-postings` 一覧は cursor ベースの `さらに読み込む` を持つ一方、`companies` だけ pagination が無く、性能・UX の一貫性が崩れている。
  - test env でも「さらに読み込む前提の操作感」と実装がズレており、全件取得によるタイムアウトや一覧取得失敗を招きやすい。
  - 本 task では `/admin/companies` を cursor / page size 付き一覧へ切り替え、初回表示を軽くしつつ、追加読込・検索・ステータス切替が安定する状態にする。
- **非ゴール**:
  - 企業詳細ページの大規模 redesign
  - 企業承認フローそのものの仕様変更
  - `/admin/projects` や `/admin/job-postings` の pagination 仕様変更
- **関連する過去plan**:
  - [2026-03-13_task24-admin-dashboard.md](./2026-03-13_task24-admin-dashboard.md)
  - [2026-03-27_task24-1_admin-initial-load-performance.md](./2026-03-27_task24-1_admin-initial-load-performance.md)
  - [2026-03-27_task64_uiux-p1-layout-overflow-touch.md](./2026-03-27_task64_uiux-p1-layout-overflow-touch.md)
- **前提条件・制約**:
  - 認証・認可の意味論は変えない。
  - タブは `provisional / active / suspended` を維持する。
  - 検索条件変更時は先頭ページへ戻る。
  - `projects` / `job-postings` と同じく、admin 一覧の page size は 20 件を基本とし、limit 上限は 50 件以下に揃える。
- **設計方針**:
  - `companies` 一覧も `projects` / `job-postings` と同様の cursor ベース pagination に寄せ、`created_at|id` の組を cursor として使う。
  - 初回表示は server 側で first page を取得し、client 側は status / search / load more のたびに `/api/admin/companies` へ cursor 付き fetch を行う。
  - `counts` バッジは今回スコープ外とし、まずは全件取得排除を優先する。必要以上の full scan は避ける。
  - UI はページ番号ではなく「さらに読み込む」ボタンを採用し、既存 admin 一覧の操作感に合わせる。
- **影響範囲**:
  - [src/lib/validations/admin.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/validations/admin.ts)
  - [src/lib/admin/companies/list.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/admin/companies/list.ts)
  - [src/app/api/admin/companies/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/admin/companies/route.ts)
  - [src/app/admin/companies/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/admin/companies/page.tsx)
  - [src/components/admin/AdminCompaniesPageClient.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/admin/AdminCompaniesPageClient.tsx)
  - admin company list 関連 unit / integration / Playwright テスト
- **実装ステップ**:
  1. `adminCompanyListQuerySchema` に `cursor` と `limit` を追加し、`projects` / `job-postings` と同じ入力契約に揃える。
  2. `getAdminCompaniesList()` を `items + nextCursor (+ optional counts)` を返す構造へ変更し、DB query に range / cursor 条件を入れて全件取得をやめる。
  3. `/api/admin/companies` を cursor ベース応答へ更新し、検索・タブ切替・追加読込の全ケースで `nextCursor` を返せるようにする。
  4. `/admin/companies` の server page で first page を取得し、client へ `initialCompanies` と `initialNextCursor` を渡す。
  5. `AdminCompaniesPageClient` に `load more` UI と pagination state を追加し、status / search 変更時は一覧と cursor をリセットする。
  6. Before / After で `active` タブ初回表示のレスポンスと payload サイズを比較し、docs または tmp artifact に残す。
- **リスクとロールバック**:
  - リスク: cursor 条件が不安定だと重複表示や取りこぼしが起きる。
    - 対策: `created_at desc, id desc` の安定ソートを固定し、同一 timestamp の tie-break を `id` で持つ。
  - リスク: 検索 + タブ切替 + 追加読込の state 管理が崩れる。
    - 対策: `projects` / `job-postings` と同じ state machine に寄せ、client test で固定する。
  - ロールバック: `companies` 画面だけ従来の全件取得へ戻せるよう、helper と route の変更を段階的に入れる。
- **テスト計画**:
  - `active` / `provisional` / `suspended` 各タブで first page 取得が成功すること
  - `nextCursor` がある時だけ `さらに読み込む` が出ること
  - 追加読込で重複せず末尾に追記されること
  - 検索入力時に cursor が reset され、先頭ページから結果が出ること
  - 大量データ環境でも `/api/admin/companies` が全件返却しないこと
- **未決事項**:
  - `active` タブの総件数表示が必要になった場合、軽量 `count(*)` を別 query で返すか、後続 task に分けるか
