# Task 15: 案件CRUD API実装 Plan

**日付:** 2026-03-13
**タグ:** project, crud, api, matching
**ステータス:** Draft（codex レビュー指摘反映済み）

---

## 背景 / 目的

建設円陣アプリの案件管理基盤として、案件の作成・取得・更新・削除 API を実装する。
案件は企業に紐づき、同一企業の全ユーザーが閲覧・管理できる。
仮登録（provisional）企業は案件を投稿できず、本登録（active）企業が投稿した案件は「審査中（under_review）」ステータスで作成される。

本 Plan は task.md のタスク 15（案件CRUD API実装）をカバーする。

> **注**: task.md の `[x]` マークは計画テンプレートの形式であり、実装完了を意味しない。

## 非ゴール（今回やらないこと）

- 案件投稿・管理画面 UI（タスク 16）
- 案件検索・閲覧機能（タスク 17 — 検索フィルタ、ソート、ページネーション付き）
- 応募機能（タスク 19）
- 運営による案件審査・承認・差し戻し（タスク 26）
- 案件の公開ページ生成（タスク 38）
- 案件の投稿企業プロフィール埋め込みレスポンス（タスク 17 で必要に応じ拡張）

## 関連する過去 plan

- [2026-03-12_phase1-foundation.md](./2026-03-12_phase1-foundation.md)
  - DB スキーマ・RLS ポリシー・Supabase クライアント設定済み
  - projects テーブル・インデックス・updated_at トリガー作成済み
- [2026-03-12_line-login.md](./2026-03-12_line-login.md)
  - JWT セッション管理実装済み（jose ライブラリ）
  - `getCurrentUser()` ヘルパー実装済み
  - ミドルウェア実装済み（ルート保護・ヘッダー注入）
- [2026-03-13_task8-company-crud-api.md](./2026-03-13_task8-company-crud-api.md)
  - 企業 CRUD API の設計パターン（認証・認可・レスポンス変換）
  - `getCurrentUser()` + `phone_verified` チェックの統一パターン確立
  - `createAdminClient()` 使用方針確立

## 前提条件・制約

- requirements.md / design.md からの逸脱禁止
- DB スキーマは design.md 準拠で作成済み（projects テーブル）
- API Routes は `getCurrentUser()` で認証を行う（`requireAuth()` は使わない — task8 plan で確立済み）
- DB 操作は `createAdminClient()`（service_role）を使用（RLS バイパス）
  - 理由: RLS の projects_insert ポリシーは company_id の一致のみチェックするが、企業ステータス（active）チェックはアプリケーション層で行う必要がある。また DELETE 用の RLS ポリシーが存在しないため、adminClient が必要
- 全 API エンドポイントで `phone_verified` チェックを必須とする（Req 1 AC4 準拠）
- 企業 CRUD API（タスク 8）とは独立して実装可能（DB スキーマは共通）

---

## 設計方針

### API エンドポイント一覧

| メソッド | パス | 目的 | 認証要件 |
|---------|------|------|---------|
| POST | `/api/projects` | 案件作成（審査中） | 認証済み + SMS認証済み + 企業所属 + 企業 active |
| GET | `/api/projects` | 自社案件一覧取得 | 認証済み + SMS認証済み + 企業所属 |
| GET | `/api/projects/[id]` | 案件詳細取得 | 認証済み + SMS認証済み |
| PATCH | `/api/projects/[id]` | 案件更新 | 認証済み + SMS認証済み + 自社案件 |
| DELETE | `/api/projects/[id]` | 案件削除 | 認証済み + SMS認証済み + 自社案件 |

### 認証・認可パターン

タスク 8 で確立した統一パターンを踏襲する。

```typescript
// API Route 内の統一パターン（全エンドポイント共通）
const user = await getCurrentUser()  // JWTPayload | null
if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
if (!user.phone_verified) return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
```

**案件 CRUD 固有のアクセス制御:**

| 操作 | 必要条件 | 根拠 |
|------|---------|------|
| 作成 | 企業所属（company_id != null）+ 企業 status='active' | Req 4.7「仮登録状態の企業は案件を投稿できない」 |
| 一覧取得 | 企業所属（company_id != null） | 自社案件のみ返却（Req 4.5） |
| 詳細取得 | 認証済みユーザー（published は企業未所属でも閲覧可） | Req 5.3「案件の詳細画面で全ての情報を確認できる」 |
| 更新 | 自社案件 + ステータス制限あり | Req 4.6「編集」 |
| 削除 | 自社案件 + ステータス制限あり | Req 4.6「削除」 |

**企業ステータス `suspended` の扱い:**
運営により停止（suspended）された企業のユーザーは、案件の作成・更新・削除を行えない。
POST（作成）では企業ステータスが `active` であることをチェック済み。
PATCH / DELETE でも企業ステータスを確認し、`suspended` の場合は 403 を返す。
GET（一覧・詳細）は suspended 企業でも閲覧可能とする（既存データの確認は許可）。

