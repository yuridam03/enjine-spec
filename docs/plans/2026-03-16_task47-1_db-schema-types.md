# Task 47-1: DB スキーマ + 型定義 + ストレージ基盤

**日付:** 2026-03-16
**親Plan:** [task47-badge-infrastructure.md](./2026-03-16_task47-badge-infrastructure.md)
**タグ:** badge, database, migration, types, storage
**ステータス:** 実装済

---

## 背景 / 目的

バッジ申請・審査基盤の DB スキーマ、TypeScript 型定義、ストレージバケット、ID prefix を構築する。後続サブタスク（47-2〜47-5）および個別バッジタスク（48〜52）の全てがこの基盤に依存する。

## 前提条件・依存

- `generate_prefixed_id()` SQL 関数が存在する（Phase 1 migration で作成済み）
- `update_updated_at_column()` トリガー関数が存在する
- `companies(id)`, `users(id)`, `admin_users(id)` テーブルが存在する
- 既存の `companies.identity_verification_status` / `anti_social_check_status` カラムは変更しない

---

## 実装ステップ

### Step 1: company_badges テーブル作成

**ファイル:** `supabase/migrations/20260316100001_create_company_badges.sql`

```sql
-- バッジ認証システム: 企業ごとのバッジ現在状態
-- 1企業 × 1バッジタイプ = 1行（UNIQUE制約）
-- 新規5タイプ: corporate, construction_license, insurance, ccus, greensite
-- 既存2タイプ（identity, antisocial）は companies テーブルで管理（統一ビューで吸収）

CREATE TABLE company_badges (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('cbdg')
    CHECK (id ~ '^cbdg_[A-Za-z0-9]{22}$'),
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  badge_type TEXT NOT NULL
    CHECK (badge_type IN ('corporate', 'construction_license', 'insurance', 'ccus', 'greensite')),
  status TEXT NOT NULL DEFAULT 'none'
    CHECK (status IN ('none', 'pending', 'verified', 'expired')),
  verified_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(company_id, badge_type)
);

-- updated_at トリガー
CREATE TRIGGER set_company_badges_updated_at
  BEFORE UPDATE ON company_badges
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- RLS 有効化（service_role のみアクセス）
ALTER TABLE company_badges ENABLE ROW LEVEL SECURITY;

-- インデックス
CREATE INDEX idx_company_badges_company_id ON company_badges(company_id);
CREATE INDEX idx_company_badges_type_status ON company_badges(badge_type, status);
CREATE INDEX idx_company_badges_expires_at ON company_badges(expires_at)
  WHERE expires_at IS NOT NULL AND status = 'verified';
```

**検証:** `supabase db reset` でマイグレーション成功確認。

**コミットポイント:** Step 1 完了後

### Step 2: badge_applications テーブル作成

**ファイル:** `supabase/migrations/20260316100002_create_badge_applications.sql`

```sql
-- バッジ認証システム: バッジ申請・審査履歴
-- 1申請 = 1行。差し戻し後の再申請は新規行。
-- form_data: バッジタイプ固有の入力データ（法人番号、許可番号、住所等）
-- document_urls: アップロードされた書類のストレージパス（確認後即削除）

CREATE TABLE badge_applications (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('bapp')
    CHECK (id ~ '^bapp_[A-Za-z0-9]{22}$'),
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  badge_type TEXT NOT NULL
    CHECK (badge_type IN ('corporate', 'construction_license', 'insurance', 'ccus', 'greensite')),
  status TEXT NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted', 'under_review', 'approved', 'rejected')),
  applicant_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  form_data JSONB NOT NULL DEFAULT '{}',
  document_urls TEXT[] NOT NULL DEFAULT '{}',
  reviewer_admin_id TEXT REFERENCES admin_users(id),
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- updated_at トリガー
CREATE TRIGGER set_badge_applications_updated_at
  BEFORE UPDATE ON badge_applications
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- RLS 有効化（service_role のみアクセス）
ALTER TABLE badge_applications ENABLE ROW LEVEL SECURITY;

-- インデックス
CREATE INDEX idx_badge_applications_company_id ON badge_applications(company_id);
CREATE INDEX idx_badge_applications_status ON badge_applications(status);
CREATE INDEX idx_badge_applications_type_status ON badge_applications(badge_type, status);

-- 同一企業 × 同一バッジタイプで submitted/under_review の申請は1件のみ
CREATE UNIQUE INDEX idx_badge_applications_active_per_company_type
  ON badge_applications(company_id, badge_type)
  WHERE status IN ('submitted', 'under_review');
```

