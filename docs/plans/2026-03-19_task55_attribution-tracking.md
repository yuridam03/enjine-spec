### 55. 流入経路追跡（Attribution Tracking）
> [!IMPORTANT]
> 2026-03-28 時点で、55-2 起点の「App 全体で毎遷移ごとに `/api/attributions` へ POST する」収集方式は負荷と要件乖離のため見直し対象になった。以後の collection 方針は [2026-03-28_task55-10_attribution-cv-only-persistence.md](./2026-03-28_task55-10_attribution-cv-only-persistence.md) を参照し、dashboard / admin analytics は `CV に紐づいた流入` を正準母集団として扱う。
- **背景/目的**:
  55-1 の attribution schema と 55-2 のクライアント収集結果を、運営管理画面から internal user 単位で追跡・集計できる状態にする。媒体別・キャンペーン別・検索ワード別の集計に加え、各ユーザーについて「流入 -> 登録 -> マッチング成立」までのファネルを管理画面で可視化し、CSV/JSON エクスポートで外部分析にも渡せるようにする。
- **非ゴール**:
  55-1/55-2 の schema や tracker 契約の変更、完全なイベント履歴基盤の追加、外部 BI SaaS 連携、一般ユーザー向け分析画面、LINE ID を主キーにした分析、広告媒体別の専用スキーマ追加は含めない。
- **関連する過去plan**:
  `docs/plans/2026-03-18_task55-1_attribution-schema.md`（`attributions` / `attribution_user_links` / `session_key` / `touchpoint_type` の前提）
  `docs/plans/2026-03-18_task55-2_client-attribution-tracking.md`（`attribution_id` Cookie を `session_key` として保存する契約、`/api/attributions`）
  `docs/plans/2026-03-19_task55-3_attribution-save-api.md`（`attributions` 保存 API と管理参照 API の前提）
  `docs/plans/2026-03-19_task55-4_attribution-user-linking.md`（signup 完了時に `attribution_user_links` へ `link_type='signup'` を保存する前提）
  `docs/plans/2026-03-28_task55-10_attribution-cv-only-persistence.md`（匿名時は client-side 保持、CV 時のみ DB 永続化する後続方針）
  `docs/plans/2026-03-13_task24-admin-dashboard.md`（`/admin/*` レイアウト、サイドバー導線、管理 API 名前空間）
  `docs/plans/2026-03-16_task45-8_admin-ui.md`（管理画面のブランドトークン、余白・カード・テーブル・見出しパターン）
  `docs/plans/2026-03-16_task45-8-1_admin-layout-dashboard.md`（共有コンポーネント + ダッシュボードの UI 骨格）
  `docs/plans/2026-03-16_task45-8-2_admin-list-detail-pages.md`（一覧/詳細ページのカード・テーブル・戻るリンクの統一）
  `docs/plans/2026-03-13_task20-application-management-matching.md`（`applications.status='approved'` をマッチング成立として扱う既存判断）
- **前提条件・制約**:
  分析の主キーは task 要件どおり internal user 単位とし、実装上は `users.id` を `internal_user_id` として扱う。`users.line_user_id` は join/表示/エクスポートのキーに使わない。
  attribution の登録前後突合は 55-1 で定義した `attribution_user_links` を前提とするため、55-4 の signup link 保存処理が先行していることを実装前提に置く。未実装なら本タスクは blocker を明示して着手停止とする。
  集計元データは 55-10 の方針に従い、当面は `CV に紐づいた保存済み attribution` を正準とする。匿名ページ遷移の全量 latest touch を前提にしない。
  `attributions` は `first_touch` / `latest_touch` の 2 snapshot であり、完全履歴ではない。そのため集計とユーザー詳細は「first touch 基準の流入」「latest touch 参考表示」を基本に据える。
  マッチング成立は Task 20 の既存定義に合わせて `applications.status='approved'` を利用する。`approved_at` 列は現状ないため、時刻が必要な箇所では `applications.updated_at` を暫定ソースとし、精度限界を Plan に残す。
  管理画面は既存 `/admin` レイアウトと 45-8 系ブランドルールを維持し、`bg-stone-50`、`bg-white` カード、`font-serif` 見出し、`border-brand-primary/20`、`text-brand-primary` の文法を踏襲する。
  個票表示と export は管理者専用の `createAdminClient()` / service_role 経由に閉じる。RLS を緩めず、匿名/一般認証ユーザーへ分析データを開かない。
