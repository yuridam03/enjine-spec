### 24-1. 管理画面初期表示パフォーマンス改善
- **背景/目的**:
  - 管理画面の初期表示が遅く、特に `/admin` ダッシュボードと一覧画面で体感待ち時間が長い。
  - 現状は `admin layout` で毎回 `requireAdmin()` の後に `admin_users.display_name` を追加取得しており、管理画面配下の全ページで余計な DB round-trip が発生している。
  - `/admin` ダッシュボードは初回表示前に複数の件数クエリを待っており、TTFB が伸びやすい。
  - 一覧画面は client component で、`browser -> /api/admin/* -> Supabase` の二段 fetch により、初回表示が「空画面 + loading」になっている。
  - 本 task では、管理画面の初期表示を「まず shell がすぐ出る」「一覧は初回からデータ付きで出る」「件数集計が full scan しない」状態へ寄せる。
- **非ゴール**:
  - 管理画面 UI 全面 redesign
  - admin/public のアプリ分割をこの task 内で完了させること
  - 検索仕様や権限仕様の変更
- **関連する過去plan**:
  - [2026-03-13_task24-admin-dashboard.md](./2026-03-13_task24-admin-dashboard.md)
  - [2026-03-27_task64_uiux-p1-layout-overflow-touch.md](./2026-03-27_task64_uiux-p1-layout-overflow-touch.md)
- **前提条件・制約**:
  - 認証・認可の意味論は変えない。
  - 管理画面の表示名は多少の遅延更新を許容できるが、ログイン直後と表示名変更後に破綻してはいけない。
  - 一覧タブの件数は「完全リアルタイム」である必要はないが、管理実務上誤解を生む古さにはしない。
  - test env / production で同じ最適化方針を適用できる形にする。
- **設計方針**:
  - `admin layout` の追加 DB 参照を外し、管理者表示名は JWT payload または初回ログイン時確定情報から描画できるようにする。
  - `/admin` ダッシュボードは「shell 先出し + stats 後読み」または「集約 query 1本化」に寄せ、複数独立 count の待ち合わせを避ける。
  - 一覧画面は server component 化または server で initial data を注入する方式へ寄せ、client mount 後の二段 fetch を削減する。
  - 件数集計は `select('status')` の全行取得をやめ、`count(*)`・RPC・view・集計 helper のいずれかで DB 負荷を下げる。
  - 最適化は感覚論で終わらせず、Before / After の簡易計測を残す。
- **影響範囲**:
  - 管理者認証 payload / login route / session helper
  - [src/app/admin/layout.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/admin/layout.tsx)
  - [src/app/admin/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/admin/page.tsx)
  - 管理一覧ページと対応 API
  - admin 用 query helper / tests / perf evidence
- **実装ステップ**:
  1. まず `/admin`, `/admin/companies`, `/admin/projects`, `/admin/job-postings` の初期表示経路を計測し、遅さを `layout auth`, `dashboard stats`, `list initial fetch`, `count query` に分解する。
  2. 管理者ログイン payload と session helper を見直し、`admin layout` で `admin_users` を毎回追加参照しない形へ変更する。
  3. `/admin` ダッシュボードの stats 取得を、集約 query 1本化または shell 先出しの非同期ロードへ変更する。
  4. `companies / projects / job-postings` 一覧の初期ロードを server-side initial data 化し、client mount 後の blank loading を削る。
  5. `job_postings` などの件数集計で full row fetch をやめ、効率的な count 取得へ置き換える。
  6. 最適化後に local / test env で再計測し、Before / After の差分をレポート化する。
- **リスクとロールバック**:
  - リスク: JWT に表示名を入れると、表示名変更の即時反映がずれる。
    - 対策: ログイン時再発行、プロフィール変更時再発行、または fallback refresh 手段を持つ。
  - リスク: server-side initial data 化で一覧の状態管理が複雑になる。
    - 対策: 初回データのみ server 注入、以降の検索/ページングは client fetch のハイブリッドにする。
  - リスク: count 最適化で件数表示が一時的に stale になる。
    - 対策: stale 許容範囲を admin 用途で定義し、必要なら revalidate を短めにする。
  - ロールバック: 各画面を段階的に切り替え、問題が出た場合は page 単位で従来 fetch に戻せるようにする。
- **テスト計画**:
  - 管理者ログイン後、`/admin` 配下でヘッダー表示名が正常に出ること
  - `admin layout` が追加の `admin_users` 参照なしでも描画できること
  - `/admin` ダッシュボードが stats 取得失敗時でも shell を先に表示できること
  - `companies / projects / job-postings` 一覧が初回表示で data-backed render になること
  - `job_postings` 件数集計が full row fetch ではなく効率的な query に置き換わっていること
  - Before / After の計測結果を docs または tmp artifact に残すこと
- **未決事項**:
  - 管理者表示名を JWT payload に含めるか、軽量な server cache で持つか
  - ダッシュボード stats を SSR 集約 query にするか、shell 後読みへ寄せるか
  - 一覧ページを全面 server component 化するか、initial data 注入のハイブリッドにするか
