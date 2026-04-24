# Task 17: 案件検索・閲覧機能実装 Plan

**日付:** 2026-03-13
**タグ:** project, search, browse, filter, pagination, ui
**ステータス:** Draft（codex レビュー指摘反映済み）

---

## 背景 / 目的

建設円陣アプリにおいて、認証済みユーザーが公開中の案件（`published`）を検索・閲覧できる機能を実装する。
タスク 15 で実装済みの案件 CRUD API の上に、検索フィルタ・ソート・ページネーション付きの検索 API と、
検索画面・一覧表示 UI・案件詳細画面（投稿企業プロフィール表示含む）を構築する。

**要件定義（Req 5）:**
1. 職種、エリア（都道府県・市区町村）、報酬範囲、作業期間で案件を絞り込み検索できる
2. 検索結果は一覧表示され、新着順・報酬順でソートできる
3. 案件の詳細画面で全ての情報と投稿企業のプロフィールを確認できる

## 非ゴール（今回やらないこと）

- 自社案件の投稿・管理画面（タスク 16 — 別途実装済み）
- 応募機能のUI・API（タスク 19）
- 運営による案件審査・承認・差し戻し（タスク 26）
- 案件の公開Webページ生成（タスク 38 — SEO用）
- 企業・ユーザー検索機能（タスク 18 — 別スコープ）
- 全文検索（PostgreSQL の `to_tsvector` / GIN インデックス）— 初期スコープでは不要。フィルタ検索で十分

## 関連する過去 plan

- [2026-03-13_task15-project-crud-api.md](./2026-03-13_task15-project-crud-api.md)
  - 案件 CRUD API の設計パターン。GET /api/projects/[id] の詳細取得は既に実装。
  - 検索API はタスク 17 で実装する旨が明記（ページネーション含む）。
  - 投稿企業プロフィールの JOIN レスポンスは「タスク 17 で必要に応じ拡張」と記載。
- [2026-03-13_task8-company-crud-api.md](./2026-03-13_task8-company-crud-api.md)
  - 認証・認可の統一パターン（`getCurrentUser()` + `phone_verified` チェック）
  - `createAdminClient()` 使用方針
- [2026-03-12_line-login.md](./2026-03-12_line-login.md)
  - JWT セッション管理、`JWTPayload` の構造
- [2026-03-12_phase1-foundation.md](./2026-03-12_phase1-foundation.md)
  - DB スキーマ・RLS ポリシー・インデックス作成済み

## 前提条件・制約

- requirements.md / design.md からの逸脱禁止
- タスク 15（案件 CRUD API）が実装済みであること（`src/app/api/projects/[id]/route.ts` の GET が存在）
- 検索対象は `status = 'published'` の案件のみ（Req 4.9「運営による承認後、案件が公開され検索・閲覧可能になる」）
- 全 API エンドポイントで `phone_verified` チェック必須（Req 1 AC4）
- DB 操作は `createAdminClient()`（service_role）を使用（RLS バイパス、アプリ層で制御）
- 既存インデックス: `idx_projects_status`（status カラム）、`idx_projects_company_id`（company_id カラム）
- UI は Tailwind CSS でモバイルファーストのレスポンシブデザイン（Req 11）

---

## 設計方針

### API 設計

#### 1. 検索 API — `GET /api/projects/search`

既存の `GET /api/projects` は自社案件一覧用（タスク 15）のため、検索用に別エンドポイントを設ける。

**エンドポイント:** `GET /api/projects/search`

**クエリパラメータ:**

| パラメータ | 型 | 説明 | 例 |
|-----------|-----|------|-----|
| `jobCategory` | string | 職種で絞り込み（`required_job_categories` 配列に含まれるか） | `大工` |
| `location` | string | エリアで絞り込み（`location` カラムの部分一致） | `東京都` |
| `compensationMin` | string | 報酬下限（compensation から数値を簡易パースして比較） | `15000` |
| `compensationMax` | string | 報酬上限（compensation から数値を簡易パースして比較） | `30000` |
| `dateFrom` | string | 指定日以降に作業期間が重なる案件（期間オーバーラップ） | `2026-04-01` |
| `dateTo` | string | 指定日以前に作業期間が重なる案件（期間オーバーラップ） | `2026-06-30` |
| `sort` | string | ソート順 `newest`（デフォルト）/ `compensation_desc` | `newest` |
| `cursor` | string | カーソルベースページネーション用（案件 ID） | UUID |
| `limit` | number | 1ページあたり件数（デフォルト: 20、最大: 50） | `20` |

**レスポンス:**

```typescript
{
  projects: ProjectSearchResult[]
  nextCursor: string | null   // 次ページ用カーソル（最後のページでは null）
  totalCount: number           // 総件数（フィルタ適用後）
}
```

