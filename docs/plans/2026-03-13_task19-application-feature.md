# Task 19: 応募機能実装 Plan

**日付:** 2026-03-13
**タグ:** application, matching, api, ui
**ステータス:** Draft（codex レビュー指摘反映済み）

---

## 背景 / 目的

建設円陣アプリのマッチング基盤として、案件への応募機能を実装する。
企業として案件に応募し、対応可能なユーザー（社員）を指定できるようにする。
本登録（active）企業のみが応募可能で、仮登録（provisional）企業はブロックされる。

本 Plan は task.md のタスク 19（応募機能実装）をカバーする。

> **注**: task.md の `[x]` マークは計画テンプレートの形式であり、実装完了を意味しない。

## 非ゴール（今回やらないこと）

- 応募一覧取得（案件投稿企業向け）（タスク 20）
- 応募の承認・見送り（タスク 20）
- マッチング成立処理・チャットルーム自動作成（タスク 20）
- マッチング成立時の連絡先開示（タスク 20）
- 通知送信（新規応募通知 — タスク 22/23 で実装）
- 応募の取り消し・撤回機能（要件に記載なし）

## 関連する過去 plan

- [2026-03-12_phase1-foundation.md](./2026-03-12_phase1-foundation.md)
  - DB スキーマ・RLS ポリシー・Supabase クライアント設定済み
  - applications テーブル・UNIQUE 制約・updated_at トリガー作成済み
  - インデックス `idx_applications_project_id` 作成済み
- [2026-03-12_line-login.md](./2026-03-12_line-login.md)
  - JWT セッション管理実装済み（jose ライブラリ）
  - `getCurrentUser()` ヘルパー実装済み
- [2026-03-13_task8-company-crud-api.md](./2026-03-13_task8-company-crud-api.md)
  - 企業 CRUD API の統一パターン確立（認証・認可・レスポンス変換）
  - `getCurrentUser()` + `phone_verified` チェックの統一パターン
  - `createAdminClient()` 使用方針確立
- [2026-03-13_task15-project-crud-api.md](./2026-03-13_task15-project-crud-api.md)
  - 案件 CRUD API の設計パターン
  - 案件詳細取得のアクセス制御（自社=全ステータス、他社=published のみ）

## 前提条件・制約

- requirements.md / design.md からの逸脱禁止
- DB スキーマは design.md 準拠で作成済み（applications テーブル）
- API Routes は `getCurrentUser()` で認証を行う（タスク 8 で確立済み）
- DB 操作は `createAdminClient()`（service_role）を使用（RLS バイパス）
  - 理由: 応募時に企業ステータスチェック・案件ステータスチェック・ユーザー所属検証が必要で、
    複数テーブルにまたがるアプリケーション層の検証ロジックが必要なため
- 全 API エンドポイントで `phone_verified` チェックを必須とする（Req 1 AC4 準拠）
- **依存タスク**: タスク 15（案件 CRUD API）・タスク 17（案件詳細画面）が実装済みであること
  - 案件詳細画面（GET /api/projects/[id] と UI）に「応募する」ボタンを追加する

---

## 設計方針

### API エンドポイント一覧

| メソッド | パス | 目的 | 認証要件 |
|---------|------|------|---------|
| POST | `/api/applications` | 案件への応募（企業として） | 認証済み + SMS認証済み + 企業所属 + 企業 active |
| GET | `/api/projects/[id]/application` | 自社の応募状態確認 | 認証済み + SMS認証済み + 企業所属 |

### 認証・認可パターン

タスク 8 / 15 で確立した統一パターンを踏襲する。

```typescript
// API Route 内の統一パターン（全エンドポイント共通）
const user = await getCurrentUser()  // JWTPayload | null
if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
if (!user.phone_verified) return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
```

**応募固有のアクセス制御:**

| 操作 | 必要条件 | 根拠 |
|------|---------|------|
| 応募（POST） | 企業所属 + 企業 active + 案件 published + 自社案件でない | Req 2.13「仮登録状態では応募はできない」、Req 7.1 |
| 応募状態確認（GET） | 企業所属 + 案件が存在 | UI で応募済みかどうかを判定するため |

### 応募フロー

```
[ユーザー] POST /api/applications { projectId, assignedUserIds }
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. company_id チェック（null → 403「企業未所属」）
4. 企業ステータスチェック（companies テーブルから取得、active でなければ 403）
5. 案件存在チェック（projects テーブルから取得、not found → 404）
6. 案件ステータスチェック（published でなければ 400「応募できない案件」）
7. 自社案件チェック（project.company_id === user.company_id → 400「自社案件に応募不可」）
8. assignedUserIds バリデーション:
   a. 非空配列チェック（空 → 400）
   b. 全 UUID が有効な形式か
   c. 全ユーザーが自社所属か（users テーブルで確認）
9. 重複応募チェック（UNIQUE 制約で DB レベル防御 + アプリ層で事前チェック）
10. DB INSERT（status='pending'）
11. レスポンス: 201 Created + 応募データ
```

