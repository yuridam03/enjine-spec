# Task 30 サブPlan 1: 評価・レビュー機能 — Backend API・DB・テスト

**日付:** 2026-03-14
**親Plan:** [2026-03-14_task30-review-rating.md](./2026-03-14_task30-review-rating.md)
**タグ:** review, rating, api, db, notification, test
**ステータス:** 未着手

---

## 背景

親 Plan（Task 30）で設計した評価・レビュー機能のバックエンド部分を実装する。
API エンドポイント、DB トリガー、通知、テストを含む。

## 前提条件

- 親 Plan の設計方針・制約に従う
- `reviews` テーブル、`companies.average_rating` カラムは作成済み
- RLS ポリシー（`reviews_select`, `reviews_insert`）は設定済み
- `ID_PREFIXES.review = 'rev'` は定義済み

---

## 実装ステップ

### Step 1: バリデーション関数 + ヘルパー関数

**ファイル:**
- `src/lib/reviews/validation.ts`
- `src/lib/reviews/helpers.ts`

**validation.ts:**

```typescript
import { isValidPrefixedId } from '@/lib/id'

export interface CreateReviewInput {
  projectId: string
  targetCompanyId: string
  rating: number
  comment: string | null
}

export function validateCreateReviewInput(
  body: unknown
): CreateReviewInput | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body is required' }
  }

  const { projectId, targetCompanyId, rating, comment } = body as Record<string, unknown>

  // projectId
  if (!projectId || typeof projectId !== 'string') {
    return { error: 'projectId is required' }
  }
  if (!isValidPrefixedId(projectId, 'prj')) {
    return { error: 'projectId must be a valid project ID' }
  }

  // targetCompanyId
  if (!targetCompanyId || typeof targetCompanyId !== 'string') {
    return { error: 'targetCompanyId is required' }
  }
  if (!isValidPrefixedId(targetCompanyId, 'cmp')) {
    return { error: 'targetCompanyId must be a valid company ID' }
  }

  // rating
  if (rating === undefined || rating === null) {
    return { error: 'rating is required' }
  }
  if (typeof rating !== 'number' || !Number.isInteger(rating)) {
    return { error: 'rating must be an integer' }
  }
  if (rating < 1 || rating > 5) {
    return { error: 'rating must be between 1 and 5' }
  }

  // comment（任意）
  if (comment !== undefined && comment !== null) {
    if (typeof comment !== 'string') {
      return { error: 'comment must be a string' }
    }
    if ([...comment].length > 1000) {
      return { error: 'comment must not exceed 1000 characters' }
    }
    if (comment.trim().length === 0) {
      return { error: 'comment must not be empty if provided' }
    }
  }

  return {
    projectId,
    targetCompanyId,
    rating,
    comment: (comment && typeof comment === 'string' && comment.trim().length > 0)
      ? comment.trim()
      : null,
  }
}
```

**helpers.ts:**

```typescript
export interface ReviewResponse {
  id: string
  projectId: string
  reviewerCompanyId: string
  targetCompanyId: string
  rating: number
  comment: string | null
  createdAt: string
}

export interface ReviewListItemResponse {
  id: string
  projectId: string
  projectTitle: string
  reviewerCompanyId: string
  reviewerCompanyName: string
  reviewerCompanyLogoUrl: string | null
  targetCompanyId: string
  rating: number
  comment: string | null
  createdAt: string
}

export function reviewRowToResponse(row: Record<string, unknown>): ReviewResponse {
  return {
    id: row.id as string,
    projectId: row.project_id as string,
    reviewerCompanyId: row.reviewer_company_id as string,
    targetCompanyId: row.target_company_id as string,
    rating: row.rating as number,
    comment: (row.comment as string) ?? null,
    createdAt: row.created_at as string,
  }
}
```

**テスト:** `src/__tests__/unit/reviews/validation.test.ts`
- 正常な入力の通過
- projectId 欠如 / 不正形式でエラー
- targetCompanyId 欠如 / 不正形式でエラー
- rating 欠如 / 非整数 / 範囲外でエラー
- comment 1001文字超でエラー
- comment 空文字列でエラー
- comment undefined で null に正規化
- comment の前後空白トリム