**認証要件:** 認証済み + SMS認証済み（企業所属は不要 — 案件検索は全認証ユーザーに開放）

**仮登録（provisional）企業ユーザーの検索可否:**
Req 2 AC13「仮登録状態では案件への応募・オファー（マッチング）はできない」は応募のみを制限。
検索・閲覧は read-only 操作であり、provisional 企業ユーザーでもアクセス可能とする。
企業未所属ユーザー（company_id = null）も同様に検索可能。
phone_verified チェックのみで制御する（Req 1 AC4 準拠）。

**報酬フィルタの設計:**

DB の `compensation` カラムは TEXT 型（例: `日当 25,000円`、`月給 400,000円`）。
design.md の定義に従い、自由テキストで格納されている。

Req 5 AC1 では「報酬範囲」でのフィルタを要求しているが、compensation が自由テキストのため
正確な数値比較が不可能。

報酬範囲フィルタの実現方法:
- **案 A（採用）**: アプリケーション層で簡易パースを実施する。
  compensation 文字列から数値部分を正規表現 `/[\d,]+/` で抽出し、カンマ除去後に数値比較する。
  パースに失敗した案件はフィルタの対象外（除外しない＝結果に含める）とし、データ損失を防ぐ。
  - 例: `日当 25,000円` → `25000`、`月給 400,000円` → `400000`
  - パース失敗例: `応相談` → 数値なし → フィルタ適用せず結果に含める
  - 制約: 日当と月給の区別はできない（フォーマット統一は将来課題）
- **案 B（見送り）**: `compensation_amount INT` カラムを追加し、数値部分を別途保持する。
  - design.md のスキーマ変更が必要なため見送り。将来の最適化候補。

→ **最終決定**: 案 A を採用。Req 5 AC1 の「報酬範囲」フィルタに最低限対応する。
精度の限界（日当/月給の区別不可、パース失敗時は除外しない）は許容する。
将来 `compensation_amount INT` カラム追加で改善する（design.md 変更が前提）。

**エリアフィルタの設計:**

DB の `location` カラムは TEXT 型（例: `東京都渋谷区`、`大阪府大阪市北区`）。
`ILIKE '%keyword%'` で部分一致検索を行う。

```sql
-- 都道府県レベル
WHERE location ILIKE '%東京都%'

-- 市区町村レベル
WHERE location ILIKE '%渋谷区%'
```

**職種フィルタの設計:**

DB の `required_job_categories` は TEXT[] 型。
PostgreSQL の配列演算子 `@>` を使用:

```sql
-- 指定した職種が required_job_categories に含まれるか
WHERE required_job_categories @> ARRAY['大工']
```

Supabase クライアントでは `.contains()` メソッドを使用:

```typescript
query = query.contains('required_job_categories', [jobCategory])
```

**作業期間フィルタの設計:**

ユーザーが指定した期間と案件の作業期間が「重なる」案件をヒットさせる（期間オーバーラップ条件）。
「指定期間に開始する案件」だけでなく、指定期間中に作業が行われる案件を全て返す。

```sql
-- 期間オーバーラップ条件:
-- ユーザー指定 [dateFrom, dateTo] と案件の [start_date, end_date] が重なる
WHERE start_date <= '2026-06-30' AND end_date >= '2026-04-01'

-- dateFrom のみ指定時: その日以降に終了する案件
WHERE end_date >= '2026-04-01'

-- dateTo のみ指定時: その日以前に開始する案件
WHERE start_date <= '2026-06-30'
```

Supabase クライアント:
```typescript
if (filters.dateFrom) {
  query = query.gte('end_date', filters.dateFrom)
}
if (filters.dateTo) {
  query = query.lte('start_date', filters.dateTo)
}
```

**ソートの設計:**

| ソートキー | SQL | 説明 |
|-----------|------|------|
| `newest`（デフォルト） | `ORDER BY created_at DESC` | 新着順 |
| `compensation_desc` | `ORDER BY compensation DESC` | 報酬順（TEXT の辞書順ソート。不完全だが、Req 5.2 の「報酬順」に最低限対応） |

> **注**: compensation が TEXT 型のため、正確な報酬順ソートは不可能。
> `日当 25,000円` と `月給 400,000円` の比較は意味をなさない。
> 将来 `compensation_amount INT` カラム追加時に改善する。
> 初期実装では `newest` をデフォルトとし、UI に報酬順ソートオプションは表示するが
> 精度が低い旨をユーザーに示す（またはソートオプションから除外する）。

→ **最終決定**: Req 5.2「新着順・報酬順でソート」に従い、両方のソートオプションを実装する。
ただし報酬順は TEXT の辞書順ソートとなる点を理解した上で実装する。
将来の改善（compensation 構造化）は別タスクとする。