### 応募状態確認フロー

```
GET /api/projects/[id]/application
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. company_id チェック（null → 403）
4. 案件存在チェック（UUID 形式の事前検証含む）
5. admin client で applications を SELECT
   (WHERE project_id = id AND applicant_company_id = user.company_id)
6. 応募あり → 200 OK + 応募データ
7. 応募なし → 200 OK + { application: null }
```

**設計判断: 応募なしで 404 ではなく 200 + null を返す理由:**
- フロントエンドで「応募済みかどうか」を判定する用途
- 404 はリソースの不存在を意味し、「まだ応募していない」という正常な状態と区別がつかない
- 200 + null なら、フロントエンドは `if (data.application)` で分岐できる

### 入力バリデーション

```typescript
interface CreateApplicationInput {
  projectId: string      // 必須、UUID 形式
  assignedUserIds: string[] // 必須、非空配列、各要素 UUID 形式、最大50要素
}
```

バリデーションは API Route 内でインラインで実装する（タスク 8/15 と同様）。

**assignedUserIds の検証:**
- 空配列は拒否（最低 1 名の指定が必要 — Req 7.1「応募時に対応可能なユーザーを指定」）
- 最大 50 要素（DoS 防止）
- 全要素が有効な UUID 形式であること
- 全ユーザーが applicant_company_id に所属していること（users テーブルで確認）
- 重複 UUID は自動除去（エラーにはしない）

**自社案件への応募禁止:**
Req 7.1「企業として案件に応募でき」は他社の案件への応募を想定。
自社案件に応募することは論理的に不正なため、400 で拒否する。

### レスポンス形式

**応募作成（POST）/ 応募状態確認（GET）:**

```typescript
{
  application: {
    id: string
    projectId: string
    applicantCompanyId: string
    assignedUserIds: string[]
    status: ApplicationStatus  // 'pending'
    createdAt: string          // ISO 8601
    updatedAt: string          // ISO 8601
  } | null  // GET の場合、応募なしなら null
}
```

**エラー時:**

```typescript
{
  error: string  // エラーメッセージ
}
```

DB のスネークケースからキャメルケースへの変換は `applicationRowToResponse()` ヘルパー関数で行う。

### UI 設計

#### 案件詳細画面への応募ボタン追加

案件詳細画面（タスク 17 で実装済みの想定）に以下を追加する。

**表示条件の分岐:**

| 条件 | 表示 |
|------|------|
| 自社案件 | ボタン非表示（自社案件管理 UI を表示） |
| 他社案件 + 企業未所属 | ボタン非表示 or 「企業に所属してください」メッセージ |
| 他社案件 + 企業 provisional | 「本登録が必要です」メッセージ（ボタン非活性） |
| 他社案件 + 企業 active + 応募済み | 「応募済み」バッジ（ステータス表示） |
| 他社案件 + 企業 active + 未応募 | 「応募する」ボタン（アクティブ） |
| 案件ステータス ≠ published | ボタン非表示（到達しないはず） |

**応募モーダル:**

「応募する」ボタンクリックで表示されるモーダル:

1. **タイトル**: 「この案件に応募する」
2. **対応ユーザー選択**: 自社所属ユーザーのチェックリスト
   - ユーザー名・職種・資格を表示
   - 最低 1 名の選択が必須
3. **応募ボタン**: 「応募を送信する」
4. **キャンセルボタン**: モーダルを閉じる

**自社ユーザー一覧の取得:**
応募モーダルでユーザーを選択するため、自社所属ユーザーの一覧が必要。
タスク 11（ユーザー招待・権限管理）で GET /api/companies/[id]/members が実装される想定。
未実装の場合、本タスクで最小限の GET エンドポイントを追加する。

→ **方針**: `GET /api/companies/[companyId]/members` が存在しない場合、
  POST /api/applications のレスポンスには不要だが、UI のユーザー選択に必要なため、
  本タスクでは `/api/companies/me/members` を最小限で追加する（id, displayName, jobCategory, qualifications のみ返却）。

**応募成功後の表示:**
- モーダルを閉じる
- ボタンを「応募済み（審査中）」に変更
- トーストまたはインラインメッセージで「応募しました」を表示

---

## 影響範囲

### 新規作成ファイル