**検証:** `supabase db reset` でマイグレーション成功確認。部分ユニーク制約のテスト。

**コミットポイント:** Step 2 完了後

### Step 3: badge-documents ストレージバケット作成

**ファイル:** `supabase/migrations/20260316100003_create_badge_documents_bucket.sql`

```sql
-- バッジ申請書類用ストレージバケット
-- パス構造: {applicationId}/{filename}.{ext}
-- アクセス: service_role のみ（RLS で public アクセスなし）
-- 書類は審査完了後に即削除

INSERT INTO storage.buckets (id, name, public)
VALUES ('badge-documents', 'badge-documents', false)
ON CONFLICT (id) DO NOTHING;

-- RLS: 管理者のみダウンロード可（Signed URL 経由）
-- アップロードは API Route から service_role で実行
-- ポリシーは設定しない（全て service_role 経由）
```

**検証:** Supabase Dashboard でバケット存在確認。

**コミットポイント:** Step 3 完了後

### Step 4: TypeScript 型定義追加

**ファイル:** `src/types/domain.ts`（変更）

```typescript
// 追加する型定義

export type BadgeType =
  | 'identity'
  | 'corporate'
  | 'construction_license'
  | 'insurance'
  | 'ccus'
  | 'greensite'
  | 'antisocial'

export type NewBadgeType =
  | 'corporate'
  | 'construction_license'
  | 'insurance'
  | 'ccus'
  | 'greensite'

export type BadgeStatus = 'none' | 'pending' | 'verified' | 'expired'

export type BadgeApplicationStatus = 'submitted' | 'under_review' | 'approved' | 'rejected'

export interface CompanyBadge {
  id: string
  companyId: string
  badgeType: NewBadgeType
  status: BadgeStatus
  verifiedAt: Date | null
  expiresAt: Date | null
  metadata: Record<string, unknown>
  createdAt: Date
  updatedAt: Date
}

export interface BadgeApplication {
  id: string
  companyId: string
  badgeType: NewBadgeType
  status: BadgeApplicationStatus
  applicantUserId: string
  formData: Record<string, unknown>
  documentUrls: string[]
  reviewerAdminId: string | null
  reviewedAt: Date | null
  rejectionReason: string | null
  adminNotes: string | null
  createdAt: Date
  updatedAt: Date
}

// 統一バッジビュー（7種全て）
export interface UnifiedBadgeInfo {
  badgeType: BadgeType
  status: BadgeStatus
  verifiedAt: Date | null
  expiresAt: Date | null
  isExpired: boolean
  isGracePeriod: boolean  // 期限切れ後1ヶ月以内（グレーアウト表示だがフィルターに残る）
}
```

**NotificationType に追加:**

```typescript
// 既存の NotificationType に追加
| 'badge_application_submitted'   // 管理者向け: 新しい申請
| 'badge_application_approved'    // 企業向け: バッジ承認
| 'badge_application_rejected'    // 企業向け: バッジ差し戻し
| 'badge_expiring'                // 企業向け: バッジ期限切れ30日前
```

**検証:** `npm run type-check` 通過。

**コミットポイント:** Step 4 完了後

### Step 5: ID prefix 追加

**ファイル:** `src/lib/id.ts`（変更）

```typescript
// ID_PREFIXES に追加
companyBadge: 'cbdg',
badgeApplication: 'bapp',
```

**PREFIXED_ID_REGEX の確認:** 現行 regex `/^[a-z]{3,4}_[A-Za-z0-9]{22}$/` で `cbdg` (4文字) は対応済み。

**検証:** `isValidPrefixedId('cbdg_xxxxx...', 'cbdg')` が true を返すことを確認。

**コミットポイント:** Step 5 完了後

### Step 6: ストレージ設定 + バッジヘルパー関数

**ファイル:** `src/lib/supabase/storage.ts`（変更）