**カーソルベースページネーション:**

タスク 15 plan で「タスク 17 でカーソルベースページネーションを実装する」と明記されている。

```typescript
// カーソル = 最後に取得した案件の created_at + id の組み合わせ
// newest ソート時:
WHERE (created_at, id) < (cursor_created_at, cursor_id)
ORDER BY created_at DESC, id DESC
LIMIT 21  // limit+1 で次ページの存在を判定

// compensation_desc ソート時:
WHERE (compensation, id) < (cursor_compensation, cursor_id)
ORDER BY compensation DESC, id DESC
LIMIT 21
```

cursor は `{created_at}_{id}` または `{compensation}_{id}` の形式でエンコードする（Base64）。

→ **簡略化**: カーソルは単純に最後の案件の `id` とし、`created_at` の降順で安定ソートする。

```typescript
// cursor = 最後の案件ID
// WHERE created_at <= cursor_project.created_at
//   AND (created_at < cursor_project.created_at OR id < cursor_id)
// ORDER BY created_at DESC, id DESC
// LIMIT limit + 1
```

実装上は Supabase の `.lt()` / `.lte()` と `.order()` を組み合わせる。

#### 2. 案件詳細 API の拡張 — 投稿企業プロフィール付きレスポンス

タスク 15 の GET /api/projects/[id] は案件データのみ返却している。
Req 5.3「案件の詳細画面で全ての情報と**投稿企業のプロフィール**を確認できる」に対応するため、
レスポンスに投稿企業の情報を含める。

**方針**: 既存の `GET /api/projects/[id]` を拡張し、`company` フィールドを追加する。

```typescript
// 拡張レスポンス
{
  project: ProjectResponse & {
    company: {
      id: string
      name: string
      address: string
      strengths: string | null
      specialties: string | null
      logoUrl: string | null
      photoUrls: string[]
      averageRating: number
      identityVerificationStatus: string
      antiSocialCheckStatus: string
      referralBadge: string | null
    }
  }
}
```

**実装**: Supabase の JOIN（`select('*, companies(*)')`）を使用。

```typescript
const { data: project } = await supabase
  .from('projects')
  .select('*, company:companies(id, name, address, strengths, specialties, logo_url, photo_urls, average_rating, identity_verification_status, anti_social_check_status, referral_badge)')
  .eq('id', id)
  .single()
```

**検索一覧でも企業名を表示:**
検索結果の一覧カードにも投稿企業名を表示するため、検索 API のレスポンスにも `companyName` を含める。

```typescript
interface ProjectSearchResult {
  id: string
  companyId: string
  companyName: string          // JOIN で取得
  title: string
  description: string          // 一覧では先頭100文字に truncate（フロント側）
  requiredJobCategories: string[]
  requiredHeadcount: number
  location: string
  startDate: string
  endDate: string
  compensation: string
  status: string               // 常に 'published'
  createdAt: string
}
```

### UI 設計

#### ページ構成

| パス | ページ | 説明 |
|------|--------|------|
| `/projects/search` | 案件検索・一覧 | 検索フィルタ + 案件カードリスト |
| `/projects/[id]` | 案件詳細 | 案件全情報 + 投稿企業プロフィール |

> **注**: `/projects` はタスク 16 の自社案件管理ページ。
> `/projects/search` を検索用にすることで、自社案件管理と公開案件検索を分離する。

#### 案件検索・一覧ページ (`/projects/search`)

**レイアウト:**
- 上部: 検索フィルタ（折りたたみ可能、モバイルではデフォルト折りたたみ）
- 中部: ソート切替（新着順 / 報酬順）+ 検索結果件数表示
- 下部: 案件カードリスト + 「もっと見る」ボタン（カーソルページネーション）

**検索フィルタ UI:**
- 職種セレクト（テキスト入力 + ドロップダウン候補）
- エリア入力（テキスト入力、都道府県・市区町村）
- 報酬範囲（最小・最大の数値入力、円単位）
- 作業期間（From / To のデートピッカー — 期間オーバーラップで検索）
- 検索ボタン + リセットボタン

**案件カード:**
- 案件名（タイトル）
- 投稿企業名
- 所在地
- 作業期間（開始日 〜 終了日）
- 報酬条件
- 必要な職種（タグ表示）
- 投稿日（created_at）

**ページネーション:**
- 「もっと見る」ボタン（インフィニットスクロールではなく明示的なボタン）
- 全件読み込み完了時はボタン非表示

**状態管理:**
- URL クエリパラメータで検索条件を管理（ブラウザの戻る・進むで復元可能）
- `useSearchParams` + `useRouter` で同期

