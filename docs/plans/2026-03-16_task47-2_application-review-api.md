# Task 47-2: バッジ申請 API + Admin 審査 API + ドキュメント管理

**日付:** 2026-03-16
**親Plan:** [task47-badge-infrastructure.md](./2026-03-16_task47-badge-infrastructure.md)
**依存:** [task47-1_db-schema-types.md](./2026-03-16_task47-1_db-schema-types.md)
**タグ:** badge, api, admin, document, storage
**ステータス:** 実装済

---

## 背景 / 目的

バッジ申請の CRUD API、Admin 審査 API、ドキュメントアップロード・削除の管理を実装する。また、既存バッジ（identity, antisocial）と新規バッジ（5種）を統合して返す「統一バッジビューサービス」も構築する。

## 前提条件・依存

- Sub1（DB スキーマ + 型定義 + ストレージ）が完了していること
- `getCurrentUser()` / `getCurrentAdmin()` 認証パターン
- `createAdminClient()` (service_role) での DB 操作パターン
- `createNotification` / `createNotificationsForCompany` 通知パターン
- `sendLineNotificationsForCompany` LINE通知パターン

---

## 実装ステップ

### Step 1: 統一バッジビューサービス

**ファイル:** `src/lib/badges/service.ts`（新規）

```typescript
/**
 * 統一バッジビューサービス
 * companies テーブル（identity, antisocial）と company_badges テーブル（5種）を
 * 統合して7種のバッジ情報を返す
 */

// 企業の全バッジ状態を取得（7種）
export async function getCompanyBadges(companyId: string): Promise<UnifiedBadgeInfo[]> {
  const supabase = createAdminClient()

  // 1. companies テーブルから既存バッジ読み取り（identity, antisocial）
  const { data: company } = await supabase
    .from('companies')
    .select('identity_verification_status, anti_social_check_status, anti_social_check_expires_at')
    .eq('id', companyId)
    .single()

  // 2. company_badges テーブルから新規バッジ読み取り（5種）
  const { data: badges } = await supabase
    .from('company_badges')
    .select('*')
    .eq('company_id', companyId)

  // 3. 統合してUnifiedBadgeInfo[]を返す
  return buildUnifiedBadgeView(company, badges)
}

// 企業のバッジ数サマリーを取得（検索用）
export async function getCompanyBadgeSummary(companyId: string): Promise<{
  verifiedCount: number
  hasAnyVerified: boolean
}> { ... }

// バッジ申請を作成し、company_badges を pending に更新
export async function createBadgeApplication(params: {
  companyId: string
  badgeType: NewBadgeType
  applicantUserId: string
  formData: Record<string, unknown>
  documentUrls: string[]
}): Promise<BadgeApplication> { ... }

// バッジ申請を承認し、company_badges を verified に更新、書類削除
export async function approveBadgeApplication(params: {
  applicationId: string
  adminId: string
  adminNotes?: string
  expiresInDays?: number  // デフォルト365日、バッジタイプで異なる場合に指定
}): Promise<void> { ... }

// バッジ申請を差し戻し、company_badges を none に更新、書類削除
export async function rejectBadgeApplication(params: {
  applicationId: string
  adminId: string
  rejectionReason: string
  adminNotes?: string
}): Promise<void> { ... }
```

**`under_review` ステータスについて:**
- `under_review` は badge_applications の CHECK 制約に含まれるが、Task 47 基盤では使用しない
- 将来の拡張用: 管理者が申請を開き「審査開始」を押す運用を想定
- 現時点では submitted → approved/rejected の直接遷移のみ
- approve/reject API は `status IN ('submitted', 'under_review')` を受け入れるため、将来 `under_review` を導入しても API 変更不要

**承認フロー詳細:**
1. badge_applications.status → 'approved'
2. badge_applications.reviewer_admin_id, reviewed_at を記録
3. company_badges.status → 'verified', verified_at = NOW()
4. company_badges.expires_at = NOW() + expiresInDays（指定があれば）
5. Storage から書類削除（document_urls の全パス）— **削除失敗時はログ出力のみで続行**（書類削除は承認処理をブロックしない）
6. badge_applications.document_urls → `'{}'`（空配列に更新）
7. **課金フックポイント**: `onBadgeApproved(companyId, badgeType)` を呼び出し（Sub5で実装）
8. 通知送信（fire-and-forget）