**admin/member の権限差なし:**
Req 4.5「案件は投稿した企業に紐づき、同じ企業の全ユーザーが閲覧・管理できる」に基づき、
企業の admin/member ともに案件の CRUD が可能。企業 CRUD（admin のみ更新可）とは異なる。

### 案件作成フロー

```
[ユーザー] POST /api/projects { title, description, ... }
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. company_id チェック（null → 403「企業未所属」）
4. 企業ステータスチェック（companies テーブルから取得、active でなければ 403）
5. 入力バリデーション
6. DB INSERT（status='under_review', company_id=user.company_id, created_by_user_id=user.user_id）
7. レスポンス: 201 Created + 案件データ
```

**ステータスの初期値:**
task.md「案件作成API（ステータス: `under_review`）」および Req 4.8「本登録企業が投稿した案件も、ステータスは「審査中」となる」に基づき、
作成時のステータスは `under_review` とする。

> **注**: design.md の DB スキーマでは `status` のデフォルトが `'draft'` だが、
> task.md / Req 4.8 に従い API で明示的に `'under_review'` を設定する。
> `submitForReview()` メソッド（design.md）は、rejected → under_review の再提出フローで使用される想定。

### 案件一覧取得

```
GET /api/projects?status=under_review
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. company_id チェック（null → 403）
4. admin client で projects を SELECT（WHERE company_id = user.company_id）
5. オプション: status クエリパラメータでフィルタ
6. 並び順: created_at DESC（新しい順）
7. レスポンス: 200 OK + 案件配列
```

**スコープ**: 自社案件のみ返却。公開案件の横断検索はタスク 17 で実装する。

**フィルタ**: `status` クエリパラメータ（任意）。指定しない場合は全ステータスの自社案件を返却。
有効な値: `draft`, `under_review`, `published`, `rejected`, `closed`
無効な値が指定された場合は**無視**し、フィルタなし（全件返却）として扱う。400 エラーは返さない。

**ページネーション**: タスク 15 では実装しない。企業内案件数は限定的なため、全件返却で問題ない。
タスク 17（検索 API）でカーソルベースページネーションを実装する。

### 案件詳細取得

```
GET /api/projects/[id]
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. UUID 形式の事前検証（不正 → 404）
4. admin client で projects を SELECT
5. アクセス制御 + レスポンス:
   - 自社案件: 全フィールド返却（全ステータス）
   - 他社案件（status='published'）: 全フィールド返却
   - 他社案件（status≠'published'）: 404 Not Found
6. レスポンス: 200 OK + 案件データ
```

**他社案件の表示制限:**
published 以外の他社案件は 404 を返す。自社案件はどのステータスでも閲覧可能。

**企業未所属ユーザーの閲覧:**
`company_id` が null のユーザーでも、published 案件の詳細は閲覧可能。
Req 5.3「案件の詳細画面で全ての情報と投稿企業のプロフィールを確認できる」に基づく。
未所属ユーザーの場合、`isOwnProject` は常に false となり、published 案件のみ閲覧できる。

> **注**: Req 5.3「案件の詳細画面で全ての情報と投稿企業のプロフィールを確認できる」の
> 投稿企業プロフィールについては、フロントエンドが別途 GET /api/companies/[companyId] を呼び出す。
> タスク 17 で JOIN レスポンスが必要になれば拡張する。

### 案件更新

```
PATCH /api/projects/[id]
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. UUID 形式の事前検証（不正 → 404）
4. admin client で projects を SELECT（存在・所有権確認）
5. 自社案件チェック（company_id 不一致 → 403）
6. 企業ステータスチェック（suspended → 403）
7. 入力バリデーション
8. ステータスによる更新可否:
   - under_review: コンテンツ更新可能
   - rejected: コンテンツ更新可能 → ステータスを under_review に自動変更（再提出）
   - published: status='closed' への変更のみ可能（締切操作）。他フィールド同時送信は 400
   - closed: 更新不可（400）
9. 日付整合性チェック（部分更新時、既存レコードの値を参照）
10. DB UPDATE（条件付き: eq('status', currentStatus) で楽観的ロック）
11. レスポンス: 200 OK + 更新後の案件データ
```

**ステータス遷移ルール:**

| 現在のステータス | 許可される操作 |
|-----------------|---------------|
| under_review | コンテンツ更新（ステータス維持） |
| rejected | コンテンツ更新（ステータスを under_review に自動変更 = 再提出） |
| published | `{ status: 'closed' }` のみ（締切、Req 4.6）。他フィールドとの同時送信は 400 |
| closed | 更新不可（400 Bad Request） |

> **注**: published 案件のコンテンツ更新を禁止する理由:
> 運営による審査を通過済みのため、内容変更は再審査が必要。
> コンテンツ修正が必要な場合は、運営が差し戻し（rejected）→ ユーザーが編集・再提出のフローを経る。