#### 案件詳細ページ (`/projects/[id]`)

**レイアウト:**
- 案件情報セクション
  - 案件名（大見出し）
  - ステータスバッジ
  - 作業内容（description）
  - 必要な職種（タグ）
  - 必要人数
  - 現場所在地
  - 作業期間（開始日 〜 終了日）
  - 報酬条件
  - 必要な資格（タグ）
  - 必要な経験年数
  - 投稿日
- 投稿企業プロフィールセクション
  - 企業名
  - 所在地
  - 強み・こだわり
  - 得意分野
  - ロゴ画像
  - 認証バッジ（本人確認・NO反社・紹介）
  - 平均評価
- 「応募する」ボタン（タスク 19 で実装。本タスクではプレースホルダー）

**既存の GET /api/projects/[id] との関係:**
タスク 15 で実装済みの詳細取得 API を拡張して投稿企業情報を含めるため、
詳細ページは拡張後の API を使用する。

### コンポーネント設計

| コンポーネント | パス | 説明 |
|---------------|------|------|
| `ProjectSearchFilter` | `src/components/projects/ProjectSearchFilter.tsx` | 検索フィルタフォーム |
| `ProjectCard` | `src/components/projects/ProjectCard.tsx` | 案件カード（一覧表示用） |
| `ProjectDetail` | `src/components/projects/ProjectDetail.tsx` | 案件詳細表示 |
| `CompanyProfile` | `src/components/projects/CompanyProfile.tsx` | 投稿企業プロフィール（詳細ページ内） |
| `Badge` | `src/components/ui/Badge.tsx` | 汎用バッジ（職種タグ、ステータス等） |
| `LoadMoreButton` | `src/components/ui/LoadMoreButton.tsx` | 「もっと見る」ボタン |

---

## 影響範囲

### 新規作成ファイル

