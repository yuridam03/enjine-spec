### 55-1. DBスキーマ・型定義（流入経路追跡）
- **背景/目的**:
  公開Webサイトや紹介導線からアプリ登録までの流入経路を後続タスクで追跡できるようにするため、attribution の永続化基盤を先に定義する。UTM パラメータ、リファラー、ランディングページ、検索語、ユーザーエージェントなどの「初回取得時点スナップショット」を保存し、後からユーザーへ紐付けできるスキーマと型定義を整備する。
- **非ゴール**:
  UTM 取得ミドルウェアや Cookie 保存処理の実装、登録フォーム/UI 変更、分析ダッシュボード実装、既存データのバックフィル、外部分析基盤連携は含めない。
- **関連する過去plan**:
  `docs/plans/2026-03-17_task53-1_db-schema-types.md`（DB スキーマ + 型定義の進め方、RLS/型再生成の粒度）
  `docs/plans/2026-03-17_task54-1_invoice-db-schema.md`（prefix ID / service_role 主導 / domain 型の追加方針）
  `docs/plans/2026-03-16_task47-1_db-schema-types.md`（ID_PREFIXES 追加と storage 以外の基盤整備パターン）
  `docs/plans/2026-03-14_referral-feature-1_backend-api.md`（既存 referral 機能との責務分離。紹介コードは別概念）
- **前提条件・制約**:
  Notion タスク `55-1. DBスキーマ・型定義（流入経路追跡）` の task内容を実装対象とし、`attributions` / `attribution_user_links` / RLS / インデックス / TypeScript 型定義の範囲に閉じる。
  既存 DB は prefix 付き `TEXT` ID が標準であり、UUID 採用は不可。新規テーブルも `generate_prefixed_id()` を使用する。
  `users.id` は `TEXT` FK、`update_updated_at_column()` と `requesting_user_company_id()` は既存 migration で利用可能。
  API/サーバー処理の DB アクセスは `createAdminClient()`（service_role）中心で、RLS は最終防衛線として置く既存パターンに合わせる。
  既存 `referrals` は企業紹介実績用であり、流入経路追跡のソース・セッション情報とは分離する。
  ユーザー未登録時点でも記録できる必要があるため、attribution 本体は `users` 非依存で先行作成し、紐付けはリンクテーブルで遅延解決する。
  個人情報の過収集を避けるため、生 IP の恒久保存は見送り、必要なら匿名化済み IP / ハッシュ化 IP を optional として扱う。