**検証:** テスト全通過、型チェック通過。

**コミット可能ポイント:** `feat: add review validation and helper functions`

---

### Step 2: average_rating 自動再計算トリガー（DBマイグレーション）

**ファイル:** `supabase/migrations/2026031400XX_create_update_average_rating_trigger.sql`

```sql
-- average_rating 自動再計算トリガー
-- reviews テーブルへの INSERT 時に、ターゲット企業の average_rating を再計算する

CREATE OR REPLACE FUNCTION update_company_average_rating()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE companies
  SET average_rating = (
    SELECT COALESCE(ROUND(AVG(rating)::NUMERIC, 1), 0)
    FROM reviews
    WHERE target_company_id = NEW.target_company_id
  )
  WHERE id = NEW.target_company_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER trigger_update_average_rating
  AFTER INSERT ON reviews
  FOR EACH ROW
  EXECUTE FUNCTION update_company_average_rating();
```

**マイグレーションファイル名:** 実際のタイムスタンプで命名する（`XX` は実装時に既存マイグレーションの最大番号 +1 で採番）。

**既存データの average_rating 初期再計算:**
トリガー作成後、同一マイグレーション内で全企業の average_rating を再計算する:

```sql
-- 既存レビューがある場合に備え、全企業の average_rating を再計算
UPDATE companies c
SET average_rating = COALESCE(
  (SELECT ROUND(AVG(r.rating)::NUMERIC, 1) FROM reviews r WHERE r.target_company_id = c.id),
  0
);
```

現時点ではレビューデータが存在しないため全て 0 のままだが、データ移行や手動 INSERT に備えてマイグレーションに含める。

**検証:** `npx supabase db reset` 成功。テストデータで INSERT → companies.average_rating が更新されることを確認。

**コミット可能ポイント:** `feat: add average_rating auto-calculation trigger`

---

### Step 3: NotificationType 追加 + POST /api/reviews（レビュー投稿）

**変更ファイル:** `src/types/domain.ts`
- `NotificationType` に `'review_received'` を追加

**新規ファイル:** `src/app/api/reviews/route.ts`

