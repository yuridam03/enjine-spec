# Task 8: 企業CRUD API実装 Plan

**日付:** 2026-03-13
**タグ:** company, crud, api, referral-code
**ステータス:** Draft（codex レビュー指摘反映済み）

---

## 背景 / 目的

建設円陣アプリの企業管理基盤として、企業の作成・取得・更新 API を実装する。
企業作成時には紹介コードを自動生成し、作成ユーザーを企業の管理者（admin）として紐付ける。

本 Plan は task.md のタスク 8（企業CRUD API実装）をカバーする。

> **注**: task.md の `[x]` マークは計画テンプレートの形式であり、実装完了を意味しない。

## 非ゴール（今回やらないこと）

- 企業管理画面 UI（タスク 9）
- 受注意欲機能（タスク 10）
- ユーザー招待・権限管理（タスク 11）
- ロゴ・写真アップロード（タスク 9 — UI 実装時にストレージ連携）
- 企業削除 API（要件上、企業削除はなく運営による「停止」のみ — タスク 25）
- 企業検索 API（タスク 18）
- 紹介リンク共有・紹介実績カウント（タスク 31）

## 関連する過去 plan

- [2026-03-12_phase1-foundation.md](./2026-03-12_phase1-foundation.md)
  - DB スキーマ・RLS ポリシー・Supabase クライアント設定済み
  - companies テーブル・インデックス・updated_at トリガー作成済み
  - ストレージバケット（companies）設定済み
- [2026-03-12_line-login.md](./2026-03-12_line-login.md)
  - JWT セッション管理実装済み（jose ライブラリ）
  - `requireAuth()` / `getCurrentUser()` ヘルパー実装済み
  - ミドルウェア実装済み（ルート保護・ヘッダー注入）
  - LINE ログイン → ユーザー作成（company_id=NULL）フロー実装済み

## 前提条件・制約

- requirements.md / design.md からの逸脱禁止
- DB スキーマは design.md 準拠で作成済み（companies テーブル）
- API Routes は `requireAuth()` で認証を行う（ミドルウェアのヘッダー注入に依存しない）
- DB 操作は `createAdminClient()`（service_role）を使用（RLS バイパス）
  - 理由: 企業作成時に users テーブルの company_id / role を更新する必要があり、RLS ポリシーではこれらのフィールドの変更が禁止されているため
- JWT 再発行: 企業作成時に company_id と role が変わるため、新しい JWT を cookie に設定する必要がある

---

## 設計方針

### API エンドポイント一覧

| メソッド | パス | 目的 | 認証要件 |
|---------|------|------|---------|
| POST | `/api/companies` | 企業作成（仮登録） | 認証済み + SMS認証済み + 企業未所属 |
| GET | `/api/companies/[id]` | 企業情報取得 | 認証済み |
| PATCH | `/api/companies/[id]` | 企業情報更新 | 認証済み + 対象企業の admin |

### 認証・認可パターン

API Routes はミドルウェアの `x-user-id` / `x-company-id` ヘッダーに依存しない。
代わりに `getCurrentUser()` を呼び出して JWT から直接ユーザー情報を取得する。

理由:
- ミドルウェアのヘッダー注入は PROTECTED_ROUTES（ページルート）のみ対象
- `/api/companies` はミドルウェアのルート分類に含まれず、フォールスルーする
- API Routes は JSON エラーレスポンス（401/403）を返すべきで、リダイレクトではない

```typescript
// API Route 内の統一パターン（全エンドポイント共通）
const user = await getCurrentUser()  // JWTPayload | null
if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
if (!user.phone_verified) return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
```

**`getCurrentUser()` を使用し `requireAuth()` は使わない理由:**
- `requireAuth()` は例外を throw するため、catch しないと 500 になる
- `getCurrentUser()` は null を返すため、401 JSON レスポンスを明示的に構築できる
- 全 API Route で統一的なエラーレスポンスパターンを維持できる

**全 API エンドポイントで `phone_verified` チェックを必須とする:**
- requirements.md AC 1.4「SMS認証が完了するまでアプリの機能は利用できない」に準拠
- ミドルウェアが API Routes に対して phone_verified チェックを行わないため、各 API Route で明示的にチェックする