```typescript
// STORAGE_BUCKETS に追加
BADGE_DOCUMENTS: 'badge-documents',

// ALLOWED_BADGE_DOCUMENT_TYPES 追加
export const ALLOWED_BADGE_DOCUMENT_TYPES = [
  'image/jpeg',
  'image/png',
  'application/pdf',
] as const

// パスビルダー追加（パストラバーサル防止付き）
export function buildBadgeDocumentPath(
  applicationId: string,
  filename: string
): string {
  // パストラバーサル防止: パス区切り・相対パス文字を除去
  const sanitized = filename
    .replace(/[/\\]/g, '_')      // パス区切り除去
    .replace(/\.\./g, '_')       // 相対パス除去
    .replace(/^\.+/, '')         // 先頭ドット除去
    .slice(0, 255)               // ファイル名長制限
  // 衝突回避: タイムスタンプ付きプレフィックス
  const ts = Date.now()
  return `${applicationId}/${ts}_${sanitized}`
}
```

**ファイル:** `src/lib/badges/helpers.ts`（新規）

```typescript
// DB行 → レスポンス変換
export function companyBadgeRowToResponse(row: Record<string, unknown>): CompanyBadge
export function badgeApplicationRowToResponse(row: Record<string, unknown>): BadgeApplication

// バッジステータス判定
export function isBadgeExpired(expiresAt: Date | null): boolean
export function isBadgeInGracePeriod(expiresAt: Date | null): boolean  // 期限切れ後30日以内

// バッジタイプのラベル（日本語）
export const BADGE_TYPE_LABELS: Record<BadgeType, string> = {
  identity: '本人確認済',
  corporate: '法人確認済',
  construction_license: '建設業許可',
  insurance: '保険加入',
  ccus: 'CCUS登録',
  greensite: 'グリーンサイト',
  antisocial: '反社チェック済',
}
```

**検証:** ヘルパー関数の単体テスト作成・通過。`npm run type-check` 通過。

**コミットポイント:** Step 6 完了後 `feat(task47-1): add badge DB schema, types, and storage foundation`

---

## テスト計画

### ユニットテスト
- `companyBadgeRowToResponse`: snake_case → camelCase 変換
- `badgeApplicationRowToResponse`: 同上
- `isBadgeExpired`: 期限前/当日/期限後の判定
- `isBadgeInGracePeriod`: 期限切れ後30日以内の判定
- `BADGE_TYPE_LABELS`: 全7タイプにラベルが定義されていること
- `buildBadgeDocumentPath`: パス生成の正確性
- `isValidPrefixedId`: `cbdg_*` / `bapp_*` の検証

### マイグレーションテスト
- `supabase db reset` 成功
- company_badges: UNIQUE 制約の動作確認
- badge_applications: 部分ユニーク制約（同一企業×同一タイプで active 申請1件のみ）の動作確認
- CHECK 制約: 不正な badge_type / status が拒否されることを確認

---

## 実装レビュー（2026-03-17）

### 結果
- 全6ステップ実装完了（TDD: テスト先行で実装）
- テスト: 147ファイル / 2138テスト 全通過
- 型チェック: 変更ファイルにエラーなし
- lint: 変更ファイルにエラーなし

### 実装ファイル
- `supabase/migrations/20260316100001_create_company_badges.sql`
- `supabase/migrations/20260316100002_create_badge_applications.sql`
- `supabase/migrations/20260316100003_create_badge_documents_bucket.sql`
- `src/types/domain.ts` — BadgeType, NewBadgeType, BadgeStatus, BadgeApplicationStatus, CompanyBadge, BadgeApplication, UnifiedBadgeInfo, NotificationType追加
- `src/lib/id.ts` — companyBadge: 'cbdg', badgeApplication: 'bapp' 追加
- `src/lib/supabase/storage.ts` — BADGE_DOCUMENTS バケット、buildBadgeDocumentPath、ALLOWED_BADGE_DOCUMENT_TYPES 追加
- `src/lib/badges/helpers.ts` — Row/Response型、変換関数、isBadgeExpired、isBadgeInGracePeriod、BADGE_TYPE_LABELS
- `src/lib/notifications/templates.ts` — badge_application_submitted/approved/rejected, badge_expiring 追加
- `src/lib/notifications/line-templates.ts` — 同上

### テストファイル
- `src/lib/id.test.ts` — cbdg/bapp プレフィックスの検証追加
- `src/lib/badges/helpers.test.ts` — 12テスト新規
- `src/lib/supabase/storage.test.ts` — 11テスト新規