```typescript
import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { generatePrefixedId, ID_PREFIXES } from '@/lib/id'
import { validateCreateReviewInput } from '@/lib/reviews/validation'
import { reviewRowToResponse } from '@/lib/reviews/helpers'
import { createNotificationsForCompany } from '@/lib/notifications/service'

export async function POST(request: NextRequest) {
  // 1. 認証チェック
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  // 2. 入力バリデーション
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  const validated = validateCreateReviewInput(body)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  const supabase = createAdminClient()

  // 3. 案件取得 + ステータス確認
  const { data: project } = await supabase
    .from('projects')
    .select('id, company_id, title, status')
    .eq('id', validated.projectId)
    .single()

  if (!project) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }
  if (project.status !== 'closed') {
    return NextResponse.json(
      { error: 'Reviews can only be submitted for closed projects' },
      { status: 400 }
    )
  }

  // 4. 自社レビュー防止
  if (user.company_id === validated.targetCompanyId) {
    return NextResponse.json(
      { error: 'Cannot review your own company' },
      { status: 400 }
    )
  }

  // 5. レビュアー企業の案件関与チェック
  const isProjectOwner = project.company_id === user.company_id
  let isApprovedApplicant = false
  if (!isProjectOwner) {
    const { data: application } = await supabase
      .from('applications')
      .select('id')
      .eq('project_id', validated.projectId)
      .eq('applicant_company_id', user.company_id)
      .eq('status', 'approved')
      .maybeSingle()
    isApprovedApplicant = !!application
  }

  if (!isProjectOwner && !isApprovedApplicant) {
    return NextResponse.json(
      { error: 'Not involved in this project' },
      { status: 403 }
    )
  }

  // 6. ターゲット企業の案件関与チェック
  const targetIsProjectOwner = project.company_id === validated.targetCompanyId
  let targetIsApprovedApplicant = false
  if (!targetIsProjectOwner) {
    const { data: targetApp } = await supabase
      .from('applications')
      .select('id')
      .eq('project_id', validated.projectId)
      .eq('applicant_company_id', validated.targetCompanyId)
      .eq('status', 'approved')
      .maybeSingle()
    targetIsApprovedApplicant = !!targetApp
  }

  if (!targetIsProjectOwner && !targetIsApprovedApplicant) {
    return NextResponse.json(
      { error: 'Target company is not involved in this project' },
      { status: 400 }
    )
  }

  // 7. 重複レビューチェック（アプリ層）
  const { data: existingReview } = await supabase
    .from('reviews')
    .select('id')
    .eq('project_id', validated.projectId)
    .eq('reviewer_company_id', user.company_id)
    .maybeSingle()

  if (existingReview) {
    return NextResponse.json(
      { error: 'Already reviewed this project' },
      { status: 409 }
    )
  }

  // 8. DB INSERT
  const { data: review, error: insertError } = await supabase
    .from('reviews')
    .insert({
      id: generatePrefixedId(ID_PREFIXES.review),
      project_id: validated.projectId,
      reviewer_company_id: user.company_id,
      target_company_id: validated.targetCompanyId,
      rating: validated.rating,
      comment: validated.comment,
    })
    .select()
    .single()

  if (insertError || !review) {
    // UNIQUE 制約違反のフォールバック
    if (insertError?.code === '23505') {
      return NextResponse.json(
        { error: 'Already reviewed this project' },
        { status: 409 }
      )
    }
    console.error('Review creation failed:', insertError)
    return NextResponse.json({ error: 'Failed to create review' }, { status: 500 })
  }

  // 9. 通知送信（best-effort）
  createNotificationsForCompany({
    companyId: validated.targetCompanyId,
    type: 'review_received',
    title: 'レビューが投稿されました',
    body: `案件「${project.title}」に関するレビューが投稿されました。`,
    referenceId: review.id,
  }).catch(() => {})

  return NextResponse.json(
    { review: reviewRowToResponse(review) },
    { status: 201 }
  )
}
```

**検証:** curl テスト。

**コミット可能ポイント:** `feat: implement review submission API with notifications`

---

### Step 4: GET /api/companies/[id]/reviews（レビュー一覧）

