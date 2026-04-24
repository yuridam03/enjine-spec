### 管理画面の企業検索を所属ユーザー必須フィルタと PostgREST エスケープへ対応
- **背景/目的**:
  管理画面の企業検索は、`users!inner(id)` を含む select に変えた時点で Supabase 型推論が `ParserError` を返し、`src/lib/admin/companies/search.ts` が build blocker になっている。加えて、案件代理作成では所属ユーザーのいない企業まで候補に出るため、作成後に運用が詰まる。今回の task では、管理画面の企業検索を安全にビルド可能な形へ戻しつつ、案件代理作成で `所属ユーザーがいる本登録企業のみ` を検索対象に絞る。
- **非ゴール**:
  企業一覧画面全体の redesign、求人代理作成側の対象条件変更、会社統合の検索条件変更、公開検索の仕様変更はやらない。
- **関連する過去plan**:
  [2026-04-08_admin-proxy-create-publish.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-08_admin-proxy-create-publish.md)
  管理画面から案件/求人を代理作成する親 plan。今回はその follow-up として、案件代理作成の対象企業検索だけを安全に絞る。
- **前提条件・制約**:
  `GET /api/admin/companies/search` の response shape は変えない。返すのは引き続き `id/name/address/status` のみ。
  `requireCompanyUser=true` は query flag として追加し、未指定時は `false` 扱いにする。
  PostgREST 向けの `or(...ilike...)` 組み立ては、`%`, `_`, `*`, `"` などの予約文字を escape した helper を使う。
  `users!inner(id)` を含む select は Supabase generated type と衝突するため、この route だけは `unknown -> AdminCompanySearchRow[]` の narrowing で受ける。
- **設計方針**:
  `adminCompanySearchQuerySchema` に `requireCompanyUser` boolean flag を足す。
  `searchAdminCompanies()` は `requireCompanyUser=true` の時だけ `users!inner(id)` を select に含め、通常検索では従来どおりの select を使う。
  返却前に `Map` で重複 company を潰し、route response は既存の `AdminCompanySearchResult[]` を維持する。
  `AdminCompanyTargetSelector` は `searchParams` と `hint` を受け取れるようにし、案件代理作成 client から `requireCompanyUser=true` を渡す。
  `ProjectForm` 側の代理作成フォームは selectedCompany が切り替わった時に remount されるよう、wrapper client で `key={selectedCompany.id}` を付けて stale form state を残さない。
- **影響範囲**:
  [src/lib/admin/companies/search.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/admin/companies/search.ts)
  [src/lib/admin/search.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/admin/search.ts)
  [src/app/api/admin/companies/search/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/admin/companies/search/route.ts)
  [src/lib/validations/admin.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/validations/admin.ts)
  [src/components/admin/AdminCompanyTargetSelector.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/admin/AdminCompanyTargetSelector.tsx)
  [src/components/admin/AdminProjectProxyCreatePageClient.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/admin/AdminProjectProxyCreatePageClient.tsx)
  [src/__tests__/unit/admin/companies.test.ts](/Users/uenoyama/claude_projects/enjine_app/src/__tests__/unit/admin/companies.test.ts)
  [src/lib/validations/admin.test.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/validations/admin.test.ts)
  [src/components/admin/AdminProjectProxyCreatePageClient.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/admin/AdminProjectProxyCreatePageClient.test.tsx)
- **実装ステップ**:
  1. `adminCompanySearchQuerySchema` に `requireCompanyUser` を追加し、`true/false` の query string を boolean 化する。
  2. `searchAdminCompanies()` に `requireCompanyUser` 引数を追加し、select を `id, name, address, status, users!inner(id)` と通常版で切り替える。
  3. `data` の型は `AdminCompanySearchRow[]` へ `unknown` 経由で narrow し、`Map` で重複 company を除外して build blocker を解消する。
  4. `buildAdminOrIlikeFilter()` を使って `query` を escape し、予約文字を含む検索でも `or` 文字列が壊れないことを test で固定する。
  5. `AdminCompanyTargetSelector` に `searchParams` / `hint` を追加し、`AdminProjectProxyCreatePageClient` から `requireCompanyUser=true` と案内文を渡す。
  6. `AdminProjectProxyCreatePageClient` で `ProjectForm` に `key={selectedCompany.id}` を付け、企業切替時の stale form state をリセットする。
  7. admin companies search test、validation test、proxy create page client test を通し、最後に `npm run build` で `search.ts` の build blocker が解消したことを確認する。
- **リスクとロールバック**:
  `users!inner(id)` によって 1 company あたり複数 row が返る可能性があるため、dedupe を入れないと候補が重複して気持ち悪い。ここをミスると UI が下品になる。
  ロールバックは `requireCompanyUser` フラグと hint/selector 拡張を戻し、build blocker が再発した場合は `users!inner(id)` の select を一旦外す。
- **テスト計画**:
  `GET /api/admin/companies/search` で `requireCompanyUser=true` 時に `users!inner(id)` select が使われること。
  検索 query に `%` や `_` や `"` を含んでも `or` 文字列が escape 済みであること。
  `adminCompanySearchQuerySchema` が `requireCompanyUser` を boolean 化すること。
  `AdminProjectProxyCreatePageClient` で selectedCompany 切替時に `ProjectForm` が remount されること。
  `npm run build` で `src/lib/admin/companies/search.ts` の型エラーが消えていること。
- **未決事項**:
  なし。案件代理作成のみ `requireCompanyUser=true`、求人代理作成には今回適用しない方針で着手してよい。