| ファイル | 目的 |
|---------|------|
| `src/app/api/applications/route.ts` | POST /api/applications（応募作成） |
| `src/app/api/projects/[id]/application/route.ts` | GET /api/projects/[id]/application（応募状態確認） |
| `src/app/api/companies/me/members/route.ts` | GET /api/companies/me/members（自社ユーザー一覧 — UI用） |
| `src/lib/applications/validation.ts` | 入力バリデーション関数 |
| `src/lib/applications/helpers.ts` | DB行→レスポンス変換（スネーク→キャメル） |
| `src/components/applications/ApplyButton.tsx` | 応募ボタンコンポーネント |
| `src/components/applications/ApplyModal.tsx` | 応募モーダルコンポーネント（ユーザー選択 UI） |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/app/(protected)/projects/[id]/page.tsx` | 案件詳細画面に ApplyButton を追加 |

### テストファイル（新規作成）

| ファイル | 内容 |
|---------|------|
| `src/__tests__/unit/applications/validation.test.ts` | バリデーション関数の単体テスト |
| `src/__tests__/integration/applications/apply.test.ts` | 応募 API の統合テスト |

---

## 実装ステップ

### Step 1: バリデーション関数

`src/lib/applications/validation.ts`:
- `validateCreateApplicationInput(body: unknown): CreateApplicationInput | { error: string }`

```typescript
export interface CreateApplicationInput {
  projectId: string
  assignedUserIds: string[]
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function validateCreateApplicationInput(
  body: unknown
): CreateApplicationInput | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body is required' }
  }

  const { projectId, assignedUserIds } = body as Record<string, unknown>

  // projectId
  if (!projectId || typeof projectId !== 'string') {
    return { error: 'projectId is required' }
  }
  if (!UUID_REGEX.test(projectId)) {
    return { error: 'projectId must be a valid UUID' }
  }

  // assignedUserIds
  if (!Array.isArray(assignedUserIds) || assignedUserIds.length === 0) {
    return { error: 'assignedUserIds must be a non-empty array' }
  }
  if (assignedUserIds.length > 50) {
    return { error: 'assignedUserIds must not exceed 50 elements' }
  }
  for (const uid of assignedUserIds) {
    if (typeof uid !== 'string' || !UUID_REGEX.test(uid)) {
      return { error: 'Each assignedUserIds element must be a valid UUID' }
    }
  }

  // 重複除去
  const uniqueUserIds = [...new Set(assignedUserIds)]

  return {
    projectId,
    assignedUserIds: uniqueUserIds,
  }
}
```

テスト: `src/__tests__/unit/applications/validation.test.ts`
- 正常な入力の通過
- projectId 欠如でエラー
- projectId が UUID 形式でない場合エラー
- assignedUserIds 欠如・空配列でエラー
- assignedUserIds 要素が UUID 形式でない場合エラー
- assignedUserIds が 50 超でエラー
- 重複 UUID の自動除去

**検証**: テスト全通過。

**コミット可能ポイント**: Step 1 完了後

### Step 2: ヘルパー関数

`src/lib/applications/helpers.ts`:
- `applicationRowToResponse(row)` — 全フィールド変換
- 型定義: `ApplicationResponse`

```typescript
export interface ApplicationResponse {
  id: string
  projectId: string
  applicantCompanyId: string
  assignedUserIds: string[]
  status: string
  createdAt: string
  updatedAt: string
}