**ファイル:** `src/app/api/companies/[id]/reviews/route.ts`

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

  const { id: companyId } = await params
  if (!isValidPrefixedId(companyId, 'cmp')) {
    return NextResponse.json({ error: 'Company not found' }, { status: 404 })
  }

  const supabase = createAdminClient()

  // 企業存在チェック
  const { data: company } = await supabase
    .from('companies')
    .select('id, average_rating')
    .eq('id', companyId)
    .single()

  if (!company) {
    return NextResponse.json({ error: 'Company not found' }, { status: 404 })
  }

  // クエリパラメータ解析
  const url = request.nextUrl
  let limit = parseInt(url.searchParams.get('limit') ?? '20', 10)
  if (isNaN(limit) || limit < 1 || limit > 50) limit = 20
  const cursor = url.searchParams.get('cursor')

  // レビュー取得
  let query = supabase
    .from('reviews')
    .select('*')
    .eq('target_company_id', companyId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit + 1)  // nextCursor 判定用に +1

  // カーソルページネーション（不正形式の cursor は無視して先頭から返す）
  if (cursor) {
    const parts = cursor.split('|')
    if (parts.length === 2) {
      const [cursorDate, cursorId] = parts
      if (cursorDate && cursorId) {
        query = query.or(
          `created_at.lt.${cursorDate},and(created_at.eq.${cursorDate},id.lt.${cursorId})`
        )
      }
    }
  }

  const { data: reviews } = await query

  if (!reviews || reviews.length === 0) {
    return NextResponse.json({
      reviews: [],
      nextCursor: null,
      averageRating: company.average_rating,
      totalReviewCount: 0,
    })
  }

  // nextCursor 判定
  const hasMore = reviews.length > limit
  const sliced = hasMore ? reviews.slice(0, limit) : reviews
  const nextCursor = hasMore
    ? `${sliced[sliced.length - 1].created_at}|${sliced[sliced.length - 1].id}`
    : null

  // レビュアー企業名・ロゴをバッチ取得
  const reviewerCompanyIds = [...new Set(sliced.map(r => r.reviewer_company_id))]
  const { data: reviewerCompanies } = await supabase
    .from('companies')
    .select('id, name, logo_url')
    .in('id', reviewerCompanyIds)
  const companyMap = new Map((reviewerCompanies ?? []).map(c => [c.id, c]))

  // 案件タイトルをバッチ取得
  const projectIds = [...new Set(sliced.map(r => r.project_id))]
  const { data: projects } = await supabase
    .from('projects')
    .select('id, title')
    .in('id', projectIds)
  const projectMap = new Map((projects ?? []).map(p => [p.id, p]))

  // 総レビュー数
  const { count } = await supabase
    .from('reviews')
    .select('*', { count: 'exact', head: true })
    .eq('target_company_id', companyId)

  // レスポンス組み立て
  const result = sliced.map(r => {
    const rc = companyMap.get(r.reviewer_company_id)
    const proj = projectMap.get(r.project_id)
    return {
      id: r.id,
      projectId: r.project_id,
      projectTitle: proj?.title ?? '',
      reviewerCompanyId: r.reviewer_company_id,
      reviewerCompanyName: rc?.name ?? '',
      reviewerCompanyLogoUrl: rc?.logo_url ?? null,
      targetCompanyId: r.target_company_id,
      rating: r.rating,
      comment: r.comment ?? null,
      createdAt: r.created_at,
    }
  })

  return NextResponse.json({
    reviews: result,
    nextCursor,
    averageRating: company.average_rating,
    totalReviewCount: count ?? 0,
  })
}
```

**検証:** curl テスト（ページネーション含む）。

**コミット可能ポイント:** `feat: implement company reviews list API`

---

### Step 5: GET /api/projects/[id]/review-status（レビュー状態確認）

**ファイル:** `src/app/api/projects/[id]/review-status/route.ts`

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
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  const { id: projectId } = await params
  if (!isValidPrefixedId(projectId, 'prj')) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  const supabase = createAdminClient()

  // 案件取得
  const { data: project } = await supabase
    .from('projects')
    .select('id, company_id, status')
    .eq('id', projectId)
    .single()

  if (!project) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  // 案件関与チェック
  const isProjectOwner = project.company_id === user.company_id
  let isApprovedApplicant = false
  if (!isProjectOwner) {
    const { data: app } = await supabase
      .from('applications')
      .select('id')
      .eq('project_id', projectId)
      .eq('applicant_company_id', user.company_id)
      .eq('status', 'approved')
      .maybeSingle()
    isApprovedApplicant = !!app
  }

  if (!isProjectOwner && !isApprovedApplicant) {
    return NextResponse.json({ error: 'Not involved in this project' }, { status: 403 })
  }

  // 既存レビュー確認
  const { data: existingReview } = await supabase
    .from('reviews')
    .select('*')
    .eq('project_id', projectId)
    .eq('reviewer_company_id', user.company_id)
    .maybeSingle()

  // レビュー可能なターゲット企業一覧
  let eligibleTargets: { id: string; name: string }[] = []

  if (project.status === 'closed' && !existingReview) {
    if (isProjectOwner) {
      // 案件投稿企業 → 承認済み応募企業がターゲット
      const { data: approvedApps } = await supabase
        .from('applications')
        .select('applicant_company_id')
        .eq('project_id', projectId)
        .eq('status', 'approved')

      if (approvedApps && approvedApps.length > 0) {
        const targetIds = approvedApps.map(a => a.applicant_company_id)
        const { data: targetCompanies } = await supabase
          .from('companies')
          .select('id, name')
          .in('id', targetIds)
        eligibleTargets = (targetCompanies ?? []).map(c => ({ id: c.id, name: c.name }))
      }
    } else {
      // 承認済み応募企業 → 案件投稿企業がターゲット
      const { data: ownerCompany } = await supabase
        .from('companies')
        .select('id, name')
        .eq('id', project.company_id)
        .single()
      if (ownerCompany) {
        eligibleTargets = [{ id: ownerCompany.id, name: ownerCompany.name }]
      }
    }
  }

  // ターゲット企業名を取得（既存レビューがある場合）
  let existingReviewResponse = null
  if (existingReview) {
    const { data: targetCompany } = await supabase
      .from('companies')
      .select('name')
      .eq('id', existingReview.target_company_id)
      .single()

    existingReviewResponse = {
      id: existingReview.id,
      targetCompanyId: existingReview.target_company_id,
      targetCompanyName: targetCompany?.name ?? '',
      rating: existingReview.rating,
      comment: existingReview.comment ?? null,
      createdAt: existingReview.created_at,
    }
  }

  return NextResponse.json({
    canReview: project.status === 'closed' && !existingReview && eligibleTargets.length > 0,
    hasReviewed: !!existingReview,
    existingReview: existingReviewResponse,
    eligibleTargets,
    projectStatus: project.status,
  })
}
```