**更新可能フィールド（コンテンツ更新時）:**
- `title` — 案件名
- `description` — 作業内容
- `requiredJobCategories` — 必要な職種
- `requiredHeadcount` — 必要人数
- `location` — 現場所在地
- `startDate` — 開始日
- `endDate` — 終了日
- `compensation` — 報酬条件
- `requiredQualifications` — 必要な資格
- `requiredExperienceYears` — 必要な経験年数

**更新不可フィールド:**
- `companyId` — 所属企業（変更不可）
- `createdByUserId` — 作成者（変更不可）
- `status` — ステータス（`'closed'` への遷移のみ例外。運営による変更はタスク 26）
- `rejectionReason` — 差し戻し理由（運営のみ設定 — タスク 26）

**不正フィールドの扱い:**
タスク 8 と同様、ホワイトリスト方式で許可フィールドのみ抽出し、未知フィールドはサイレントに無視する。

### 案件削除

```
DELETE /api/projects/[id]
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. UUID 形式の事前検証（不正 → 404）
4. admin client で projects を SELECT（存在・所有権確認）
5. 自社案件チェック（company_id 不一致 → 403）
6. 企業ステータスチェック（suspended → 403）
7. ステータスチェック:
   - under_review / rejected: 削除可能
   - published / closed: 削除不可（400 — 応募・マッチング関連データが紐づく可能性）
8. DB DELETE
9. レスポンス: 204 No Content
```

**削除可能なステータス:**
- `under_review`: 審査前なので安全に削除可能
- `rejected`: 差し戻し済みで公開されていないため安全

**削除不可のステータス:**
- `published`: 応募（applications）が紐づく可能性がある。削除ではなく「締切」（closed）で対応
- `closed`: 評価（reviews）やチャット履歴が紐づく可能性がある

> **注**: DB の外部キー制約（applications.project_id → projects.id）により、
> 応募が存在する案件の DELETE は DB エラーになる。ステータスチェックでこれを先に防ぐ。

### 入力バリデーション

```typescript
// 案件作成時の必須フィールド
interface CreateProjectInput {
  title: string                      // 必須、1〜200文字
  description: string                // 必須、1〜5000文字
  requiredJobCategories?: string[]   // 任意、各要素1〜100文字、最大20要素
  requiredHeadcount: number          // 必須、1以上の整数
  location: string                   // 必須、1〜500文字
  startDate: string                  // 必須、YYYY-MM-DD形式
  endDate: string                    // 必須、YYYY-MM-DD形式、startDate以降
  compensation: string               // 必須、1〜500文字
  requiredQualifications?: string[]  // 任意、各要素1〜100文字、最大20要素
  requiredExperienceYears?: number   // 任意、0以上の整数
}

// 案件更新時（全フィールド任意、最低1つ必須）
// status: 'closed' のみ特別扱い
interface UpdateProjectInput {
  title?: string
  description?: string
  requiredJobCategories?: string[]
  requiredHeadcount?: number
  location?: string
  startDate?: string
  endDate?: string
  compensation?: string
  requiredQualifications?: string[]
  requiredExperienceYears?: number | null
  status?: 'closed'  // published → closed への遷移のみ
}
```

バリデーションは API Route 内でインラインで実装する。
タスク 8 と同様、外部ライブラリ（zod 等）は現時点では導入しない。

**日付バリデーション:**
- `startDate` / `endDate` は `YYYY-MM-DD` 形式の文字列
- `endDate >= startDate` を検証（同日は許可）
- 過去日の制限は設けない（柔軟性のため。UI 層で制御可能）

**配列フィールドバリデーション:**
- `requiredJobCategories` / `requiredQualifications` は文字列配列
- 各要素が空文字でないこと
- 各要素が100文字以内
- 最大20要素（DoS 防止）
- 空配列 `[]` は許可する（「条件なし」を意味する）

### レスポンス形式

**単一案件レスポンス（POST / GET detail / PATCH）:**

```typescript
{
  project: {
    id: string
    companyId: string
    createdByUserId: string
    title: string
    description: string
    requiredJobCategories: string[]
    requiredHeadcount: number
    location: string
    startDate: string          // YYYY-MM-DD
    endDate: string            // YYYY-MM-DD
    compensation: string
    requiredQualifications: string[]
    requiredExperienceYears: number | null
    status: ProjectStatus
    rejectionReason: string | null
    createdAt: string          // ISO 8601
    updatedAt: string          // ISO 8601
  }
}
```

**一覧レスポンス（GET list）:**

```typescript
{
  projects: ProjectResponse[]
}
```

**エラー時:**

```typescript
{
  error: string  // エラーメッセージ
}
```

DB のスネークケースからキャメルケースへの変換は `projectRowToResponse()` ヘルパー関数で行う。

---

## 影響範囲

### 新規作成ファイル

| ファイル | 目的 |
|---------|------|
| `src/app/api/projects/route.ts` | POST /api/projects（案件作成）+ GET /api/projects（一覧取得） |
| `src/app/api/projects/[id]/route.ts` | GET（詳細取得）+ PATCH（更新）+ DELETE（削除） |
| `src/lib/projects/validation.ts` | 入力バリデーション関数 |
| `src/lib/projects/helpers.ts` | DB行→レスポンス変換（スネーク→キャメル）+ UUID検証 |