export function applicationRowToResponse(
  row: Record<string, unknown>
): ApplicationResponse {
  return {
    id: row.id as string,
    projectId: row.project_id as string,
    applicantCompanyId: row.applicant_company_id as string,
    assignedUserIds: (row.assigned_user_ids as string[]) ?? [],
    status: row.status as string,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  }
}
```

**検証**: 型チェック通過。

### Step 3: POST /api/applications 実装

`src/app/api/applications/route.ts`:

```typescript
import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { validateCreateApplicationInput } from '@/lib/applications/validation'
import { applicationRowToResponse } from '@/lib/applications/helpers'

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

  // 3. 企業ステータスチェック（active のみ応募可能）
  const supabase = createAdminClient()
  const { data: company } = await supabase
    .from('companies')
    .select('status')
    .eq('id', user.company_id)
    .single()

  if (!company || company.status !== 'active') {
    return NextResponse.json(
      { error: 'Active company registration required' },
      { status: 403 }
    )
  }

  // 4. 入力バリデーション
  const body = await request.json()
  const validated = validateCreateApplicationInput(body)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  // 5. 案件存在・ステータスチェック
  const { data: project } = await supabase
    .from('projects')
    .select('id, company_id, status')
    .eq('id', validated.projectId)
    .single()

  if (!project) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }
  if (project.status !== 'published') {
    return NextResponse.json(
      { error: 'Cannot apply to a project that is not published' },
      { status: 400 }
    )
  }

  // 6. 自社案件チェック
  if (project.company_id === user.company_id) {
    return NextResponse.json(
      { error: 'Cannot apply to your own project' },
      { status: 400 }
    )
  }

  // 7. assignedUserIds が自社所属か確認
  const { data: companyUsers } = await supabase
    .from('users')
    .select('id')
    .eq('company_id', user.company_id)
    .in('id', validated.assignedUserIds)

  const foundUserIds = new Set((companyUsers ?? []).map((u) => u.id))
  const invalidUserIds = validated.assignedUserIds.filter((uid) => !foundUserIds.has(uid))
  if (invalidUserIds.length > 0) {
    return NextResponse.json(
      { error: 'Some assigned users do not belong to your company' },
      { status: 400 }
    )
  }

  // 8. 重複応募チェック（アプリ層、DB UNIQUE 制約の手前でフレンドリーなエラーを返す）
  const { data: existingApplication } = await supabase
    .from('applications')
    .select('id')
    .eq('project_id', validated.projectId)
    .eq('applicant_company_id', user.company_id)
    .maybeSingle()

  if (existingApplication) {
    return NextResponse.json(
      { error: 'Already applied to this project' },
      { status: 409 }
    )
  }

  // 9. DB INSERT
  const { data: application, error: insertError } = await supabase
    .from('applications')
    .insert({
      project_id: validated.projectId,
      applicant_company_id: user.company_id,
      assigned_user_ids: validated.assignedUserIds,
      status: 'pending',
    })
    .select()
    .single()

  if (insertError || !application) {
    // UNIQUE 制約違反のフォールバック（レースコンディション対策）
    if (insertError?.code === '23505') {
      return NextResponse.json(
        { error: 'Already applied to this project' },
        { status: 409 }
      )
    }
    console.error('Application creation failed:', insertError)
    return NextResponse.json({ error: 'Failed to create application' }, { status: 500 })
  }

  return NextResponse.json(
    { application: applicationRowToResponse(application) },
    { status: 201 }
  )
}
```

**検証**: 手動テスト（Supabase ローカル環境）。

**コミット可能ポイント**: `feat: implement application creation API`

### Step 4: GET /api/projects/[id]/application 実装

`src/app/api/projects/[id]/application/route.ts`:

```typescript
import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { applicationRowToResponse } from '@/lib/applications/helpers'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  const { id: projectId } = await params

  // UUID 形式チェック（不正な形式は 404 — エラーハンドリング表と統一）
  if (!UUID_REGEX.test(projectId)) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  const supabase = createAdminClient()

  // 案件存在チェック
  const { data: project } = await supabase
    .from('projects')
    .select('id')
    .eq('id', projectId)
    .single()

  if (!project) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  // 自社の応募を取得
  const { data: application } = await supabase
    .from('applications')
    .select('*')
    .eq('project_id', projectId)
    .eq('applicant_company_id', user.company_id)
    .maybeSingle()

  return NextResponse.json({
    application: application ? applicationRowToResponse(application) : null,
  })
}
```

**params の型について（Next.js 16.x）:**
Next.js 15+ では動的ルートの `params` は `Promise` を返す。
`{ params }: { params: Promise<{ id: string }> }` が正しい型。`await params` で展開する。
タスク 15 の案件 CRUD API でも同じパターンを使用している。

**検証**: 応募あり（200 + データ）/ 応募なし（200 + null）/ 案件不存在（404）/ UUID 不正（404）の4パターン確認。

### Step 5: GET /api/companies/me/members 実装

自社ユーザー一覧を取得するエンドポイント。応募モーダルのユーザー選択 UI で使用。

`src/app/api/companies/me/members/route.ts`:

```typescript
import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'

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
  const { data: members, error } = await supabase
    .from('users')
    .select('id, display_name, job_category, qualifications')
    .eq('company_id', user.company_id)
    .order('display_name')

  if (error) {
    console.error('Members fetch failed:', error)
    return NextResponse.json({ error: 'Failed to fetch members' }, { status: 500 })
  }

  return NextResponse.json({
    members: (members ?? []).map((m) => ({
      id: m.id,
      displayName: m.display_name,
      jobCategory: m.job_category,
      qualifications: m.qualifications ?? [],
    })),
  })
}
```

**設計判断: `/api/companies/me/members` のパス設計理由:**
- `me` は「現在のユーザーの所属企業」を意味し、company_id を URL に含める必要がない
- 他社のメンバー一覧は不要（応募のユーザー選択は自社のみ）
- タスク 11 で `/api/companies/[id]/members` が作られた場合、こちらは `me` エイリアスとして共存可能

**タスク 11 API との切り替え判断基準:**
実装開始時に `src/app/api/companies/[id]/members/route.ts` の存在を確認する。
存在する場合: ApplyModal の fetch 先を `/api/companies/${companyId}/members` に変更し、`/api/companies/me/members` は作成しない。
レスポンス形式が異なる場合は ApplyModal 側の Member 型を合わせて調整する。

**コミット可能ポイント**: `feat: add application status check and company members endpoints`

### Step 6: 応募ボタンコンポーネント

`src/components/applications/ApplyButton.tsx`:

```tsx
'use client'