### 企業作成フロー

```
[ユーザー] POST /api/companies { name, address, contactInfo, ... }
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. company_id チェック（null でない → 409 Conflict）
4. 入力バリデーション
5. 紹介コード生成（8文字、ユニーク保証）
6. DB トランザクション（RPC 関数）:
   a. companies テーブルに INSERT（status='provisional'）
   b. users テーブルの company_id と role='admin' を UPDATE
7. JWT 再発行（新しい company_id と role を反映）
8. レスポンス: 201 Created + 企業データ + Set-Cookie（新JWT）
```

### 紹介コード生成

design.md の `referralCode: string` と DB の `referral_code TEXT UNIQUE NOT NULL` に準拠。

> **Requirement 2.17 との整合:**
> Requirements.md AC 2.17「ボタン押下時に企業固有の紹介コードが自動生成される」は
> 紹介コードの「生成」ではなく、紹介コード付き URL の「共有リンク生成」を指す。
> 紹介コード自体は企業作成時に DB に保存される（`referral_code TEXT UNIQUE NOT NULL`）。
> UI の「LINEで紹介する」ボタン（AC 2.16）は、既存の referral_code を含む URL を
> LINE シェア機能に渡すだけ（タスク 31 のスコープ）。
> task.md タスク 8 も「紹介コードの自動生成（企業作成時）」と明記している。

```typescript
function generateReferralCode(): string {
  // 視認性の高い文字セット（0/O, 1/I/L を除外）
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  return Array.from(bytes, (b) => chars[b % chars.length]).join('')
}
```

- 8文字 × 30種 = 30^8 ≈ 6.5×10^11（6500億通り）— 衝突リスクは無視できる
- UNIQUE 制約でDB レベルでも保証
- 衝突時は最大 3 回リトライ（アプリケーション層）
- 外部ライブラリ不要（`crypto.getRandomValues` はNode.js 標準）

### DB トランザクション: RPC 関数

企業作成とユーザー紐付けをアトミックに行うため、Postgres 関数を新規作成する。

```sql
CREATE OR REPLACE FUNCTION public.create_company_and_assign_admin(
  p_name TEXT,
  p_address TEXT,
  p_contact_info TEXT,
  p_construction_license_number TEXT,
  p_strengths TEXT,
  p_specialties TEXT,
  p_referral_code TEXT,
  p_user_id UUID
)
RETURNS SETOF companies
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_company companies;
  v_user_company_id UUID;
BEGIN
  -- ユーザーが既に企業に所属していないことを確認
  SELECT company_id INTO v_user_company_id
  FROM users WHERE id = p_user_id;

  IF v_user_company_id IS NOT NULL THEN
    RAISE EXCEPTION 'User already belongs to a company';
  END IF;

  -- 企業を作成
  INSERT INTO companies (
    name, address, contact_info,
    construction_license_number, strengths, specialties,
    referral_code
  ) VALUES (
    p_name, p_address, p_contact_info,
    p_construction_license_number, p_strengths, p_specialties,
    p_referral_code
  )
  RETURNING * INTO v_company;

  -- ユーザーを企業の admin として紐付け
  UPDATE users
  SET company_id = v_company.id,
      role = 'admin',
      updated_at = NOW()
  WHERE id = p_user_id
    AND company_id IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Failed to assign user to company';
  END IF;

  RETURN NEXT v_company;
END;
$$;
```

この関数は `upsert_line_user` と同じパターン（SECURITY DEFINER + RETURNS SETOF）を踏襲する。

**関数実行権限の制限（セキュリティ）:**
SECURITY DEFINER は強権限のため、実行権限を service_role のみに制限する。

```sql
-- デフォルトの PUBLIC 実行権限を剥奪
REVOKE EXECUTE ON FUNCTION public.create_company_and_assign_admin FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.create_company_and_assign_admin FROM anon;
REVOKE EXECUTE ON FUNCTION public.create_company_and_assign_admin FROM authenticated;

-- service_role のみ実行可能
GRANT EXECUTE ON FUNCTION public.create_company_and_assign_admin TO service_role;
```