| ファイル | 目的 |
|---------|------|
| `src/app/api/projects/search/route.ts` | GET /api/projects/search（検索 API） |
| `src/lib/projects/search.ts` | 検索クエリ構築ヘルパー |
| `src/app/projects/search/page.tsx` | 案件検索・一覧ページ |
| `src/app/projects/[id]/page.tsx` | 案件詳細ページ |
| `src/components/projects/ProjectSearchFilter.tsx` | 検索フィルタコンポーネント |
| `src/components/projects/ProjectCard.tsx` | 案件カードコンポーネント |
| `src/components/projects/ProjectDetail.tsx` | 案件詳細コンポーネント |
| `src/components/projects/CompanyProfile.tsx` | 企業プロフィールコンポーネント |
| `src/components/ui/Badge.tsx` | 汎用バッジコンポーネント |
| `src/components/ui/LoadMoreButton.tsx` | もっと見るボタンコンポーネント |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/app/api/projects/[id]/route.ts` | GET の拡張: 投稿企業情報を JOIN して返却 |
| `src/lib/projects/helpers.ts` | `projectSearchResultToResponse()` ヘルパー追加 |

### テストファイル（新規作成）

| ファイル | 内容 |
|---------|------|
| `src/__tests__/unit/projects/search.test.ts` | 検索クエリ構築ロジックの単体テスト |
| `src/__tests__/integration/projects/search.test.ts` | 検索 API の統合テスト |

### DB マイグレーション

**新規マイグレーション不要。** 既存の projects テーブル・インデックスをそのまま使用。
検索フィルタに使用するカラム（`status`, `required_job_categories`, `location`, `start_date`, `compensation`）は
既存のインデックス（`idx_projects_status`）と合わせて、アプリケーション層で対応する。

> **将来の最適化候補**: `location` に GIN インデックス（trigram 拡張）、
> `required_job_categories` に GIN インデックスを追加すると検索パフォーマンスが向上する。
> ただし現時点では案件数が限定的なため不要。

---

## 実装ステップ

### Step 1: 検索クエリ構築ヘルパー

`src/lib/projects/search.ts`:
- `parseSearchParams(searchParams: URLSearchParams): ProjectSearchFilters` — クエリパラメータのパース・バリデーション
- `buildSearchQuery(supabase, filters: ProjectSearchFilters)` — Supabase クエリ構築

```typescript
export interface ProjectSearchFilters {
  jobCategory?: string
  location?: string
  compensationMin?: number
  compensationMax?: number
  dateFrom?: string        // YYYY-MM-DD（期間オーバーラップの開始）
  dateTo?: string          // YYYY-MM-DD（期間オーバーラップの終了）
  sort: 'newest' | 'compensation_desc'
  cursor?: string
  limit: number
}
```

テスト: `src/__tests__/unit/projects/search.test.ts`
- クエリパラメータのパース正常系・異常系
- limit の範囲制限（1-50、デフォルト 20）
- sort の有効値チェック（無効値は newest にフォールバック）
- 日付形式のバリデーション

**検証**: テスト全通過。

**コミット可能ポイント**: Step 1 完了後

### Step 2: 検索 API 実装

`src/app/api/projects/search/route.ts`:

```typescript
export async function GET(request: NextRequest) {
  // 1. 認証チェック
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  // 注: 企業所属・企業ステータスは不問（検索は read-only、全認証ユーザーに開放）

  // 2. 検索パラメータのパース
  const filters = parseSearchParams(request.nextUrl.searchParams)

  // 3. 共通フィルタ構築関数（count / data 両方で使い回す）
  const supabase = createAdminClient()
  function applyFilters(query: SupabaseQuery) {
    query = query.eq('status', 'published')
    if (filters.jobCategory) {
      query = query.contains('required_job_categories', [filters.jobCategory])
    }
    if (filters.location) {
      query = query.ilike('location', `%${filters.location}%`)
    }
    if (filters.dateFrom) {
      query = query.gte('end_date', filters.dateFrom)  // 期間オーバーラップ
    }
    if (filters.dateTo) {
      query = query.lte('start_date', filters.dateTo)  // 期間オーバーラップ
    }
    return query
  }

  // 4. totalCount クエリ（カーソルなし）と データクエリ（カーソルあり）を並列実行
  let countQuery = applyFilters(
    supabase.from('projects').select('id', { count: 'exact', head: true })
  )

  let dataQuery = applyFilters(
    supabase.from('projects').select('*, company:companies(id, name)')
  )

  // 5. ソート
  if (filters.sort === 'compensation_desc') {
    dataQuery = dataQuery.order('compensation', { ascending: false })
      .order('id', { ascending: false })
  } else {
    dataQuery = dataQuery.order('created_at', { ascending: false })
      .order('id', { ascending: false })
  }

  // 6. カーソルページネーション（データクエリのみ）
  if (filters.cursor) {
    const { data: cursorProject } = await supabase
      .from('projects')
      .select('created_at, compensation, id')
      .eq('id', filters.cursor)
      .single()

    if (cursorProject) {
      if (filters.sort === 'compensation_desc') {
        dataQuery = dataQuery.or(
          `compensation.lt.${cursorProject.compensation},` +
          `and(compensation.eq.${cursorProject.compensation},id.lt.${cursorProject.id})`
        )
      } else {
        dataQuery = dataQuery.or(
          `created_at.lt.${cursorProject.created_at},` +
          `and(created_at.eq.${cursorProject.created_at},id.lt.${cursorProject.id})`
        )
      }
    }
    // カーソル対象が削除/非公開化された場合: cursorProject が null → カーソル条件なし → 先頭から返却
  }

  // 7. limit + 1 で次ページ判定
  dataQuery = dataQuery.limit(filters.limit + 1)

  const [{ data: projects, error }, { count }] = await Promise.all([
    dataQuery,
    countQuery,
  ])

  if (error) {
    console.error('Project search failed:', error)
    return NextResponse.json({ error: 'Failed to search projects' }, { status: 500 })
  }

  // 8. 報酬フィルタ（アプリケーション層で簡易パース）
  let filteredProjects = projects ?? []
  if (filters.compensationMin || filters.compensationMax) {
    filteredProjects = filteredProjects.filter(p => {
      const amount = parseCompensationAmount(p.compensation)
      if (amount === null) return true  // パース失敗時は除外しない
      if (filters.compensationMin && amount < filters.compensationMin) return false
      if (filters.compensationMax && amount > filters.compensationMax) return false
      return true
    })
  }

  const hasMore = filteredProjects.length > filters.limit
  const results = filteredProjects.slice(0, filters.limit)
  const nextCursor = hasMore ? results[results.length - 1]?.id : null

  return NextResponse.json({
    projects: results.map(projectSearchResultToResponse),
    nextCursor,
    totalCount: count ?? 0,
  })
}

// 報酬テキストから数値を簡易抽出
function parseCompensationAmount(compensation: string): number | null {
  const match = compensation.match(/[\d,]+/)
  if (!match) return null
  const num = parseInt(match[0].replace(/,/g, ''), 10)
  return isNaN(num) ? null : num
}
```

**ilike インジェクション対策:**
`location` パラメータは `%` と `_` を含む可能性がある。
Supabase の `.ilike()` メソッドはパラメータ化クエリを使用するため SQL インジェクションのリスクはない。
ただし、ユーザーが `%` を入力した場合にワイルドカードとして機能する点は許容する
（「%」で全件ヒットするが、published 案件のみのため情報漏洩リスクなし）。

**totalCount の取得:**
totalCount はカーソル条件を含まない別クエリで取得する。
カーソル条件を含んだまま `count: 'exact'` を使うと、カーソル以降の件数しか返らず「総件数」にならない。

```typescript
// 1. totalCount 用クエリ（カーソルなし、フィルタのみ）
const countQuery = supabase
  .from('projects')
  .select('id', { count: 'exact', head: true })
  .eq('status', 'published')