import { useState } from 'react'
import { ApplyModal } from './ApplyModal'

interface ApplyButtonProps {
  projectId: string
  isOwnProject: boolean
  companyStatus: string | null  // 'provisional' | 'active' | 'suspended' | null
  existingApplicationStatus: string | null  // 'pending' | 'approved' | 'rejected' | null
}

export function ApplyButton({
  projectId,
  isOwnProject,
  companyStatus,
  existingApplicationStatus,
}: ApplyButtonProps) {
  const [showModal, setShowModal] = useState(false)
  const [applicationStatus, setApplicationStatus] = useState(existingApplicationStatus)

  // 自社案件: ボタン非表示
  if (isOwnProject) return null

  // 企業未所属
  if (!companyStatus) {
    return (
      <p className="text-sm text-gray-500">
        応募するには企業に所属する必要があります
      </p>
    )
  }

  // 仮登録企業
  if (companyStatus !== 'active') {
    return (
      <button
        disabled
        className="w-full rounded-lg bg-gray-300 px-6 py-3 text-gray-500 cursor-not-allowed"
      >
        本登録が必要です
      </button>
    )
  }

  // 応募済み
  if (applicationStatus) {
    const statusLabel = {
      pending: '応募済み（審査中）',
      approved: '応募承認済み',
      rejected: '応募見送り',
    }[applicationStatus] ?? '応募済み'

    return (
      <div className="rounded-lg border border-blue-200 bg-blue-50 px-6 py-3 text-center text-blue-700">
        {statusLabel}
      </div>
    )
  }

  // 応募可能
  return (
    <>
      <button
        onClick={() => setShowModal(true)}
        className="w-full rounded-lg bg-blue-600 px-6 py-3 font-bold text-white hover:bg-blue-700 transition-colors"
      >
        応募する
      </button>
      {showModal && (
        <ApplyModal
          projectId={projectId}
          onClose={() => setShowModal(false)}
          onSuccess={(status) => {
            setApplicationStatus(status)
            setShowModal(false)
          }}
        />
      )}
    </>
  )
}
```

### Step 7: 応募モーダルコンポーネント

`src/components/applications/ApplyModal.tsx`:

```tsx
'use client'

import { useState, useEffect } from 'react'

interface Member {
  id: string
  displayName: string
  jobCategory: string | null
  qualifications: string[]
}

interface ApplyModalProps {
  projectId: string
  onClose: () => void
  onSuccess: (status: string) => void
}