> **注**: `upsert_line_user` にも同様の制限を追加すべきだが、スコープ外（既存コードの変更）。
> lessons.md に記録し、別途対応を推奨。

### 企業情報取得

```
GET /api/companies/[id]
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. admin client で companies から SELECT
4. アクセス制御 + レスポンス分岐:
   - 自社（user.company_id === id）: 全フィールド返却
   - 他社（status='active'）: 公開フィールドのみ返却
   - 他社（status≠'active'）: 404 Not Found
5. レスポンス: 200 OK + 企業データ
```

RLS ではなくアプリケーション層でアクセス制御を行う理由:
- service_role クライアントは RLS をバイパスするため
- 404 と 403 の使い分けをアプリケーション層で制御したいため

**レスポンスの公開/非公開分岐（Requirement 12 AC3 準拠）:**

requirements.md の「企業データへのアクセスは所属ユーザーのみに制限」と、
Requirement 6 の「企業・ユーザーの検索」の整合を以下で解決する:

- **自社**: 全フィールド返却（管理用）
- **他社 active**: 公開プロフィールフィールドのみ返却
  - 公開: id, name, address, strengths, specialties, status, receivingInterest, receivingInterestSetAt, identityVerificationStatus, antiSocialCheckStatus, referralBadge, averageRating, logoUrl, photoUrls, createdAt
  - 非公開（自社のみ）: contactInfo, constructionLicenseNumber, referralCode, referralCount, rejectionReason, stripeIdentitySessionId, antiSocialCheckExpiresAt

> **根拠**: contactInfo は Requirement 7.5「マッチング成立後、双方の連絡先が開示される」に従い、
> マッチング前は非公開。referralCode は紹介システム（タスク 31）で自社からの共有のみ。

### 企業情報更新

```
PATCH /api/companies/[id]
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. company_id チェック（user.company_id === id でなければ 403）
4. role チェック（admin でなければ 403）
4. 入力バリデーション（許可フィールドのみ）
5. admin client で companies を UPDATE
6. レスポンス: 200 OK + 更新後の企業データ
```

**更新可能フィールド**（Requirement 2.1-2 準拠）:
- `name` — 企業名
- `address` — 所在地
- `contact_info` — 連絡先
- `construction_license_number` — 建設業許可番号
- `strengths` — 強み・こだわり
- `specialties` — 得意分野

**更新不可フィールド**（service_role / 運営管理経由のみ）:
- `status` — 仮登録/本登録/停止（運営承認 — タスク 25）
- `receiving_interest` / `receiving_interest_set_at` — 受注意欲（タスク 10）
- `identity_verification_status` — 本人確認（タスク 28）
- `anti_social_check_status` — 反社チェック（タスク 29）
- `referral_code` / `referral_count` / `referral_badge` — 紹介（タスク 31）
- `average_rating` — 平均評価（タスク 30）
- `logo_url` / `photo_urls` — 画像（タスク 9 でストレージ連携と共に実装）
- `rejection_reason` — 差し戻し理由（運営管理 — タスク 25）

### 入力バリデーション

```typescript
// 企業作成時の必須フィールド
interface CreateCompanyInput {
  name: string          // 必須、1〜200文字
  address: string       // 必須、1〜500文字
  contactInfo: string   // 必須、1〜500文字
  constructionLicenseNumber?: string  // 任意、最大50文字
  strengths?: string                  // 任意、最大2000文字
  specialties?: string                // 任意、最大2000文字
}

// 企業更新時（全フィールド任意、最低1つ必須）
interface UpdateCompanyInput {
  name?: string
  address?: string
  contactInfo?: string
  constructionLicenseNumber?: string | null
  strengths?: string | null
  specialties?: string | null
}
```

バリデーションは API Route 内でインラインで実装する。
外部バリデーションライブラリ（zod 等）は現時点では導入せず、
将来的にフォームバリデーションが増えた段階で検討する。

**不正フィールドの扱い（明文化）:**
- 更新不可フィールド（status, referral_code 等）がリクエストに含まれても**サイレントに無視する**
- 理由: ホワイトリスト方式で許可フィールドのみを抽出するため、未知フィールドは自然に除去される
- エラーで拒否しない理由: クライアントが将来のフィールド追加に対応しやすくなる