**検証:** 各ケースで curl テスト。

**コミット可能ポイント:** `feat: implement review status check API`

---

### Step 6: 統合テスト

**ファイル:** `src/__tests__/integration/reviews/review.test.ts`

**レビュー投稿 API テスト:**

| テスト | 検証内容 |
|--------|---------|
| 正常系: 案件投稿企業がレビュー | 201 Created、レビューデータ返却、average_rating 更新 |
| 正常系: 承認済み応募企業がレビュー | 201 Created |
| 正常系: comment なし | 201 Created、comment が null |
| 未認証 | 401 |
| SMS 未認証 | 403 |
| 企業未所属 | 403 |
| 案件未存在 | 404 |
| 案件が closed でない（published） | 400 |
| 案件に関与していない企業 | 403 |
| ターゲットが案件に関与していない | 400 |
| 自社レビュー | 400 |
| 重複レビュー | 409 |
| rating 範囲外（0, 6） | 400 |
| rating 非整数（3.5） | 400 |
| comment 1001文字超 | 400 |
| projectId 不正形式 | 400 |
| targetCompanyId 不正形式 | 400 |
| 通知作成確認 | review_received 通知がターゲット企業ユーザーに作成 |

**レビュー一覧 API テスト:**

| テスト | 検証内容 |
|--------|---------|
| 正常系 | 200 OK、レビュー一覧 + averageRating + totalReviewCount |
| 企業名・案件タイトル取得 | JOIN データが正しく返却 |
| ページネーション | cursor/limit による分割取得 |
| レビューなし | 200 OK、空配列 |
| 企業未存在 | 404 |
| 未認証 | 401 |

**レビュー状態確認 API テスト:**

| テスト | 検証内容 |
|--------|---------|
| closed + 未レビュー + 投稿企業 | canReview=true, eligibleTargets に承認済み応募企業 |
| closed + 未レビュー + 応募企業 | canReview=true, eligibleTargets に投稿企業 |
| closed + レビュー済み | canReview=false, hasReviewed=true, existingReview 返却 |
| published（未完了） | canReview=false, projectStatus='published' |
| 案件未関与 | 403 |
| 未認証 | 401 |

**検証:** 全テスト通過。

**コミット可能ポイント:** `test: add review API integration tests`

---

## エラーハンドリング

親 Plan のエラーハンドリング表を参照。

**ログ方針:**

| エンドポイント | ログ出力タイミング | ログ項目 |
|---------------|-------------------|---------|
| POST /api/reviews | INSERT 失敗時 | `Review creation failed: {error}` |
| POST /api/reviews | UNIQUE 制約違反時 | ログ不要（409 を返す正常フォールバック） |
| GET /api/companies/[id]/reviews | SELECT 失敗時 | 暗黙的に空配列返却 |
| GET /api/projects/[id]/review-status | エラーなし（DB エラーは発生しにくい） | — |

---

## 実装 PR

_（実装後に記載）_