### 変更ファイル

なし。既存ファイルの変更は不要。

### テストファイル（新規作成）

| ファイル | 内容 |
|---------|------|
| `src/__tests__/unit/projects/validation.test.ts` | バリデーション関数の単体テスト |
| `src/__tests__/integration/projects/crud.test.ts` | 案件 CRUD API の統合テスト |

---

## 実装ステップ

### Step 1: バリデーション関数

`src/lib/projects/validation.ts`:
- `validateCreateProjectInput(body: unknown): CreateProjectInput | { error: string }` — 作成時バリデーション
- `validateUpdateProjectInput(body: unknown): UpdateProjectInput | { error: string }` — 更新時バリデーション

テスト: `src/__tests__/unit/projects/validation.test.ts`
- 正常な入力の通過
- 必須フィールド欠如でエラー
- 文字数制限超過でエラー
- 不正な型の入力でエラー
- 日付形式不正でエラー
- endDate < startDate でエラー
- 配列要素の制限（空文字、文字数、要素数）
- 更新時: 空オブジェクトでエラー（最低1フィールド必要）
- 更新時: status='closed' のみ許可（他の status 値は除去）
- 更新不可フィールドの除去

**検証**: テスト全通過。

**コミット可能ポイント**: Step 1 完了後

### Step 2: ヘルパー関数

`src/lib/projects/helpers.ts`:
- `projectRowToResponse(row)` — 全フィールド変換
- `isValidUUID(id: string): boolean` — UUID v4 形式の事前検証
- 型定義: `ProjectResponse`

```typescript
export interface ProjectResponse {
  id: string
  companyId: string
  createdByUserId: string
  title: string
  description: string
  requiredJobCategories: string[]
  requiredHeadcount: number
  location: string
  startDate: string
  endDate: string
  compensation: string
  requiredQualifications: string[]
  requiredExperienceYears: number | null
  status: string
  rejectionReason: string | null
  createdAt: string
  updatedAt: string
}

export function projectRowToResponse(row: Record<string, unknown>): ProjectResponse {
  return {
    id: row.id as string,
    companyId: row.company_id as string,
    createdByUserId: row.created_by_user_id as string,
    title: row.title as string,
    description: row.description as string,
    requiredJobCategories: (row.required_job_categories as string[]) ?? [],
    requiredHeadcount: row.required_headcount as number,
    location: row.location as string,
    startDate: row.start_date as string,
    endDate: row.end_date as string,
    compensation: row.compensation as string,
    requiredQualifications: (row.required_qualifications as string[]) ?? [],
    requiredExperienceYears: row.required_experience_years as number | null,
    status: row.status as string,
    rejectionReason: row.rejection_reason as string | null,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  }
}
```

**検証**: 型チェック通過。

### Step 3: POST /api/projects + GET /api/projects 実装

`src/app/api/projects/route.ts`:

**POST（案件作成）:**

```typescript
export async function POST(request: NextRequest) {
  // 1. 認証チェック
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }

  // 2. 企業所属チェック
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  // 3. 企業ステータスチェック（active のみ投稿可能）
  const supabase = createAdminClient()
  const { data: company, error: companyError } = await supabase
    .from('companies')
    .select('status')
    .eq('id', user.company_id)
    .single()

  if (companyError || !company) {
    console.error('Company fetch failed:', companyError)
    return NextResponse.json({ error: 'Failed to verify company status' }, { status: 500 })
  }
  if (company.status !== 'active') {
    return NextResponse.json({ error: 'Active company registration required' }, { status: 403 })
  }

  // 4. 入力バリデーション
  const body = await request.json()
  const validated = validateCreateProjectInput(body)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  // 5. DB INSERT
  const { data: project, error } = await supabase
    .from('projects')
    .insert({
      company_id: user.company_id,
      created_by_user_id: user.user_id,
      title: validated.title,
      description: validated.description,
      required_job_categories: validated.requiredJobCategories ?? [],
      required_headcount: validated.requiredHeadcount,
      location: validated.location,
      start_date: validated.startDate,
      end_date: validated.endDate,
      compensation: validated.compensation,
      required_qualifications: validated.requiredQualifications ?? [],
      required_experience_years: validated.requiredExperienceYears ?? null,
      status: 'under_review',
    })
    .select()
    .single()

  if (error || !project) {
    console.error('Project creation failed:', error)
    return NextResponse.json({ error: 'Failed to create project' }, { status: 500 })
  }

  return NextResponse.json({ project: projectRowToResponse(project) }, { status: 201 })
}
```

**GET（自社案件一覧）:**