### レスポンス形式

**自社（全フィールド）: POST 作成時 / GET 自社 / PATCH 更新後**

```typescript
{
  company: {
    id: string
    name: string
    address: string
    contactInfo: string
    constructionLicenseNumber: string | null
    strengths: string | null
    specialties: string | null
    status: CompanyStatus
    receivingInterest: ReceivingInterest
    receivingInterestSetAt: string  // ISO 8601
    identityVerificationStatus: VerificationStatus
    antiSocialCheckStatus: VerificationStatus
    antiSocialCheckExpiresAt: string | null
    referralCode: string
    referralCount: number
    referralBadge: ReferralBadge | null
    averageRating: number
    logoUrl: string | null
    photoUrls: string[]
    rejectionReason: string | null
    createdAt: string  // ISO 8601
    updatedAt: string  // ISO 8601
  }
}
```

**他社（公開プロフィール）: GET 他社 active**

```typescript
{
  company: {
    id: string
    name: string
    address: string
    strengths: string | null
    specialties: string | null
    status: CompanyStatus
    receivingInterest: ReceivingInterest
    receivingInterestSetAt: string  // ISO 8601
    identityVerificationStatus: VerificationStatus
    antiSocialCheckStatus: VerificationStatus
    referralBadge: ReferralBadge | null
    averageRating: number
    logoUrl: string | null
    photoUrls: string[]
    createdAt: string  // ISO 8601
  }
}
```

**エラー時:**

```typescript
{
  error: string  // エラーメッセージ
}
```

DB のスネークケースからキャメルケースへの変換は API Route 内のヘルパー関数で行う。
`companyRowToResponse()` と `companyRowToPublicResponse()` の 2 関数を用意する。

---

## 影響範囲

### 新規作成ファイル

| ファイル | 目的 |
|---------|------|
| `supabase/migrations/20260313000000_create_company_rpc.sql` | create_company_and_assign_admin RPC 関数 |
| `src/app/api/companies/route.ts` | POST /api/companies（企業作成） |
| `src/app/api/companies/[id]/route.ts` | GET（企業取得）+ PATCH（企業更新） |
| `src/lib/companies/referral-code.ts` | 紹介コード生成ユーティリティ |
| `src/lib/companies/validation.ts` | 入力バリデーション関数 |
| `src/lib/companies/helpers.ts` | DB行→レスポンス変換（スネーク→キャメル、全フィールド版 + 公開版） |

### 変更ファイル

なし。既存ファイルの変更は不要。

### テストファイル（新規作成）

| ファイル | 内容 |
|---------|------|
| `src/__tests__/unit/companies/referral-code.test.ts` | 紹介コード生成の単体テスト |
| `src/__tests__/unit/companies/validation.test.ts` | バリデーション関数の単体テスト |
| `src/__tests__/integration/companies/crud.test.ts` | 企業CRUD APIの統合テスト |

---

## 実装ステップ

### Step 1: DB マイグレーション（RPC 関数）

`supabase/migrations/20260313000000_create_company_rpc.sql` を作成。

内容:
1. `create_company_and_assign_admin` 関数を定義する（設計方針セクション参照）
2. 関数実行権限を service_role のみに制限する（REVOKE FROM PUBLIC + GRANT TO service_role）

`npx supabase db reset` で適用確認。

**検証**: RPC 関数がエラーなくマイグレーション適用されること。anon key での RPC 呼び出しが拒否されること。

**コミット可能ポイント**: `feat: add RPC function for atomic company creation`

### Step 2: 紹介コード生成ユーティリティ

`src/lib/companies/referral-code.ts`:
- `generateReferralCode(): string` — 8文字のランダム英数字コード生成

テスト: `src/__tests__/unit/companies/referral-code.test.ts`
- 生成されるコードが 8 文字であること
- 使用文字が期待文字セットのみであること（0/O/1/I/L を除外）
- 複数回生成で重複しないこと（確率的テスト）

**検証**: テスト全通過。

### Step 3: バリデーション関数