- **設計方針**: 採用案と理由、見送った案と理由
  採用案:
  `attributions` と `attribution_user_links` の 2 テーブル構成を採用する。`attributions` は流入イベントのスナップショット、`attribution_user_links` は internal user との関連付け履歴を保持する。これにより未ログイン流入の先行保存と、登録後の遅延紐付けを両立できる。
  `attributions.id` は `attr_` prefix、`attribution_user_links.id` は `atul_` prefix の `TEXT` 主キーを採用する。既存 ID 方針と `src/lib/id.ts` の実装に整合するためだ。
  `attributions` には `source_type`, `touchpoint_type`, `referral_code`, `utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`, `referrer_url`, `referrer_domain`, `landing_page`, `landing_path`, `search_keyword`, `user_agent`, `device_type`, `browser_name`, `os_name`, `click_id`, `session_key`, `attributed_at`, `created_at`, `updated_at` を置く。URL 全体と正規化済み派生値を併置しつつ、SEO/紹介/広告/直接流入を schema 上で識別できるようにする。
  `source_type` は `'referral' | 'seo' | 'paid' | 'direct' | 'unknown'`、`touchpoint_type` は `'first_touch' | 'latest_touch'` を採用する。後続タスクで first-touch / latest-touch の両方を保持でき、domain 型との 1 対 1 対応も崩れない。
  `referral_code` は nullable snapshot として保存する。既存 `referrals` の実績集計と責務は分けたまま、紹介リンク経由だった事実だけを attribution 側で失わないためだ。
  `click_id` は単一カラムを採用する。広告媒体別カラムを乱立させず、`gclid` / `fbclid` / `ttclid` 等を将来格納できる汎用入口として扱う。
  文字列列は最大長を固定する。`source_type` 20、`touchpoint_type` 20、`referral_code` 64、`utm_*` 255、`referrer_domain` 255、`search_keyword` 255、`device_type` 32、`browser_name` 64、`os_name` 64、`click_id` 255、`session_key` 128 を上限とし、`landing_page` / `referrer_url` は 2048、`landing_path` は 1024、`user_agent` は 1024 を上限とする。DB では `VARCHAR(n)` または `CHECK (char_length(...) <= n)` のどちらかに統一する。
  `session_key` は Cookie/一時トークン保存用のアプリ側識別子として nullable で保持する。ユーザー登録前の複数ページ遷移や再訪時マージの足場になるためだ。
  `attribution_user_links` は `attribution_id`, `user_id`, `link_type`, `linked_at`, `created_at` を持ち、`UNIQUE(attribution_id, user_id)` に加えて `UNIQUE(user_id, link_type) WHERE link_type = 'signup'` を張る。`signup` は 1 user あたり 1 件固定、`login` は履歴として複数件許容とし、後続実装者が多重度判断で詰まらないようにする。
  `attribution_user_links.user_id` の FK は `ON DELETE CASCADE` を採用する。ユーザー削除後に孤児リンクを残さないためだ。
  RLS は両テーブルとも有効化するが、このタスクではポリシーを追加せず service_role 専用で閉じる。管理系 SELECT 開放は後続タスクで集計ビューまたは専用 RPC として設計する。
  domain 型は DB の生表現に寄せた `Attribution`, `AttributionUserLink`, `AttributionLinkType`, `AttributionSourceType`, `AttributionTouchpointType` を追加する。後続タスクで API DTO を切る余地を残す。
  見送った案:
  `users` テーブルへ UTM 系カラムを直接追加する案は、初回流入と後続流入の履歴が失われ、未登録時点の保存もできないため不採用。
  JSONB 1 カラムに全 attribution 情報を押し込む案は、UTM や referrer での絞り込み・インデックス設計が弱くなるため不採用。可変性が高い補助情報だけ将来 `metadata JSONB` を追加余地として残す。
  生 IP アドレスを必須保存する案は、個人情報リスクに対してこのタスクの価値が釣り合わないため不採用。必要になれば別タスクで匿名化方針とセットで再判断する。
- **影響範囲**:
  `supabase/migrations/`:
  `attributions` 作成 migration、`attribution_user_links` 作成 migration、インデックス/RLS migration の計 3 ファイル想定。
  `src/lib/id.ts`:
  `attr`, `atul` prefix の追加。
  `src/types/domain.ts`:
  attribution 系 literal type / interface の追加。
  `src/types/database.ts`:
  Supabase 型の再生成。
  後続実装の依存先として、`src/app/(auth)/auth/register/page.tsx`、`src/app/api/companies/route.ts`、公開サイト導線、認証コールバックでこのスキーマを参照する想定。