```typescript
export async function GET(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  const supabase = createAdminClient()
  let query = supabase
    .from('projects')
    .select('*')
    .eq('company_id', user.company_id)
    .order('created_at', { ascending: false })

  // オプション: status フィルタ
  const { searchParams } = request.nextUrl
  const statusFilter = searchParams.get('status')
  const validStatuses = ['draft', 'under_review', 'published', 'rejected', 'closed']
  if (statusFilter && validStatuses.includes(statusFilter)) {
    query = query.eq('status', statusFilter)
  }

  const { data: projects, error } = await query

  if (error) {
    console.error('Projects fetch failed:', error)
    return NextResponse.json({ error: 'Failed to fetch projects' }, { status: 500 })
  }

  return NextResponse.json({
    projects: (projects ?? []).map(projectRowToResponse)
  })
}
```

**検証**: 手動テスト（Supabase ローカル環境）。

**コミット可能ポイント**: `feat: implement project creation and listing APIs`

### Step 4: GET /api/projects/[id] 実装

`src/app/api/projects/[id]/route.ts`:

```typescript
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }

  const { id } = await params

  // UUID 形式の事前検証
  if (!isValidUUID(id)) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  const supabase = createAdminClient()
  const { data: project, error } = await supabase
    .from('projects')
    .select('*')
    .eq('id', id)
    .single()

  if (error || !project) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  // アクセス制御: 自社案件 or published のみ
  // company_id が null のユーザーでも published 案件は閲覧可能
  const isOwnProject = user.company_id != null && user.company_id === project.company_id
  if (!isOwnProject && project.status !== 'published') {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  return NextResponse.json({ project: projectRowToResponse(project) })
}
```

**検証**: 自社（全ステータス閲覧可）/ 他社 published（閲覧可）/ 他社 non-published（404）の3パターン確認。

### Step 5: PATCH /api/projects/[id] 実装

同ファイル `src/app/api/projects/[id]/route.ts` に追加:

```typescript
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }

  const { id } = await params

  // UUID 形式の事前検証
  if (!isValidUUID(id)) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  const supabase = createAdminClient()

  // 案件取得・所有権確認
  const { data: existing, error: fetchError } = await supabase
    .from('projects')
    .select('*')
    .eq('id', id)
    .single()

  if (fetchError || !existing) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }
  if (existing.company_id !== user.company_id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // 企業ステータスチェック（suspended の場合は更新不可）
  const { data: company } = await supabase
    .from('companies')
    .select('status')
    .eq('id', user.company_id)
    .single()

  if (!company || company.status === 'suspended') {
    return NextResponse.json({ error: 'Company is suspended' }, { status: 403 })
  }

  // 入力バリデーション
  const body = await request.json()
  const validated = validateUpdateProjectInput(body)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  // ステータスによる更新制御
  const currentStatus = existing.status

  // 締切操作（published → closed）
  if (validated.status === 'closed') {
    // status='closed' と他フィールドの同時送信は拒否
    const contentFields = Object.keys(validated).filter(k => k !== 'status')
    if (contentFields.length > 0) {
      return NextResponse.json(
        { error: 'Cannot update content and close at the same time' },
        { status: 400 }
      )
    }
    if (currentStatus !== 'published') {
      return NextResponse.json(
        { error: 'Only published projects can be closed' },
        { status: 400 }
      )
    }
    // 条件付き更新（楽観的ロック: ステータスが変わっていないことを確認）
    const { data: updated, error: updateError } = await supabase
      .from('projects')
      .update({ status: 'closed' })
      .eq('id', id)
      .eq('status', 'published')  // 楽観的ロック
      .select()
      .single()

    if (updateError || !updated) {
      console.error('Project close failed:', updateError)
      return NextResponse.json({ error: 'Failed to close project' }, { status: 500 })
    }
    return NextResponse.json({ project: projectRowToResponse(updated) })
  }

  // コンテンツ更新（under_review / rejected のみ）
  if (currentStatus === 'published' || currentStatus === 'closed') {
    return NextResponse.json(
      { error: `Cannot update content of ${currentStatus} project` },
      { status: 400 }
    )
  }

  // DB 更新データ構築（許可フィールドのみ）
  const updateData: Record<string, unknown> = {}
  if (validated.title !== undefined) updateData.title = validated.title
  if (validated.description !== undefined) updateData.description = validated.description
  if (validated.requiredJobCategories !== undefined)
    updateData.required_job_categories = validated.requiredJobCategories
  if (validated.requiredHeadcount !== undefined)
    updateData.required_headcount = validated.requiredHeadcount
  if (validated.location !== undefined) updateData.location = validated.location
  if (validated.startDate !== undefined) updateData.start_date = validated.startDate
  if (validated.endDate !== undefined) updateData.end_date = validated.endDate
  if (validated.compensation !== undefined) updateData.compensation = validated.compensation
  if (validated.requiredQualifications !== undefined)
    updateData.required_qualifications = validated.requiredQualifications
  if (validated.requiredExperienceYears !== undefined)
    updateData.required_experience_years = validated.requiredExperienceYears

  // 日付整合性チェック（部分更新時）
  const effectiveStartDate = (updateData.start_date as string) ?? existing.start_date
  const effectiveEndDate = (updateData.end_date as string) ?? existing.end_date
  if (effectiveEndDate < effectiveStartDate) {
    return NextResponse.json(
      { error: 'endDate must be on or after startDate' },
      { status: 400 }
    )
  }

  // rejected → under_review（再提出）
  if (currentStatus === 'rejected') {
    updateData.status = 'under_review'
    updateData.rejection_reason = null  // 差し戻し理由をクリア
  }

  // 条件付き更新（楽観的ロック）
  const { data: updated, error: updateError } = await supabase
    .from('projects')
    .update(updateData)
    .eq('id', id)
    .eq('status', currentStatus)  // 楽観的ロック
    .select()
    .single()

  if (updateError || !updated) {
    console.error('Project update failed:', updateError)
    return NextResponse.json({ error: 'Failed to update project (status may have changed)' }, { status: 500 })
  }

  return NextResponse.json({ project: projectRowToResponse(updated) })
}
```