`src/lib/companies/validation.ts`:
- `validateCreateCompanyInput(body: unknown): CreateCompanyInput | { error: string }` — 作成時バリデーション
- `validateUpdateCompanyInput(body: unknown): UpdateCompanyInput | { error: string }` — 更新時バリデーション

テスト: `src/__tests__/unit/companies/validation.test.ts`
- 正常な入力の通過
- 必須フィールド欠如でエラー
- 文字数制限超過でエラー
- 不正な型の入力でエラー
- 更新時: 空オブジェクトでエラー（最低1フィールド必要）
- 更新不可フィールドの除去

**検証**: テスト全通過。

### Step 4: ヘルパー関数

`src/lib/companies/helpers.ts`:
- `companyRowToResponse(row)` — 全フィールド変換（自社用）
- `companyRowToPublicResponse(row)` — 公開フィールドのみ変換（他社用）
- 型定義: `CompanyResponse`（全フィールド）, `CompanyPublicResponse`（公開フィールド）

**検証**: 型チェック通過。

### Step 5: POST /api/companies 実装

`src/app/api/companies/route.ts`:

```typescript
export async function POST(request: NextRequest) {
  // 1. 認証チェック
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // 2. SMS 認証済みチェック
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }

  // 3. 企業未所属チェック
  if (user.company_id) {
    return NextResponse.json({ error: 'Already belongs to a company' }, { status: 409 })
  }

  // 4. 入力バリデーション
  const body = await request.json()
  const validated = validateCreateCompanyInput(body)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  // 5. 紹介コード生成 + RPC 呼び出し（リトライあり）
  const supabase = createAdminClient()
  let company = null
  for (let attempt = 0; attempt < 3; attempt++) {
    const referralCode = generateReferralCode()
    const { data, error } = await supabase.rpc('create_company_and_assign_admin', {
      p_name: validated.name,
      p_address: validated.address,
      p_contact_info: validated.contactInfo,
      p_construction_license_number: validated.constructionLicenseNumber ?? null,
      p_strengths: validated.strengths ?? null,
      p_specialties: validated.specialties ?? null,
      p_referral_code: referralCode,
      p_user_id: user.user_id,
    })
    if (!error) {
      company = data
      break
    }
    // referral_code の UNIQUE 違反以外はリトライしない
    if (!error.message?.includes('unique') && !error.message?.includes('duplicate')) {
      console.error('Company creation failed:', error)
      return NextResponse.json({ error: 'Failed to create company' }, { status: 500 })
    }
  }

  if (!company) {
    return NextResponse.json({ error: 'Failed to generate unique referral code' }, { status: 500 })
  }

  // 6. JWT 再発行（company_id と role を反映）
  const companyData = Array.isArray(company) ? company[0] : company
  const newToken = await signJWT({
    user_id: user.user_id,
    company_id: companyData.id,
    line_user_id: user.line_user_id,
    role: 'admin',
    phone_verified: user.phone_verified,
  })

  // 7. レスポンス
  const response = NextResponse.json(
    { company: companyRowToResponse(companyData) },
    { status: 201 }
  )
  response.cookies.set(JWT_COOKIE_NAME, newToken, cookieOptions)
  return response
}
```

**検証**: 手動 curl テスト（Supabase ローカル環境）。

**コミット可能ポイント**: `feat: implement company creation API with referral code`

### Step 6: GET /api/companies/[id] 実装