- **実装ステップ**:
  1. `supabase/migrations/<timestamp>_create_attributions.sql` を作成し、`attributions` テーブル本体を定義する。`attr_` prefix ID、`source_type`、`touchpoint_type`、`referral_code`、UTM/リファラー/ランディング情報、`click_id`、`session_key`、`attributed_at`、各列の最大長制約、CHECK 制約、`updated_at` trigger を含める。コミットポイント: attribution 本体 schema 固定。
  2. `supabase/migrations/<timestamp>_create_attribution_user_links.sql` を作成し、`attribution_user_links` を定義する。`atul_` prefix ID、`attributions(id)` FK (`ON DELETE CASCADE`)、`users(id)` FK (`ON DELETE CASCADE`)、`link_type` CHECK、`UNIQUE(attribution_id, user_id)`、`UNIQUE(user_id, link_type) WHERE link_type = 'signup'`、必要インデックスを含める。コミットポイント: user 紐付け schema 固定。
  3. `supabase/migrations/<timestamp>_attribution_indexes_rls.sql` を作成し、`source_type`、`utm_source/medium/campaign`、`referrer_domain`、`referral_code`、`session_key`、`user_id`、`linked_at` 向けインデックスと RLS を追加する。両テーブルはこのタスクでは policy 追加なしの service_role 専用として閉じる。コミットポイント: 検索性とアクセス制御固定。
  4. `src/lib/id.ts` に `attribution`, `attributionUserLink` prefix を追加し、`src/types/domain.ts` に `Attribution`, `AttributionUserLink`, `AttributionLinkType`, `AttributionSourceType`, `AttributionTouchpointType` を追加する。命名は DB カラムと 1 対 1 で対応させる。コミットポイント: アプリ側識別子と domain 型固定。
  5. migration の列名・制約名・ enum literal を確定した後に `supabase gen types typescript` で `src/types/database.ts` を再生成し、`tsc --noEmit` で型整合を確認する。型生成後に schema 名称は戻さない。コミットポイント: 型生成完了。
  6. migration 適用確認と制約検証を行う。`supabase db reset` で適用し、`signup` 多重リンク拒否、`login` 複数履歴許容、CHECK 制約、列長制約、RLS/service_role 前提、主要検索キーの explain を確認する。コミットポイント: schema 検証完了。
- **リスクとロールバック**:
  attribution カラムを先に細かく決めすぎると、後続の Cookie/API 実装で不足や過剰が出る。ロールバック時は `drop_attribution_schema` migration を追加し、trigger 削除 → index 削除 → `attribution_user_links` 削除 → `attributions` 削除の順で戻す。
  ロールバックに合わせて `src/lib/id.ts` の `attr` / `atul` を削除し、`src/types/domain.ts` の attribution 系型を戻し、`src/types/database.ts` を再生成する。
  `session_key` の設計が弱いと未登録流入と登録後ユーザーの突合に失敗する。後続タスクでは Cookie 名、寿命、再訪時の上書き/追記ルールを必ず別途固定する。
  生データを authenticated に開くと流入情報が漏れる。まず service_role 専用で閉じ、読み出し要件が出たら専用 RPC か集計ビューで開放する。
  `search_keyword` は referrer から常に取れるわけではない。nullable 前提にし、取得不能を正常系として扱う。
- **テスト計画**:
  `supabase db reset` で migration 一式が通ることを確認する。
  `attributions` に対して必須列不足、過長値、CHECK 制約違反の insert が拒否されることを確認する。
  `source_type` / `touchpoint_type` / `link_type` の enum 制約と、`referral_code` あり/なしの両方が成立することを確認する。
  `attribution_user_links` の `UNIQUE(attribution_id, user_id)` と `UNIQUE(user_id, link_type) WHERE link_type = 'signup'`、`login` の複数履歴許容が機能することを確認する。
  `attribution_id` / `user_id` の FK 制約違反 insert が拒否され、親 attribution 削除時に link が cascade delete されることを確認する。
  anon/authenticated から直接参照できず、service_role からのみ操作できることを確認する。
  `supabase gen types typescript` 後に `tsc --noEmit` を実行し、型エラーがないことを確認する。
- **未決事項**:
  `session_key` の寿命、発行主体、Cookie 名、複数 touchpoint の採用ルール（first-touch / last-touch）は未確定。
  `signup` で first-touch / latest-touch のどちらを正とするかは後続 API 実装で確定が必要。ただし schema 上は `touchpoint_type` で両方保持できる前提にする。
  `session_key` が欠落した場合の遅延リンク手段（hidden field, signed token, auth callback 引き回し）は未確定。
  IP 情報を完全に持たないか、ハッシュ化して持つかは法務/運用判断が未了。
  attribution を company 単位でもリンクするかは未決。現時点では user 起点のみを対象とする。