**検証**: 各ステータスからの更新パターンを確認。suspended 企業の拒否、closed+他フィールド同時送信の拒否、楽観的ロックの動作を確認。

### Step 6: DELETE /api/projects/[id] 実装

同ファイル `src/app/api/projects/[id]/route.ts` に追加:

```typescript
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }

  const { id } = await params

  // UUID 形式の事前検証
  if (!isValidUUID(id)) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  const supabase = createAdminClient()

  // 案件取得・所有権確認
  const { data: existing, error: fetchError } = await supabase
    .from('projects')
    .select('id, company_id, status')
    .eq('id', id)
    .single()

  if (fetchError || !existing) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }
  if (existing.company_id !== user.company_id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // 企業ステータスチェック（suspended の場合は削除不可）
  const { data: company } = await supabase
    .from('companies')
    .select('status')
    .eq('id', user.company_id)
    .single()

  if (!company || company.status === 'suspended') {
    return NextResponse.json({ error: 'Company is suspended' }, { status: 403 })
  }

  // ステータスチェック（published/closed は削除不可）
  if (existing.status === 'published' || existing.status === 'closed') {
    return NextResponse.json(
      { error: 'Published or closed projects cannot be deleted. Close the project instead.' },
      { status: 400 }
    )
  }

  // DB DELETE
  const { error: deleteError } = await supabase
    .from('projects')
    .delete()
    .eq('id', id)

  if (deleteError) {
    console.error('Project deletion failed:', deleteError)
    return NextResponse.json({ error: 'Failed to delete project' }, { status: 500 })
  }

  return new NextResponse(null, { status: 204 })
}
```

**検証**: under_review/rejected で削除成功、published/closed で 400 確認。

**コミット可能ポイント**: `feat: implement project detail, update, and delete APIs`

### Step 7: 統合テスト

`src/__tests__/integration/projects/crud.test.ts`:

| テスト | 検証内容 |
|--------|---------|
| 案件作成: 正常系 | 案件レコード作成、status=under_review、company_id/created_by_user_id 紐付け |
| 案件作成: SMS 未認証 | 403 Forbidden |
| 案件作成: 企業未所属 | 403 Forbidden |
| 案件作成: 仮登録企業 | 403 Forbidden（Req 4.7） |
| 案件作成: suspended 企業 | 403 Forbidden |
| 案件作成: バリデーションエラー | 400 Bad Request（必須フィールド欠如、文字数超過、日付不正） |
| 案件一覧: 正常系 | 自社案件のみ返却、created_at DESC 順 |
| 案件一覧: status フィルタ | 指定ステータスの案件のみ返却 |
| 案件一覧: 企業未所属 | 403 Forbidden |
| 案件詳細: 自社案件 | 200 OK + 全フィールド（全ステータスで閲覧可） |
| 案件詳細: 他社 published | 200 OK + 全フィールド |
| 案件詳細: 他社 non-published | 404 Not Found |
| 案件詳細: 存在しない ID | 404 Not Found |
| 案件詳細: 不正な UUID 形式 | 404 Not Found |
| 案件更新: under_review コンテンツ更新 | 200 OK + 更新反映 |
| 案件更新: rejected → under_review 再提出 | ステータスが under_review に変更、rejection_reason がクリア |
| 案件更新: published → closed 締切 | ステータスが closed に変更 |
| 案件更新: closed + 他フィールド同時送信 | 400 Bad Request |
| 案件更新: suspended 企業 | 403 Forbidden |
| 案件更新: published コンテンツ更新 | 400 Bad Request |
| 案件更新: closed 更新不可 | 400 Bad Request |
| 案件更新: 他社案件 | 403 Forbidden |
| 案件更新: バリデーションエラー | 400 Bad Request |
| 案件更新: 不正フィールド除去 | companyId 等の更新不可フィールドが無視されること |
| 案件削除: under_review | 204 No Content |
| 案件削除: rejected | 204 No Content |
| 案件削除: published | 400 Bad Request |
| 案件削除: closed | 400 Bad Request |
| 案件削除: 他社案件 | 403 Forbidden |
| 案件削除: suspended 企業 | 403 Forbidden |
| UUID 形式不正: GET/PATCH/DELETE | 404 Not Found |
| 日付整合性: endDate のみ更新で startDate より前 | 400 Bad Request |
| 空配列更新: requiredJobCategories=[] | 200 OK（条件なしとして許可） |