// ... フィルタ適用（カーソルは含めない）

// 2. データ取得用クエリ（カーソルあり）
const dataQuery = supabase
  .from('projects')
  .select('*, company:companies(id, name)')
  .eq('status', 'published')
// ... フィルタ + カーソル + limit 適用
```

2つのクエリを `Promise.all()` で並列実行し、パフォーマンスを維持する。

**検証**: 各フィルタの動作、ソート順、ページネーションの正常動作を確認。

**コミット可能ポイント**: `feat: implement project search API with filters and pagination`

### Step 3: 案件詳細 API の拡張

`src/app/api/projects/[id]/route.ts` の GET ハンドラを修正:

```typescript
// Before（タスク 15）:
const { data: project } = await supabase
  .from('projects')
  .select('*')
  .eq('id', id)
  .single()

// After（タスク 17）:
const { data: project } = await supabase
  .from('projects')
  .select('*, company:companies(id, name, address, strengths, specialties, logo_url, photo_urls, average_rating, identity_verification_status, anti_social_check_status, referral_badge)')
  .eq('id', id)
  .single()
```

レスポンス変換ヘルパー `projectDetailToResponse()` を `helpers.ts` に追加:

```typescript
export function projectDetailToResponse(row: Record<string, unknown>) {
  const base = projectRowToResponse(row)
  const company = row.company as Record<string, unknown> | null

  return {
    ...base,
    company: company ? {
      id: company.id as string,
      name: company.name as string,
      address: company.address as string,
      strengths: company.strengths as string | null,
      specialties: company.specialties as string | null,
      logoUrl: company.logo_url as string | null,
      photoUrls: (company.photo_urls as string[]) ?? [],
      averageRating: company.average_rating as number,
      identityVerificationStatus: company.identity_verification_status as string,
      antiSocialCheckStatus: company.anti_social_check_status as string,
      referralBadge: company.referral_badge as string | null,
    } : null,
  }
}
```

**アクセス制御（タスク 15 との整合）:**
タスク 15 で確立した詳細取得のアクセス制御ルールはそのまま維持する:
- 自社案件: 全ステータスで閲覧可能（全フィールド返却）
- 他社案件（status='published'）: 閲覧可能（全フィールド + 企業情報返却）
- 他社案件（status≠'published'）: 404 Not Found
- 企業未所属ユーザー: published 案件のみ閲覧可能

変更点は SELECT の拡張（companies テーブルの JOIN 追加）とレスポンス変換のみ。
アクセス制御ロジックには一切手を加えない。

**企業情報が null の場合のフォールバック:**
JOIN 結果で company が null になるケースは、FK 制約（projects.company_id → companies.id）により
通常は発生しない。ただし防御的に、company が null の場合はレスポンスの company フィールドを
null として返却する（projectDetailToResponse で対応済み）。

**検証**: 既存テスト通過 + 投稿企業情報がレスポンスに含まれることを確認。

**コミット可能ポイント**: `feat: extend project detail API with company profile`

### Step 4: 共通 UI コンポーネント

以下の共通コンポーネントを作成:

- `src/components/ui/Badge.tsx` — 汎用バッジ（職種タグ、ステータス表示用）
- `src/components/ui/LoadMoreButton.tsx` — もっと見るボタン（ローディング状態付き）

**検証**: Storybook なし。ページ内での表示確認。

### Step 5: 案件カードコンポーネント + 検索フィルタコンポーネント

- `src/components/projects/ProjectCard.tsx`
  - 案件名、企業名、所在地、期間、報酬、職種タグを表示
  - クリックで `/projects/[id]` に遷移
- `src/components/projects/ProjectSearchFilter.tsx`
  - 職種テキスト入力
  - エリアテキスト入力
  - 作業期間 From / To（`<input type="date">`）
  - 検索ボタン + リセットボタン
  - `onSearch(filters)` コールバック

### Step 6: 案件検索・一覧ページ

`src/app/projects/search/page.tsx`:

- Server Component でメタデータ設定
- Client Component で検索ロジック実装

```typescript
'use client'

