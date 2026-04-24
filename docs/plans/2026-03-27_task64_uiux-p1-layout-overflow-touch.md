### 64. UIUX修正: レイアウト崩れ・オーバーフロー・タッチターゲット
- **背景/目的**:
  - 2026-03-27 の admin mobile audit で、管理画面はまだモバイル実運用に耐えないことを確認した。
  - 特に `app/admin/layout.tsx` と `components/admin/AdminSidebar.tsx` は desktop 前提の固定レイアウトのままで、スマホ時にサイドバーが常時表示されメイン領域を圧迫している。
  - 一覧系は `overflow-hidden + table` のみで、横スクロール許容・カード化・折返し戦略が不足している。
  - 本 task は「軽微な見た目調整」ではなく、admin 画面を mobile viewport で操作可能に戻す P1 修正として扱う。
- **非ゴール**:
  - 検索導線や情報設計の大幅刷新
  - P0 の data guard 問題
- **関連する過去plan**:
  - [2026-03-27_task67_firestore-supabase-bulk-importer-cutover-rehearsal.md](./2026-03-27_task67_firestore-supabase-bulk-importer-cutover-rehearsal.md)
  - [2026-03-27_task63_uiux-p0-data-render-guards.md](./2026-03-27_task63_uiux-p0-data-render-guards.md)
- **前提条件・制約**:
  - `63` で text/image fallback が入った後の residual layout 問題を対象にする。
  - 見た目の調整だけでなく、最低タッチターゲットなど interaction も含める。
  - `63` で追加した fallback 文言・fallback 画像状態でも再度 overflow を起こさないことを確認対象に含める。
  - admin/public header の責務を再び混線させない。
- **設計方針**:
  - 問題の起点は admin layout 配下で統一的に直し、各ページで場当たりに `ml` や `hidden` を増やさない。
  - mobile nav は drawer / overlay / dismiss を含めて viewport 幅基準で再設計し、desktop 固定 sidebar とは breakpoint で明確に分離する。
  - 一覧系は「table をそのまま押し込む」実装をやめ、`overflow-x-auto` の採用可否を列数ごとに判断する。列が多いページは mobile card / stacked row も許容する。
  - detail は header/action/info row を縦積み可能にし、長文や badge が来ても幅を食い切らないよう `min-w-0` / wrap / break-word を入れる。
  - touch target は 44px 以上を目安に揃え、特に行内 action と pagination を優先する。
  - 静的な class inspection だけでは取りこぼすため、Playwright の mobile project で admin / public の代表導線を実際に開き、drawer・overflow・touch target を挙動込みで検証する。
- **影響範囲**:
  - [app/admin/layout.tsx](../../src/app/admin/layout.tsx)
  - [components/admin/AdminSidebar.tsx](../../src/components/admin/AdminSidebar.tsx)
  - [components/admin/AdminHeader.tsx](../../src/components/admin/AdminHeader.tsx)
  - 一覧: `companies`, `projects`, `job-postings`, `badge-applications`, `antisocial-checks`, `attribution`
  - 詳細: `companies/[id]`, `projects/[id]`, `job-postings/[id]`
  - button / tab / pagination / icon action まわり
- **実装ステップ**:
  1. admin layout を breakpoint 対応に変更し、mobile drawer と desktop sidebar の責務を分離する。
  2. `AdminHeader` に mobile 時の menu trigger / title shrink 戦略を入れる。
  3. 各一覧ページの tab/filter row を wrap もしくは横スクロール可能にし、テーブルは page ごとに `overflow-x-auto` か mobile list 表現へ寄せる。
  4. 詳細ページの header/action/info row を縦積み・折返し対応にする。
  5. toast / modal / pagination / row action の touch target と viewport 内配置を見直す。
  6. admin mobile viewport の regression test を追加し、主要画面の overflow / hidden content を検証する。
  7. Playwright の mobile project で admin / public の代表導線を開く audit spec を追加し、実 viewport での drawer・table・message/detail の崩れを確認する。
  8. PC/mobile screenshot と実機相当 viewport で最終確認する。
- **リスクとロールバック**:
  - リスク: layout 共通部を直した影響で admin 全画面の spacing が崩れる。
    - 対策: layout/navigation を先に固め、一覧/detail はその後に画面ごとに spot check する。
  - リスク: `overflow-x-auto` のみで逃がして usability が改善しない。
    - 対策: 列数の多いページは mobile 専用の row/card 化を許容する。
- **テスト計画**:
  - `390x844` 前後の viewport で `/admin`, `/admin/companies`, `/admin/projects`, `/admin/job-postings` の主要導線が操作可能であること
  - mobile drawer が viewport 内で開閉でき、メインコンテンツを恒常的に覆わないこと
  - tab/filter row が見切れず、一覧コンテンツへ到達できること
  - 一覧/detail で document 水平スクロールが常態化しないこと
  - touch target が十分なサイズであること
  - `63` の fallback 発火状態でも card/detail layout が崩れないこと
  - admin mobile regression test を追加し、固定 sidebar 再混入を検知できること
  - Playwright `Mobile Chrome` で admin `/admin`, `/admin/companies`, `/admin/projects`, `/admin/job-postings` と、user-facing `/company`, `/company/badges`, `/company/referrals`, `/messages`, `/messages/[chatRoomId]` の代表導線を実開画して spot check すること
  - Playwright 実行結果を task64 の補助証跡として残し、未解消の general/user-side responsive 問題は別 task に切り出せるようにすること
- **未決事項**:
  - table を page ごとに横スクロール許容にするか、mobile card 化まで踏み込むか
  - screenshot 回帰を Playwright のみで持つか、component test と分担するか