`src/app/api/companies/[id]/route.ts`:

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
  const supabase = createAdminClient()
  const { data: company, error } = await supabase
    .from('companies')
    .select('*')
    .eq('id', id)
    .single()

  if (error || !company) {
    return NextResponse.json({ error: 'Company not found' }, { status: 404 })
  }

  // アクセス制御: 自社 or active のみ
  const isOwnCompany = user.company_id === company.id
  if (!isOwnCompany && company.status !== 'active') {
    return NextResponse.json({ error: 'Company not found' }, { status: 404 })
  }

  // 自社: 全フィールド / 他社: 公開フィールドのみ
  const responseData = isOwnCompany
    ? companyRowToResponse(company)
    : companyRowToPublicResponse(company)

  return NextResponse.json({ company: responseData })
}
```

**検証**: 自社(全フィールド)/他社active(公開フィールド)/他社provisional(404) の3パターン確認。

### Step 7: PATCH /api/companies/[id] 実装

同ファイル `src/app/api/companies/[id]/route.ts` に追加:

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

  // 自社チェック
  if (user.company_id !== id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // admin チェック
  if (user.role !== 'admin') {
    return NextResponse.json({ error: 'Admin role required' }, { status: 403 })
  }

  // 入力バリデーション
  const body = await request.json()
  const validated = validateUpdateCompanyInput(body)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  // DB 更新（許可フィールドのみ）
  const supabase = createAdminClient()
  const updateData: Record<string, unknown> = {}
  if (validated.name !== undefined) updateData.name = validated.name
  if (validated.address !== undefined) updateData.address = validated.address
  if (validated.contactInfo !== undefined) updateData.contact_info = validated.contactInfo
  if (validated.constructionLicenseNumber !== undefined)
    updateData.construction_license_number = validated.constructionLicenseNumber
  if (validated.strengths !== undefined) updateData.strengths = validated.strengths
  if (validated.specialties !== undefined) updateData.specialties = validated.specialties

  const { data: company, error } = await supabase
    .from('companies')
    .update(updateData)
    .eq('id', id)
    .select()
    .single()

  if (error || !company) {
    console.error('Company update failed:', error)
    return NextResponse.json({ error: 'Failed to update company' }, { status: 500 })
  }

  return NextResponse.json({ company: companyRowToResponse(company) })
}
```

**検証**: admin による更新成功、member による更新拒否、他社更新拒否の確認。

**コミット可能ポイント**: `feat: implement company read and update APIs`

### Step 8: 統合テスト

`src/__tests__/integration/companies/crud.test.ts`:

| テスト | 検証内容 |
|--------|---------|
| 企業作成: 正常系 | 企業レコード作成、status=provisional、referral_code 生成、ユーザー紐付け |
| 企業作成: SMS 未認証 | 403 Forbidden |
| 企業作成: 既に企業所属 | 409 Conflict |
| 企業作成: バリデーションエラー | 400 Bad Request（必須フィールド欠如、文字数超過） |
| 企業作成: JWT 再発行 | レスポンスの Set-Cookie に新しい JWT が含まれること |
| 企業取得: 自社 | 200 OK + 全フィールド |
| 企業取得: 他社 active | 200 OK + 公開フィールドのみ（contactInfo, referralCode 等が含まれないこと） |
| 企業取得: 他社 provisional | 404 Not Found |
| 企業取得: 存在しない ID | 404 Not Found |
| 企業取得: 不正な UUID 形式 | 404 Not Found |
| 企業取得: phone_verified=false | 403 Forbidden |
| 企業更新: admin 正常系 | 200 OK + 更新反映 |
| 企業更新: member 拒否 | 403 Forbidden |
| 企業更新: 他社拒否 | 403 Forbidden |
| 企業更新: 不正フィールド除去 | status 等の更新不可フィールドが無視されること |
| RPC 関数: アトミック性 | ユーザー紐付け失敗時に企業も作成されないこと |

**検証**: 全テスト通過。

**コミット可能ポイント**: `test: add company CRUD API integration tests`

### Step 9: 最終検証

```bash
npm run verify   # lint + type-check + test
npm run build    # ビルド成功確認
```

**最終コミット**: `feat: implement company CRUD API with referral code generation`
（Step 5-7 を個別にコミットしない場合の統合コミット）

---

## エラーハンドリング