**差し戻しフロー詳細:**
1. badge_applications.status → 'rejected'
2. badge_applications.rejection_reason, reviewer_admin_id, reviewed_at を記録
3. company_badges.status → 'none'
4. Storage から書類削除 — **削除失敗時はログ出力のみで続行**
5. badge_applications.document_urls → `'{}'`
6. 通知送信（差し戻し理由付き、fire-and-forget）

**書類削除失敗時の戦略:**
- `deleteBadgeDocuments()` は try-catch でラップし、エラー時は `console.error` でログ出力して処理を続行
- DB側の `document_urls` は空配列に更新済みのため、orphan ファイルが残る可能性がある
- orphan ファイルは Sub3 の `cleanupOrphanDocuments()` cron（30日超で自動削除）で回収

**検証:** サービス関数のユニットテスト（Supabase モック）。

**コミットポイント:** Step 1 完了後

### Step 2: バッジ申請 API（企業ユーザー向け）

**ファイル:** `src/app/api/badge-applications/route.ts`（新規）

```
POST /api/badge-applications
  認証: getCurrentUser() + phone_verified + 企業の admin ロール（UserRole='admin'、企業管理者）+ active 企業
  Body (multipart/form-data):
    - badgeType: NewBadgeType
    - formData: JSON string（バッジタイプ固有フィールド）
    - documents: File[]（0〜5ファイル、各最大8MB、JPEG/PNG/PDF）
  処理:
    1. バリデーション（badgeType, formData, ファイルサイズ・形式）
    2. 同一企業×同一タイプで active 申請がないかチェック
    3. ファイルを badge-documents バケットにアップロード
    4. createBadgeApplication() 呼び出し
    5. 管理者向け通知（badge_application_submitted）
  レスポンス: { application: BadgeApplication }

GET /api/badge-applications
  認証: getCurrentUser() + phone_verified + 企業所属
  Query: ?badgeType=ccus&status=submitted
  処理:
    1. 自社の申請一覧を取得
    2. ステータス・バッジタイプでフィルタ
  レスポンス: { applications: BadgeApplication[] }
```

**ファイルアップロード処理:**
- `request.formData()` で multipart 解析
- 各ファイルの MIME type/サイズ検証
- `applicationId` のディレクトリに格納
- パス: `{applicationId}/{timestamp}_{sanitizedFilename}`（`buildBadgeDocumentPath` 使用）
- **パストラバーサル防止**: `/`, `\`, `..` をサニタイズ。タイムスタンププレフィックスで衝突回避

**検証:** 統合テスト（正常系 + 異常系）。

**コミットポイント:** Step 2 完了後

### Step 3: バッジ申請詳細 API + 統一バッジ取得 API

**ファイル:** `src/app/api/badge-applications/[id]/route.ts`（新規）

```
GET /api/badge-applications/[id]
  認証: getCurrentUser() + phone_verified + 自社の申請
  処理: 申請詳細を返す（差し戻し理由含む）
  レスポンス: { application: BadgeApplication }
```

**ファイル:** `src/app/api/companies/[id]/badges/route.ts`（新規）

```
GET /api/companies/[id]/badges
  認証: getCurrentUser() + phone_verified（自社でなくても閲覧可。公開情報）
  処理: getCompanyBadges(companyId) で7種統合を返す
  レスポンス: { badges: UnifiedBadgeInfo[] }
```

**検証:** 統合テスト。

**コミットポイント:** Step 3 完了後

### Step 4: Admin 審査 API — 一覧取得

**ファイル:** `src/app/api/admin/badge-applications/route.ts`（新規）

```
GET /api/admin/badge-applications
  認証: getCurrentAdmin()
  Query: ?status=submitted&badgeType=ccus&page=1&limit=20&search=企業名
  処理:
    1. badge_applications を JOIN companies で企業名付きで取得
    2. ステータス・バッジタイプ・企業名検索でフィルタ
    3. ページネーション（offset-based）
    4. created_at DESC ソート
  レスポンス: {
    applications: (BadgeApplication & { companyName: string, applicantName: string })[],
    total: number,
    page: number,
    limit: number
  }
```

**検証:** 管理者認証、ページネーション、フィルタの統合テスト。

**コミットポイント:** Step 4 完了後

### Step 5: Admin 審査 API — 承認 + 差し戻し + ドキュメントアクセス

**ファイル:** `src/app/api/admin/badge-applications/[id]/approve/route.ts`（新規）

```
POST /api/admin/badge-applications/[id]/approve
  認証: getCurrentAdmin()
  Body: { adminNotes?: string, expiresInDays?: number }
  処理:
    1. 申請が 'submitted' or 'under_review' であることを確認（楽観的ロック）
    2. approveBadgeApplication() 呼び出し
    3. 企業への通知（in-app + LINE、fire-and-forget）
  レスポンス: { success: true }