**検証**: 全テスト通過。

**コミット可能ポイント**: `test: add project CRUD API integration tests`

### Step 8: 最終検証

```bash
npm run lint         # lint エラーなし
npm run type-check   # 型エラーなし
npm test             # 全テスト通過
npm run build        # ビルド成功
```

**最終コミット**: `feat: implement project CRUD API`

---

## エラーハンドリング

| エラーケース | HTTP ステータス | 対応 |
|-------------|----------------|------|
| 未認証 | 401 Unauthorized | `getCurrentUser()` が null |
| SMS 未認証 | 403 Forbidden | `phone_verified = false` |
| 企業未所属 | 403 Forbidden | `company_id = null` |
| 企業が仮登録（作成時） | 403 Forbidden | `company.status !== 'active'` |
| 企業が停止中（更新・削除時） | 403 Forbidden | `company.status === 'suspended'` |
| 他社案件の更新・削除 | 403 Forbidden | `company_id` 不一致 |
| 入力バリデーションエラー | 400 Bad Request | 具体的なエラーメッセージを返す |
| ステータス不正（更新・削除時） | 400 Bad Request | 許可されないステータス遷移 |
| closed + 他フィールド同時送信 | 400 Bad Request | `status='closed'` と他フィールドの混在を拒否 |
| 案件が見つからない | 404 Not Found | DB で見つからない or アクセス不可 |
| UUID 形式不正 | 404 Not Found | `isValidUUID()` で事前検証し 404 を返す |
| 更新競合（楽観的ロック失敗） | 500 Internal Server Error | `eq('status', currentStatus)` で 0 行更新 → エラー |
| DB エラー | 500 Internal Server Error | ログ出力（エラー詳細 + user_id） |
| 企業情報取得失敗（作成時） | 500 Internal Server Error | companies テーブルへのクエリ失敗 |

**ログ方針**: タスク 8 と同様。エラーログには user_id と操作種別を含めるが、リクエストボディ全体は含めない。

---

## セキュリティ考慮事項

1. **認証・認可**: 全エンドポイントで JWT 検証。更新・削除は自社案件のみ
2. **企業ステータスチェック**: 仮登録企業の投稿ブロック（Req 4.7）、停止企業の更新・削除ブロック
3. **入力バリデーション**: 文字数制限、型チェック、日付形式・整合性、配列要素数制限
4. **更新可能フィールドの制限**: ホワイトリスト方式で許可フィールドのみ受け入れ（status, companyId 等の変更を防止）
5. **ステータス遷移制御**: published 案件のコンテンツ更新防止、closed 案件の更新防止、closed+他フィールド同時送信の拒否
6. **楽観的ロック**: UPDATE 時に `eq('status', currentStatus)` で競合を検出
7. **削除制約**: published/closed 案件の削除防止（関連データ保護）
8. **phone_verified 必須**: 全 API エンドポイントで SMS 認証完了をチェック
9. **UUID 形式の事前検証**: `isValidUUID()` で DB クエリ前に不正な形式を 404 に変換（情報漏洩防止・DB 負荷軽減）

---

## テスト計画

### 単体テスト（Vitest）

| テスト | 検証内容 |
|--------|---------|
| 作成バリデーション | 必須フィールド、文字数制限、型チェック、日付形式、日付順序 |
| 更新バリデーション | 任意フィールド、空オブジェクト拒否、status='closed' 許可、不正フィールド除去 |
| 配列バリデーション | 空文字要素拒否、文字数制限、要素数上限 |
| ヘルパー: snake→camel 変換 | 全フィールドの正確な変換、null / 空配列のハンドリング |

### 統合テスト（Vitest + Supabase ローカル）

Step 7 の表を参照。

### 手動検証（開発環境）

1. LINE ログイン → SMS 認証 → 企業作成 → POST /api/projects で案件作成
2. GET /api/projects で自社案件一覧取得
3. GET /api/projects/[id] で案件詳細取得
4. PATCH /api/projects/[id] で案件タイトル変更 — 反映確認
5. PATCH /api/projects/[id] で published 案件を closed に — ステータス変更確認
6. DELETE /api/projects/[id] で under_review 案件を削除 — 204 確認
7. 別企業ユーザーで自社以外の案件に対する操作 — 403/404 確認
8. 仮登録企業ユーザーで案件作成 — 403 確認

---

## リスクとロールバック