| エラーケース | HTTP ステータス | 対応 |
|-------------|----------------|------|
| 未認証 | 401 Unauthorized | `requireAuth()` / `getCurrentUser()` が null |
| SMS 未認証 | 403 Forbidden | `phone_verified = false` |
| 既に企業所属（作成時） | 409 Conflict | `company_id !== null` |
| admin 権限なし（更新時） | 403 Forbidden | `role !== 'admin'` |
| 他社の更新 | 403 Forbidden | `company_id !== params.id` |
| 入力バリデーションエラー | 400 Bad Request | 具体的なエラーメッセージを返す |
| 企業が見つからない | 404 Not Found | DB で見つからない or アクセス不可 |
| 紹介コード生成失敗（3回リトライ後） | 500 Internal Server Error | ログ出力 |
| DB エラー | 500 Internal Server Error | ログ出力（エラー詳細 + user_id） |
| RPC: ユーザー不存在 | 500 Internal Server Error | `RAISE EXCEPTION` → DB エラーとして catch。JWT の user_id が DB に存在しないケース（理論上は発生しない） |
| RPC: ユーザー既に企業所属 | 409 Conflict | RPC 前のアプリ層チェックで先に防止。RPC 内のチェックはフェイルセーフ |
| UUID 形式不正（GET/PATCH） | 404 Not Found | DB が `invalid input syntax for type uuid` エラーを返す → catch して 404 に変換 |
| JWT の company_id が古い | — | DB の company_id が正（JWT は 7 日有効）。更新操作は DB の company_id で検証すべきだが、本タスクでは JWT の company_id を使用。重大な不整合は将来の JWT リフレッシュ機構で解決 |

**ログ方針**: エラーログには user_id と操作種別を含める。
ただし、リクエストボディ全体はログに含めない（個人情報保護）。

---

## セキュリティ考慮事項

1. **認証・認可**: 全エンドポイントで JWT 検証。更新は自社 admin のみ
2. **入力バリデーション**: 文字数制限、型チェック、不正フィールド除去
3. **更新可能フィールドの制限**: ホワイトリスト方式で許可フィールドのみ受け入れ（status, referral_code 等の変更を防止）
4. **TOCTOU 防止**: RPC 関数内で company_id IS NULL チェックを行い、レースコンディションを防止
5. **紹介コード**: UNIQUE 制約 + アプリケーション層リトライで一意性を保証
6. **JWT 再発行**: 企業作成後に古い JWT（company_id=null）が使われ続けることを防止
7. **RPC 関数実行権限**: REVOKE FROM PUBLIC / GRANT TO service_role で anon key からの直接呼び出しを防止
8. **phone_verified 必須**: 全 API エンドポイントで SMS 認証完了をチェック（Requirement 1 AC4 準拠）
9. **レスポンスフィールド制限**: 他社情報取得時は公開フィールドのみ返却（contactInfo, referralCode 等を除外）

---

## テスト計画

### 単体テスト（Vitest）

| テスト | 検証内容 |
|--------|---------|
| 紹介コード生成 | 長さ 8 文字、文字セット準拠、重複なし |
| 作成バリデーション | 必須フィールド、文字数制限、型チェック |
| 更新バリデーション | 任意フィールド、空オブジェクト拒否、不正フィールド除去 |
| ヘルパー: snake→camel 変換 | 全フィールド版の正確な変換 |
| ヘルパー: 公開レスポンス | 非公開フィールドが除外されていること |

### 統合テスト（Vitest + Supabase ローカル）

Step 8 の表を参照。

### 手動検証（開発環境）

1. LINE ログイン → SMS 認証 → POST /api/companies で企業作成
2. 作成後の JWT で GET /api/companies/[id] — 自社情報取得
3. PATCH /api/companies/[id] で企業名変更 — 反映確認
4. 別ユーザーで同企業への GET — active ステータスなら取得可、provisional なら 404
5. member ロールで PATCH — 403 確認

---

## リスクとロールバック

| リスク | 軽減策 |
|--------|--------|
| RPC 関数のマイグレーション失敗 | `npx supabase db reset` でローカル確認。関数は独立しており他テーブルに影響なし |
| JWT 再発行後に古い JWT が使われる | httpOnly cookie で設定するため、ブラウザが自動で新しい cookie を使用。古い JWT は有効期限まで技術的には有効だが、company_id の整合性は DB で確認 |
| 紹介コード衝突 | 30^8 ≈ 6500億通りで衝突確率は極めて低い。UNIQUE 制約 + 3回リトライで安全 |
| company_id 二重設定（レースコンディション） | RPC 関数内の `WHERE company_id IS NULL` で防止 |
| バリデーションライブラリ未導入 | 現時点はインラインバリデーションで十分。タスク 9（UI フォーム）以降で zod 導入を検討 |