```

**ファイル:** `src/app/api/admin/badge-applications/[id]/reject/route.ts`（新規）

```
POST /api/admin/badge-applications/[id]/reject
  認証: getCurrentAdmin()
  Body: { rejectionReason: string, adminNotes?: string }
  処理:
    1. rejectionReason 必須バリデーション
    2. 申請が 'submitted' or 'under_review' であることを確認
    3. rejectBadgeApplication() 呼び出し
    4. 企業への通知（差し戻し理由付き、fire-and-forget）
  レスポンス: { success: true }
```

**ファイル:** `src/app/api/admin/badge-applications/[id]/documents/route.ts`（新規）

```
GET /api/admin/badge-applications/[id]/documents
  認証: getCurrentAdmin()
  処理:
    1. 申請の document_urls を取得
    2. 各パスに対して Supabase Storage の Signed URL（有効期限10分）を生成
  レスポンス: { documents: { path: string, signedUrl: string, filename: string }[] }
```

**検証:** 承認/差し戻しの全フロー統合テスト。楽観的ロック（二重承認防止）テスト。

**コミットポイント:** Step 5 完了後

### Step 6: ドキュメントライフサイクル管理

**ファイル:** `src/lib/badges/document-service.ts`（新規）

```typescript
/**
 * バッジ申請書類のライフサイクル管理
 * - アップロード: API Route から呼び出し
 * - Signed URL 生成: Admin が閲覧時
 * - 削除: 承認/差し戻し時に即削除
 * - TTL 削除: 30日超未審査の orphan 書類を cron で削除
 */

export async function uploadBadgeDocuments(
  applicationId: string,
  files: File[]
): Promise<string[]>  // ストレージパスの配列

export async function getDocumentSignedUrls(
  documentUrls: string[]
): Promise<{ path: string; signedUrl: string; filename: string }[]>

export async function deleteBadgeDocuments(
  documentUrls: string[]
): Promise<void>  // エラー時はログ出力のみ（fire-and-forget）

export async function cleanupOrphanDocuments(): Promise<{
  deleted: number
  errors: number
}>  // 30日超の orphan 書類を削除（cron用）
```

**プライバシー設計:**
- バケットは `public: false`（非公開）
- 全アクセスは service_role 経由
- 管理者閲覧は Signed URL（有効期限10分）
- 企業ユーザーは書類にアクセス不可（申請画面でアップロード済みファイル名のみ表示）
- 承認/差し戻し完了で即削除（document_urls も空配列に更新）

**検証:** ドキュメントサービスの単体テスト。削除失敗時のエラーハンドリングテスト。

**コミットポイント:** Step 6 完了後 `feat(task47-2): add badge application/review APIs and document management`

---

## テスト計画

### ユニットテスト
- `getCompanyBadges`: legacy（companies）+ new（company_badges）の統合
- `createBadgeApplication`: 重複申請チェック
- `approveBadgeApplication`: ステータス遷移 + 書類削除 + company_badges 更新
- `rejectBadgeApplication`: ステータス遷移 + 書類削除 + 理由記録
- `uploadBadgeDocuments`: ファイルサイズ・形式バリデーション
- `deleteBadgeDocuments`: 正常削除 + エラー時の graceful failure

### 統合テスト
| テスト | 検証内容 |
|--------|---------|
| POST /api/badge-applications: 正常系 | 申請作成 + company_badges pending + ファイルアップロード |
| POST /api/badge-applications: 重複申請 | 409 Conflict |
| POST /api/badge-applications: 非admin | 403 Forbidden |
| POST /api/badge-applications: ファイルサイズ超過 | 400 Bad Request |
| GET /api/badge-applications: 自社のみ | 他社の申請は返らない |
| GET /api/companies/[id]/badges: 7種統合 | identity/antisocial（legacy）+ 5種（new）|
| POST /api/admin/.../approve: 正常系 | approved + verified + 書類削除 + 通知 |
| POST /api/admin/.../approve: 二重承認 | 409 Conflict（楽観的ロック）|
| POST /api/admin/.../reject: 正常系 | rejected + none + 書類削除 + 通知 |
| GET /api/admin/.../documents: Signed URL | 有効な URL が返る |