export default function ProjectSearchPage() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const [projects, setProjects] = useState<ProjectSearchResult[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [totalCount, setTotalCount] = useState(0)
  const [isLoading, setIsLoading] = useState(false)

  // 初回検索 + URL パラメータ変更時に再検索
  useEffect(() => {
    fetchProjects()
  }, [searchParams])

  async function fetchProjects(cursor?: string) {
    setIsLoading(true)
    const params = new URLSearchParams(searchParams.toString())
    if (cursor) params.set('cursor', cursor)

    const res = await fetch(`/api/projects/search?${params}`)
    const data = await res.json()

    if (cursor) {
      setProjects(prev => [...prev, ...data.projects])
    } else {
      setProjects(data.projects)
    }
    setNextCursor(data.nextCursor)
    setTotalCount(data.totalCount)
    setIsLoading(false)
  }

  function handleSearch(filters: SearchFilters) {
    const params = new URLSearchParams()
    // フィルタをURLパラメータに変換
    if (filters.jobCategory) params.set('jobCategory', filters.jobCategory)
    if (filters.location) params.set('location', filters.location)
    // ... 他のフィルタ
    router.push(`/projects/search?${params}`)
  }

  return (
    <div>
      <ProjectSearchFilter onSearch={handleSearch} />
      <div>{totalCount}件の案件</div>
      <SortSelector />
      <ProjectCardList projects={projects} />
      {nextCursor && <LoadMoreButton onClick={() => fetchProjects(nextCursor)} />}
    </div>
  )
}
```

**検証**: 検索・フィルタ・ソート・ページネーションの動作確認。

**コミット可能ポイント**: `feat: implement project search page with filters`

### Step 7: 案件詳細ページ

`src/app/projects/[id]/page.tsx`:

- 案件全情報の表示
- 投稿企業プロフィールセクション
- 「応募する」ボタン（プレースホルダー — タスク 19 で実装）

**検証**: 案件詳細の全フィールド表示確認。投稿企業プロフィール表示確認。

**コミット可能ポイント**: `feat: implement project detail page with company profile`

### Step 8: 統合テスト

`src/__tests__/integration/projects/search.test.ts`:

| テスト | 検証内容 |
|--------|---------|
| 検索: フィルタなし | published 案件のみ返却、newest 順 |
| 検索: 職種フィルタ | 指定職種を required_job_categories に含む案件のみ |
| 検索: エリアフィルタ | location が部分一致する案件のみ |
| 検索: 報酬フィルタ（下限） | compensationMin 以上の数値を含む案件のみ |
| 検索: 報酬フィルタ（上限） | compensationMax 以下の数値を含む案件のみ |
| 検索: 報酬フィルタ（パース不可） | 「応相談」等パース不可の案件はフィルタ適用せず結果に含まれる |
| 検索: 作業期間フィルタ | 指定期間と作業期間がオーバーラップする案件のみ |
| 検索: 複合フィルタ | 複数フィルタの AND 条件 |
| 検索: ソート（newest） | created_at DESC 順 |
| 検索: ソート（compensation_desc） | compensation DESC 順 |
| 検索: ページネーション | cursor 指定で次ページ取得、nextCursor が正しい |
| 検索: 最終ページ | nextCursor が null |
| 検索: totalCount | フィルタ適用後の総件数 |
| 検索: 非 published 案件除外 | under_review/rejected/closed/draft が結果に含まれない |
| 検索: 未認証 | 401 |
| 検索: SMS 未認証 | 403 |
| 検索: 仮登録企業ユーザー | 200（検索は read-only、制限なし） |
| 検索: 企業未所属ユーザー | 200（検索は read-only、制限なし） |
| 検索: カーソル対象が削除済み | 先頭ページを返却（カーソル条件スキップ） |
| 詳細: 投稿企業プロフィール付き | company フィールドが含まれる |
| 詳細: published 案件（他社） | 200 + 企業情報付き |
| 詳細: 非 published 案件（他社） | 404 |

**検証**: 全テスト通過。

**コミット可能ポイント**: `test: add project search API integration tests`

### Step 9: セルフレビューループ

```bash
npm run lint
npm run type-check
npm test
npm run build
```

- diff 読み: 不要なデバッグコード、セキュリティ問題がないか確認
- SQL 変更なし（マイグレーション追加なし）→ Step 5.5 不要
- codex-delegate code-reviewer（中規模変更のため実施）

**最終コミット**: `feat: implement project search and browse functionality`

---

## リスクとロールバック

| リスク | 軽減策 |
|--------|--------|
| compensation TEXT ソートの精度 | UI で「報酬順は目安です」と注記。将来 compensation_amount カラム追加で改善 |
| 大量案件時の検索パフォーマンス | 初期は案件数が少ないため問題なし。idx_projects_status で published フィルタは高速。将来 GIN インデックス追加で対応 |
| ilike の location 検索パフォーマンス | 初期は ILIKE で十分。案件数増加時に pg_trgm + GIN インデックス追加 |
| カーソルページネーションの整合性 | ソートキー + ID の複合カーソルで安定ソートを保証。同時追加時にも重複・欠落なし |
| 既存 GET /api/projects/[id] の後方互換性 | company フィールドの追加は後方互換。既存フロントが company を使わない場合は無視される |
| URL クエリパラメータの XSS | Next.js の useSearchParams はエスケープ済み。Supabase のパラメータ化クエリで SQL インジェクション防止 |

**ロールバック**: 個別コミットのため `git revert` で戻せる。DB マイグレーション不要のため、DB ロールバックも不要。

### エッジケース対策

| エッジケース | 対策 |
|-------------|------|
| カーソル対象の案件が削除/非公開化された | カーソル案件の SELECT が null → カーソル条件を適用しない → 先頭ページを返却。フロントは新しいリストで置換 |
| フィルタ変更時のページネーション状態 | フロントの `handleSearch()` で `router.push()` → URL パラメータ変更 → useEffect 発火 → `fetchProjects()` がカーソルなしで呼ばれる → 一覧リセット |
| 企業情報 JOIN が null（FK 制約上は発生しない） | `projectDetailToResponse` で company が null の場合は null を返却（防御的プログラミング） |
| 報酬パースで複数数値が含まれる（例: `月給 300,000〜400,000円`） | 最初にマッチした数値を使用（下限値）。精度の限界は許容 |

---

## テスト計画

### 単体テスト（Vitest）

| テスト | 検証内容 |
|--------|---------|
| parseSearchParams | クエリパラメータのパース・デフォルト値・範囲制限 |
| limit 制限 | 1-50 の範囲、デフォルト 20 |
| sort 有効値 | newest / compensation_desc のみ許可、不正値は newest |
| 日付バリデーション | YYYY-MM-DD 形式チェック |
| compensationMin/Max パース | 数値文字列のパース・NaN 排除・負数排除 |
| parseCompensationAmount | `日当 25,000円` → 25000、`応相談` → null |
| projectSearchResultToResponse | 検索結果のスネーク→キャメル変換 |
| projectDetailToResponse | 詳細レスポンスの企業情報含む変換 |

### 統合テスト（Vitest + Supabase ローカル）

Step 8 の表を参照。

### 手動検証（開発環境）

1. `/projects/search` にアクセス — 公開案件一覧が表示される
2. 職種フィルタで絞り込み — 該当案件のみ表示
3. エリアフィルタで「東京都」入力 — 東京都の案件のみ表示
4. 作業期間フィルタで日付範囲指定 — 範囲内の案件のみ表示
5. ソート切替（新着順 ↔ 報酬順） — 並び順が変わる
6. 「もっと見る」ボタンクリック — 次ページの案件が追加読み込みされる
7. 案件カードクリック → 詳細ページ遷移 — 全情報 + 投稿企業プロフィール表示
8. ブラウザの戻るボタン — 検索条件が復元される
9. モバイル表示確認 — レスポンシブレイアウト

---

## 未決事項

1. **報酬フィルタの構造化**: compensation が TEXT 型のため、正確な報酬範囲フィルタ・ソートが実現できない。将来 `compensation_amount INT` カラムの追加を検討（design.md 変更が必要）。
2. **全文検索**: 案件名・説明文のキーワード検索は初期スコープ外。案件数増加時に PostgreSQL の `to_tsvector` + GIN インデックスで対応。
3. **職種マスタ**: 現在は自由テキスト入力。職種マスタテーブルの導入でフィルタの精度向上が可能。
4. **検索結果のキャッシュ**: 頻繁に同じ検索が行われる場合の応答速度改善。ISR またはエッジキャッシュで対応可能。

---

## 見送った案

### 案 A: 報酬フィルタを TEXT パースで実装
compensation が `日当 25,000円` のような形式で、正規表現で数値を抽出する案。
フォーマットが統一されていないため脆弱。design.md のスキーマ変更が決まるまで見送り。

### 案 B: オフセットベースページネーション
`OFFSET` + `LIMIT` で実装する案。データ追加時に重複・欠落が発生するため見送り。
カーソルベースが適切。

### 案 C: Elasticsearch / MeiliSearch の導入
全文検索エンジンの導入。初期の案件数では過剰。PostgreSQL のネイティブ検索で十分。

### 案 D: 検索条件の保存機能
ユーザーが検索条件を保存して再利用する機能。Req 5 のスコープ外のため見送り。

### 案 E: 無限スクロール
スクロール位置に応じて自動的に次ページを読み込む。実装の複雑さ（スクロール位置の管理、
戻るボタン時の復元）を考慮し、「もっと見る」ボタンの方がシンプル。

---

## 実装 PR

_（実装後に記載）_