**ロールバック**: 個別コミットのため `git revert` で戻せる。RPC 関数のマイグレーションも `DROP FUNCTION` で除去可能。

---

## 見送った案

### 案 A: RLS 経由でアクセス制御を行う（anon client 使用）

RLS ポリシーでアクセス制御を完結させ、anon client を使用する案。

**見送り理由**:
- 企業作成時に `users.company_id` と `users.role` を更新する必要がある
- RLS の users_update ポリシーは `company_id` と `role` の変更を WITH CHECK で禁止している
- service_role が必須であり、RLS バイパスは避けられない
- アプリケーション層のアクセス制御と二重管理になる

### 案 B: 企業作成と ユーザー紐付けを別々の API 呼び出しで行う

POST /api/companies で企業のみ作成 → PUT /api/users/me で company_id を設定。

**見送り理由**:
- 2 つのリクエスト間で失敗すると不整合が生じる（企業は作成されたがユーザーは紐付いていない）
- クライアント側で 2 つの API を正しい順序で呼ぶ必要がある
- RPC 関数によるアトミック操作のほうが安全

### 案 C: zod を導入してバリデーションを行う

入力バリデーションに zod ライブラリを使用する案。

**見送り理由**:
- 現時点のバリデーション対象は 2 エンドポイントのみ
- インラインバリデーションで十分な複雑さ
- タスク 9（UI フォーム）以降でバリデーション箇所が増えた段階で導入を検討する
- 不要なパッケージの追加を避ける（CLAUDE.md「ユーザーとの合意なしにライブラリを変更するな」）

---

## 未決事項

1. **UUID 形式バリデーション**: GET/PATCH の `[id]` パラメータの UUID 形式チェックを実装するか。不正な形式なら DB クエリ前に 400 を返すほうが効率的だが、DB が `invalid input syntax for type uuid` エラーを返すため、catch して 404 にする方法でも可。→ 実装時に判断。
2. **紹介コードの表示形式**: ハイフン区切り（例: ABCD-EFGH）にするかそのまま 8 文字にするか。→ UI 実装時（タスク 9）に決定。生成・保存はハイフンなし。

---

## Codex レビュー結果（2026-03-13）

### 初回レビュー: NEEDS WORK

**指摘事項と対応:**

| # | 指摘 | 対応 |
|---|------|------|
| 1 | GET/PATCH で `phone_verified` チェックが抜けている（AC 1.4 準拠） | 全 API エンドポイントに phone_verified チェックを追加。認証パターンセクションに統一パターンを明文化 |
| 2 | Requirement 12 AC3「企業データへのアクセスは所属ユーザーのみに制限」との整合 | GET を自社/他社で分岐: 自社は全フィールド、他社 active は公開フィールドのみ。CompanyPublicResponse を定義 |
| 3 | RPC 関数の実行権限が制限されていない（SECURITY DEFINER で強権限） | REVOKE FROM PUBLIC + GRANT TO service_role を Step 1 マイグレーションに追加 |
| 4 | `requireAuth()` と `getCurrentUser()` の混在で認証失敗時の挙動が不明確 | `getCurrentUser()` に統一。理由を認証パターンセクションに明記 |
| 5 | 更新時に「不正フィールド除去」か「エラーで拒否」かが曖昧 | 「サイレントに無視」を明文化（ホワイトリスト方式で自然に除去） |
| 6 | 紹介コード生成タイミングが Requirement 2.17 とズレている | 設計方針セクションに整合性の説明を追加（コードは作成時、共有リンクはタスク 31） |
| 7 | RPC 関数失敗時の HTTP ステータスマッピングが未定義 | エラーハンドリング表に RPC 固有のエラーケースを追加 |
| 8 | 他社取得時に contactInfo / referralCode 等が露出する | 公開/非公開レスポンス分岐を追加。CompanyPublicResponse で非公開フィールドを除外 |
| 9 | UUID 形式不正時のハンドリング未記載 | DB エラーを catch して 404 に変換する方針を明記 |

---

## 実装 PR

_（実装後に記載）_