- **設計方針**:
  採用案:
  集計は管理 API から直接テーブルを組み合わせるのではなく、`src/lib/admin/attribution/` 配下へ query/service 層を追加し、ユーザー詳細・集計・export で同一のフィルタ契約を使い回す。`55-1` が service_role 前提で閉じているため、admin API 側で読み取り専用 contract を統一した方が責務分離しやすいからだ。
  ダッシュボードは一覧集計と個票詳細の 2 レベル構成にする。トップには KPI カード、媒体/キャンペーン/検索語テーブル、ファネル要約を置き、そこから `internal_user_id` 指定の詳細 drawer もしくは詳細パネルへ遷移させる。Task 24 の `/admin` 系導線と 45-8 の一覧/詳細パターンに自然に乗るためだ。
  集計軸は `first_touch` を正準とし、`latest_touch` はユーザー詳細の補助情報に限定する。first/latest を混在させると媒体別集計と個票表示で数字がぶれるためだ。
  export は画面フィルタと同一クエリ結果を CSV/JSON に直列化する専用 route とし、UI からは「現在の絞り込みをそのまま出力」できる設計にする。別ロジックにすると画面表示と export の結果が乖離する。
  見送った案:
  dashboard page から直接 Supabase を叩いて集計する案は、同一ロジックを export/API テストで再利用できず、service_role クエリが page に漏れるため不採用。
  attribution を LINE ID 主軸で集計する案は task 要件に反し、LINE 未連携/変更時に分析主キーが崩れるため不採用。
  `attributions` の raw rows をそのまま一覧化する案は、運営が知りたい「誰がどの流入で登録・成立したか」に対して粒度が粗く、`users` / `applications` / `attribution_user_links` の統合ビューが別途必要になるため不採用。
- **影響範囲**:
  `src/lib/admin/attribution/`:
  管理画面用の filter schema、集計 query、funnel 変換、export serializer を追加する想定。
  `src/app/api/admin/attribution/*`:
  概要集計、ユーザー詳細、CSV/JSON export 用 route を追加する想定。
  `src/app/admin` / `src/components/admin`:
  新しい attribution dashboard page、集計カード/テーブル/ユーザー詳細 UI、サイドバー導線追加。
  `src/__tests__/unit/admin` / `src/__tests__/integration/admin`:
  集計 helper、export serializer、admin API、UI brand consistency のテストを追加。
  必要なら `src/types/domain.ts` または admin 専用型ファイル:
  `internal_user_id` ベースの admin DTO を追加。
- **実装ステップ**:
  実装ステップ数と想定変更ファイル数が 7 を超えるため、親 Plan は直接実装せずサブPlanに分割する。

  | # | サブPlan | 目的 | 主な変更対象 |
  |---|---|---|---|
  | 1 | `docs/plans/2026-03-19_task55-7_attribution-aggregation-foundation.md` | internal user 単位の集計・ファネル基盤を整える | `src/lib/admin/attribution/*`, admin query tests |
  | 2 | `docs/plans/2026-03-19_task55-8_attribution-admin-api-export.md` | 管理 API と CSV/JSON export を整える | `src/app/api/admin/attribution/*`, integration tests |
  | 3 | `docs/plans/2026-03-19_task55-9_attribution-admin-dashboard-ui.md` | 既存 admin brand に合わせた dashboard UI を整える | `src/app/admin/*`, `src/components/admin/*`, UI tests |
- **リスクとロールバック**:
  55-3/55-4 が未整備だと dashboard 数字が空振りする。実装開始前に blocker として確認し、未整備なら本 Plan の実装を止める。
  `applications.updated_at` を成立時刻の代理に使うため、将来応募レコードが再更新されるとファネル時系列が歪む。必要なら別タスクで `approved_at` 専用列を追加する。
  管理 API と export でフィルタ契約が分裂すると運営の信頼を落とす。共通 service/serializer を 1 箇所に寄せる。
  ロールバック時はサイドバー導線削除 -> admin page/component 削除 -> API route 削除 -> `src/lib/admin/attribution` 削除の順で戻す。分析の基盤テーブル自体は 55-1 に属するため触らない。
- **テスト計画**:
  internal user 単位の集計 helper に対し、`first_touch` 基準の媒体/キャンペーン/検索語集計、signup link 不在時の除外、approved application を含む funnel 集計を unit test で固定する。
  admin API test で認証必須、フィルタ反映、CSV/JSON export のヘッダー/本文整合を確認する。
  dashboard UI test で 45-8 系ブランドクラス、サイドバー導線、一覧表示、空状態、ユーザー詳細表示を確認する。
  可能なら integration test で「流入 -> signup link -> approved application」までの fixture から overview 数値が再現されることを確認する。
- **未決事項**:
  55-3 と 55-4 の完了順と実装差分がどこまで確定しているかは未確認。未完なら blocker 扱い。
  matching の時刻精度を `applications.updated_at` で許容するか、別タスクで `approved_at` を追加するかは未決。
  ユーザー詳細を drawer にするか dedicated detail page にするかは UI 実装時に確定するが、既存 admin パターンとの整合上は一覧 + 右パネル優先候補とする。
  匿名閲覧段階の latest touch 分析を復活させるかは未決。必要なら CV 時保存とは別に、軽量な event store または batch ingest を別 task で設計する。