export function ApplyModal({ projectId, onClose, onSuccess }: ApplyModalProps) {
  const [members, setMembers] = useState<Member[]>([])
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function fetchMembers() {
      try {
        const res = await fetch('/api/companies/me/members')
        if (!res.ok) throw new Error('Failed to fetch members')
        const data = await res.json()
        setMembers(data.members)
      } catch {
        setError('メンバー情報の取得に失敗しました')
      } finally {
        setLoading(false)
      }
    }
    fetchMembers()
  }, [])

  const toggleMember = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const handleSubmit = async () => {
    if (selectedIds.size === 0) {
      setError('対応ユーザーを1名以上選択してください')
      return
    }

    setSubmitting(true)
    setError(null)

    try {
      const res = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          assignedUserIds: Array.from(selectedIds),
        }),
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || '応募に失敗しました')
      }

      const data = await res.json()
      onSuccess(data.application.status)
    } catch (err) {
      setError(err instanceof Error ? err.message : '応募に失敗しました')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="mx-4 w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <h2 className="mb-4 text-lg font-bold">この案件に応募する</h2>

        <p className="mb-3 text-sm text-gray-600">
          対応可能なユーザーを選択してください
        </p>

        {loading ? (
          <div className="py-8 text-center text-gray-500">読み込み中...</div>
        ) : members.length === 0 ? (
          <div className="py-8 text-center text-gray-500">
            所属メンバーが見つかりません
          </div>
        ) : (
          <div className="max-h-60 overflow-y-auto border rounded-lg">
            {members.map((member) => (
              <label
                key={member.id}
                className="flex cursor-pointer items-center gap-3 border-b p-3 last:border-b-0 hover:bg-gray-50"
              >
                <input
                  type="checkbox"
                  checked={selectedIds.has(member.id)}
                  onChange={() => toggleMember(member.id)}
                  className="h-4 w-4 rounded border-gray-300"
                />
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{member.displayName}</div>
                  {member.jobCategory && (
                    <div className="text-sm text-gray-500">{member.jobCategory}</div>
                  )}
                  {member.qualifications.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {member.qualifications.map((q, i) => (
                        <span
                          key={i}
                          className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600"
                        >
                          {q}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </label>
            ))}
          </div>
        )}

        {error && (
          <p className="mt-3 text-sm text-red-600">{error}</p>
        )}

        <div className="mt-4 flex gap-3">
          <button
            onClick={onClose}
            disabled={submitting}
            className="flex-1 rounded-lg border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-50"
          >
            キャンセル
          </button>
          <button
            onClick={handleSubmit}
            disabled={submitting || selectedIds.size === 0}
            className="flex-1 rounded-lg bg-blue-600 px-4 py-2 font-bold text-white hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
          >
            {submitting ? '送信中...' : '応募を送信する'}
          </button>
        </div>
      </div>
    </div>
  )
}
```

**コミット可能ポイント**: `feat: add apply button and modal UI components`

### Step 8: 案件詳細画面への統合

`src/app/(protected)/projects/[id]/page.tsx` を更新し、ApplyButton を追加。

**データ取得方針（サーバーコンポーネントから DB 直接参照）:**

案件詳細画面はサーバーコンポーネント（RSC）のため、内部 API を fetch で呼び出すのではなく、
`createAdminClient()` で DB を直接参照する。理由:
- RSC から自サーバーの API Route を fetch する場合、Cookie を手動で転送する必要がある
- DB 直接参照のほうがシンプルかつ 1 リクエストで完結する
- タスク 15/17 の案件詳細画面も同じパターン（RSC 内で DB 参照）を使用する想定

```typescript
// サーバーコンポーネント内のデータ取得
const supabase = createAdminClient()

// 1. 案件情報取得（既存の処理）
const { data: project } = await supabase
  .from('projects').select('*').eq('id', projectId).single()

// 2. companyStatus 取得（user.company_id が存在する場合のみ）
let companyStatus: string | null = null
if (user.company_id) {
  const { data: company } = await supabase
    .from('companies').select('status').eq('id', user.company_id).single()
  companyStatus = company?.status ?? null
}

// 3. 自社応募状態取得（user.company_id が存在する場合のみ）
let applicationStatus: string | null = null
if (user.company_id) {
  const { data: application } = await supabase
    .from('applications')
    .select('status')
    .eq('project_id', projectId)
    .eq('applicant_company_id', user.company_id)
    .maybeSingle()
  applicationStatus = application?.status ?? null
}
```

4. `<ApplyButton>` をレンダリング

```tsx
<ApplyButton
  projectId={project.id}
  isOwnProject={project.company_id === user.company_id}
  companyStatus={companyStatus}
  existingApplicationStatus={applicationStatus}
/>
```

**companyStatus 取得失敗時の挙動:**
- `user.company_id` が null → `companyStatus = null` → UI は「企業に所属してください」メッセージ表示
- DB クエリ失敗（500）→ `companyStatus = null` → 安全側に倒れる（応募ボタン非表示）
- company が見つからない → `companyStatus = null` → 同上

**検証**: 各表示パターン（自社案件、仮登録企業、応募済み、未応募、企業未所属）を確認。

**コミット可能ポイント**: `feat: integrate apply button into project detail page`

### Step 9: 統合テスト

`src/__tests__/integration/applications/apply.test.ts`:

| テスト | 検証内容 |
|--------|---------|
| 応募作成: 正常系 | 応募レコード作成、status=pending、company_id/project_id 紐付け |
| 応募作成: SMS 未認証 | 403 Forbidden |
| 応募作成: 企業未所属 | 403 Forbidden |
| 応募作成: 仮登録企業 | 403 Forbidden（Req 2.13） |
| 応募作成: 停止企業 | 403 Forbidden |
| 応募作成: 案件不存在 | 404 Not Found |
| 応募作成: 案件が published でない | 400 Bad Request |
| 応募作成: 自社案件への応募 | 400 Bad Request |
| 応募作成: assignedUserIds 空配列 | 400 Bad Request |
| 応募作成: 他社ユーザー指定 | 400 Bad Request |
| 応募作成: 不正 UUID 形式 | 400 Bad Request |
| 応募作成: 重複応募 | 409 Conflict |
| 応募作成: 重複 UUID 自動除去 | assignedUserIds の重複が除去されて保存 |
| 応募状態確認: 応募あり | 200 OK + 応募データ |
| 応募状態確認: 応募なし | 200 OK + { application: null } |
| 応募状態確認: 案件不存在 | 404 Not Found |
| メンバー一覧: 正常系 | 自社メンバーの一覧取得 |
| メンバー一覧: 企業未所属 | 403 Forbidden |

**検証**: 全テスト通過。

**コミット可能ポイント**: `test: add application API integration tests`

### Step 10: 最終検証

```bash
npm run lint         # lint エラーなし
npm run type-check   # 型エラーなし
npm test             # 全テスト通過
npm run build        # ビルド成功
```

**最終コミット**: `feat: implement application feature (Task 19)`

---

## エラーハンドリング

| エラーケース | HTTP ステータス | 対応 |
|-------------|----------------|------|
| 未認証 | 401 Unauthorized | `getCurrentUser()` が null |
| SMS 未認証 | 403 Forbidden | `phone_verified = false` |
| 企業未所属 | 403 Forbidden | `company_id = null` |
| 企業が仮登録/停止 | 403 Forbidden | `company.status !== 'active'` |
| 案件が見つからない | 404 Not Found | projects テーブルに該当なし |
| UUID 形式不正（GET application） | 404 Not Found | UUID 正規表現チェック失敗 |
| 案件が published でない | 400 Bad Request | `project.status !== 'published'` |
| 自社案件への応募 | 400 Bad Request | `project.company_id === user.company_id` |
| 入力バリデーションエラー | 400 Bad Request | 具体的なエラーメッセージ |
| 他社ユーザー指定 | 400 Bad Request | `users.company_id` 不一致 |
| 重複応募 | 409 Conflict | アプリ層チェック + UNIQUE 制約フォールバック |
| DB エラー | 500 Internal Server Error | ログ出力 |

**ログ方針（具体的な実装）:**

| エンドポイント | ログ出力タイミング | ログ項目 |
|---------------|-------------------|---------|
| POST /api/applications | INSERT 失敗時 | `Application creation failed: {error}` — Supabase エラーオブジェクト |
| POST /api/applications | UNIQUE 制約違反時 | ログ不要（正常系フォールバック、409 を返す） |
| GET /api/projects/[id]/application | エラーなし（DB エラーは発生しにくい） | — |
| GET /api/companies/me/members | SELECT 失敗時 | `Members fetch failed: {error}` |

- `console.error()` を使用（タスク 8/15 と同様）
- ログにはリクエストボディ・assignedUserIds を含めない（個人情報保護）
- 将来的に Sentry 等に移行する際は `console.error()` のまま対応可能

---

## セキュリティ考慮事項

1. **認証・認可**: 全エンドポイントで JWT 検証。応募は自社企業としてのみ可能
2. **企業ステータスチェック**: 仮登録・停止企業の応募ブロック（Req 2.13）
3. **案件ステータスチェック**: published 案件のみ応募可能
4. **自社案件チェック**: 自社案件への応募を防止
5. **ユーザー所属検証**: assignedUserIds の全ユーザーが自社所属であることを確認
6. **重複応募防止**: アプリ層チェック + DB UNIQUE 制約の二重防御
7. **入力バリデーション**: UUID 形式、配列要素数制限（DoS 防止）
8. **phone_verified 必須**: 全 API エンドポイントで SMS 認証完了をチェック
9. **TOCTOU 防止**: UNIQUE 制約による DB レベルの排他制御 + PostgreSQL エラーコード `23505` のフォールバック処理

---

## テスト計画

### 単体テスト（Vitest）

| テスト | 検証内容 |
|--------|---------|
| バリデーション | projectId 必須・UUID 形式、assignedUserIds 非空・UUID・上限 |
| 重複 UUID 除去 | 入力配列内の重複が除去されること |
| ヘルパー: snake→camel 変換 | 全フィールドの正確な変換 |

### 統合テスト（Vitest + Supabase ローカル）

Step 9 の表を参照。

### 手動検証（開発環境）

1. LINE ログイン → SMS 認証 → 企業作成（本登録済み想定）
2. 他社の published 案件詳細画面で「応募する」ボタンが表示されること
3. ボタンクリック → モーダルに自社メンバー一覧が表示されること
4. メンバーを選択して応募送信 → 成功 → ボタンが「応募済み」に変わること
5. 再度同じ案件の詳細画面を開く → 「応募済み」表示のまま
6. 自社案件の詳細画面 → 応募ボタンが表示されないこと
7. 仮登録企業ユーザー → 「本登録が必要です」表示
8. curl で直接 API テスト:
   - POST /api/applications with valid data → 201
   - POST same again → 409
   - POST with non-published project → 400
   - POST with own project → 400
   - POST with other company's users → 400
   - GET /api/projects/[id]/application → 200 + data or null

---

## リスクとロールバック

| リスク | 軽減策 |
|--------|--------|
| タスク 17（案件詳細画面）が未実装の場合 | API 実装を先行し、UI 統合は画面が実装された段階で追加。ApplyButton は独立コンポーネントとして実装 |
| assignedUserIds の整合性（ユーザー退社後） | 応募時点の検証のみ。退社後の処理はスコープ外（タスク 11 のユーザー除外で対応） |
| レースコンディション（同時応募） | UNIQUE 制約 + PostgreSQL エラーコード 23505 のフォールバックで安全に 409 を返す |
| 大量ユーザー選択によるパフォーマンス | assignedUserIds 上限 50 で制限。IN 句のパフォーマンスは 50 要素なら問題なし |
| タスク 11 のメンバー一覧 API との重複 | `/api/companies/me/members` は最小限の実装。タスク 11 でより完全な API が作られた場合、UI からの呼び出し先を切り替える |

**ロールバック**: 個別コミットのため `git revert` で戻せる。新規テーブル/マイグレーションは不要なため、DB ロールバックも不要。

---

## 見送った案

### 案 A: 応募と同時に通知を送信する

応募作成時に案件投稿企業に通知を送信する案。

**見送り理由**:
- 通知機能はタスク 22/23 のスコープ
- 応募 API と通知を密結合にしたくない
- タスク 20（応募管理）または 22/23 で通知フックを追加する

### 案 B: 応募取り消し（DELETE）エンドポイントを追加する

pending 状態の応募を取り消せるようにする案。

**見送り理由**:
- requirements.md に応募取り消しの記載がない
- 将来的に必要になれば追加（DELETE /api/applications/[id]）
- 現時点ではスコープ外

### 案 C: 応募時に案件の必要資格・経験年数とユーザーの適合チェックを行う

assignedUserIds のユーザーが案件の要件を満たしているかを自動チェックする案。

**見送り理由**:
- requirements.md にこの自動チェックの記載がない
- 応募の判断は企業側の裁量（資格を満たさなくても応募自体は可能）
- 案件投稿企業が応募一覧を確認して承認/見送りする（タスク 20）

### 案 D: 案件詳細 GET レスポンスに応募状態を含める

GET /api/projects/[id] のレスポンスに自社の応募状態を含める案。

**見送り理由**:
- 既存の案件 CRUD API（タスク 15）のレスポンス形式を変更したくない
- 別エンドポイント GET /api/projects/[id]/application のほうが関心の分離が明確
- フロントエンドは並列リクエストで両方を取得できる

---

## 未決事項

1. **タスク 17 の案件詳細画面の実装状態**: 画面が未実装の場合、UI 統合（Step 8）は後回しにし、API 実装を先行する。
2. **タスク 11 のメンバー一覧 API**: `/api/companies/[id]/members` が既に存在する場合、`/api/companies/me/members` の代わりにそちらを使用する。実装時に確認する。

---

## Codex レビュー結果（2026-03-13）

### 初回レビュー: NEEDS WORK

**指摘事項と対応:**

| # | 指摘 | 対応 |
|---|------|------|
| 1 | Step 8 で companyStatus の取得手段が不明確 | Step 8 に「RSC 内で createAdminClient() を使い DB 直接参照」を明記。Cookie 転送不要の理由も記載 |
| 2 | Step 8 でサーバーコンポーネントから内部 API 呼び出し時の Cookie 転送が未考慮 | DB 直接参照に方針変更。内部 API fetch を使わない設計に統一 |
| 3 | ログ方針が抽象的（どの API でどの項目をログ出力するか不明） | エンドポイントごとのログ出力タイミング・項目の表を追加 |
| 4 | Step 4 の params が Promise として扱われているが Next.js の型と合うか | Next.js 16.x（15+）では params は Promise。正しい型であることを明記 |
| 5 | Step 5 のタスク 11 API 切り替え判断方法が不明確 | 判断基準（ファイル存在チェック、レスポンス形式の調整手順）を明文化 |
| 6 | GET /api/projects/[id]/application の UUID 不正時に 200+null は error table と矛盾 | UUID 不正時は 404 に変更。エラーハンドリング表にも UUID 形式不正のケースを追加 |

---

## 実装 PR

_（実装後に記載）_