| リスク | 軽減策 |
|--------|--------|
| 企業ステータスの JWT キャッシュとの不整合 | 作成時に毎回 companies テーブルから最新ステータスを取得。JWT の company_id は所属確認のみに使用。クエリ時点でのステータスが権威的 |
| 日付バリデーションの地域差 | YYYY-MM-DD 形式で統一。タイムゾーンは考慮しない（日付型は DATE） |
| 配列フィールドの DB 型不一致 | Supabase は TEXT[] をネイティブサポート。空配列のデフォルト値も設定済み |
| published 案件の誤削除 | ステータスチェックで防止 + DB 外部キー制約で二重防御 |
| rejected 更新時の自動再提出が意図しない | ユーザーに明示的な UI を提供（タスク 16）。API レベルでは PATCH = 再提出として扱う |
| 更新競合（TOCTOU） | 楽観的ロック `eq('status', currentStatus)` で防止。ステータスが取得後に変更されていれば UPDATE が 0 行 → 500 エラー |
| 企業ステータス境界条件 | provisional → active 移行直前/直後で作成可否が揺れるが、クエリ時点のステータスを採用する方針で一貫性を保つ |

**ロールバック**: 個別コミットのため `git revert` で戻せる。新規テーブル/マイグレーションは不要なため、DB ロールバックも不要。

---

## 見送った案

### 案 A: RPC 関数で案件作成をアトミックに行う

タスク 8 の企業作成では RPC 関数（create_company_and_assign_admin）を使用したが、
案件作成は単一テーブルへの INSERT のみであり、複数テーブルにまたがる操作がないため不要。

### 案 B: 下書き（draft）ステータスでの作成をサポートする

design.md の DB スキーマでは status のデフォルトが 'draft' だが、
task.md および Req 4.8 に従い under_review で作成する。
下書き保存が必要になった場合は、タスク 16（UI）で対応する。

### 案 C: published 案件のコンテンツ更新を許可し、再審査に回す

published → under_review の自動遷移を検討したが、
運営承認済みの内容を変更するフローは複雑化を招くため見送り。
コンテンツ修正が必要な場合は、運営が差し戻し → ユーザーが編集・再提出のフロー。

### 案 D: ページネーションを実装する

企業内案件一覧にカーソルベースページネーションを実装する案。
企業あたりの案件数は限定的であり、タスク 17（検索 API）でページネーションを実装するため見送り。

### 案 E: 案件詳細に投稿企業プロフィールを JOIN して返す

レスポンスに企業情報を埋め込む案。
フロントエンドが GET /api/companies/[companyId] を別途呼び出すことで対応可能。
タスク 17 で必要に応じ JOIN レスポンスに拡張する。

---

## 未決事項

なし（レビュー指摘により全て解決済み）。

### 解決済みの未決事項

1. **endDate の日付検証**: → **解決**: PATCH 擬似コードに日付整合性チェックを追加。部分更新時は既存レコードの値を参照して `effectiveEndDate >= effectiveStartDate` を検証する。
2. **配列フィールドの部分更新**: PATCH で `requiredJobCategories` を送った場合、既存配列を**上書きする**（マージではない）。クライアントは常に完全な配列を送信する必要がある。空配列 `[]` は「条件なし」として許可。

---

## Codex レビュー結果（2026-03-13）

### 初回レビュー: NEEDS WORK

**指摘事項と対応:**

| # | 指摘 | 対応 |
|---|------|------|
| 1 | 企業ステータス `suspended` の扱いが未定義 | PATCH / DELETE に suspended チェックを追加。GET は閲覧許可。アクセス制御表に明文化 |
| 2 | PATCH の endDate 単独更新時に既存 startDate との整合性チェックが未解決 | PATCH 擬似コードに日付整合性チェック（effectiveEndDate >= effectiveStartDate）を追加 |
| 3 | UUID 形式不正のハンドリングが暗黙的 | `isValidUUID()` ヘルパーを追加。GET/PATCH/DELETE の冒頭で事前検証し 404 を返す |
| 4 | 企業ステータス取得失敗時の分岐が擬似コードに未反映 | POST の擬似コードに `companyError` のエラーハンドリングを追加（500 返却） |
| 5 | `status='closed'` と他フィールドの同時送信の挙動が曖昧 | 400 で拒否する方針を明文化。PATCH 擬似コードに実装 |
| 6 | status クエリの無効値の扱いが曖昧 | 「無効値は無視（フィルタなし扱い）」を明文化 |
| 7 | 企業未所属ユーザーの GET detail の可否が曖昧 | published 案件は企業未所属でも閲覧可能とする方針を明文化（Req 5.3） |
| 8 | 更新競合（TOCTOU）の対処が未定義 | 楽観的ロック `eq('status', currentStatus)` を PATCH 擬似コードに追加 |
| 9 | 空配列更新の許可/拒否が未明文化 | 空配列 `[]` は「条件なし」として許可する方針を明文化 |
| 10 | 企業ステータス境界条件 | クエリ時点のステータスを採用する旨をリスク表に追加 |

---

## 実装 PR

_（実装後に記載）_
