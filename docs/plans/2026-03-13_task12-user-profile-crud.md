# Task 12: ユーザープロフィールCRUD実装 Plan

**日付:** 2026-03-13
**タグ:** user, profile, crud, api, ui, qualifications
**ステータス:** Draft（codex レビュー指摘反映済み）

---

## 背景 / 目的

ユーザー（企業に所属する建設業従事者）のプロフィール管理機能を実装する。氏名・職種の登録/編集、保有資格の複数登録をAPIとUI画面で提供する。

Requirement 3（ユーザープロフィール管理）のうち、AC 3.1（氏名、職種の登録・編集）と AC 3.2（保有資格の複数登録）をカバーする。

> **注**: task.md の `[x]` マークは計画テンプレートの形式であり、実装完了を意味しない。

## 非ゴール（今回やらないこと）

- 施工実績CRUD（Task 13 — 施工内容・回数・経験年数の複数レコード管理）
- 対応可能日程管理・カレンダーUI（Task 14）
- ユーザー検索API（Task 18 — 職種・資格・施工実績での検索）
- アバター画像のカスタムアップロード（LINEプロフィールから取得済み。カスタムアバター変更は要件外）
- プロフィールの公開/非公開設定（Req 6 で企業検索結果から閲覧可能。非公開設定の要件なし）

## 関連する過去 plan

- [2026-03-12_phase1-foundation.md](./2026-03-12_phase1-foundation.md)
  - DB スキーマ・RLS ポリシー設定済み
  - users テーブル（job_category TEXT, qualifications TEXT[]）作成済み
  - construction_records テーブル作成済み（Task 13 スコープ）
  - Supabase admin client 設定済み
  - ドメイン型定義済み（`User`, `ConstructionRecord`）
- [2026-03-12_line-login.md](./2026-03-12_line-login.md)
  - JWT セッション管理実装済み（jose ライブラリ）
  - `getCurrentUser()` ヘルパー実装済み
  - ミドルウェア実装済み（`/profile` は PROTECTED_ROUTES に含まれる）
  - LINE ログイン → ユーザー作成（display_name, avatar_url 取得）フロー実装済み
- [2026-03-13_task7-initial-registration-flow.md](./2026-03-13_task7-initial-registration-flow.md)
  - Server Component + Client Component ハイブリッドの UI 設計パターン
  - モバイルファーストのレスポンシブデザイン方針
- [2026-03-13_task8-company-crud-api.md](./2026-03-13_task8-company-crud-api.md)
  - 企業 CRUD API の設計パターン（認証/認可、バリデーション、レスポンス形式）
  - `getCurrentUser()` による API Route 認証パターン
  - admin client（service_role）使用方針
  - インラインバリデーション方針（zod 未導入）
  - snake→camel ヘルパー関数パターン
  - 不正フィールドのサイレント無視（ホワイトリスト方式）

## 前提条件・制約

- requirements.md / design.md からの逸脱禁止
- DB スキーマは design.md 準拠で作成済み（users テーブル）
- API Routes は `getCurrentUser()` で認証を行う（task8 と同じパターン）
- DB 操作は `createAdminClient()`（service_role）を使用（RLS バイパス）
  - 理由: カスタム JWT（jose）を使用しており、Supabase Auth の JWT クレームが RLS 関数（`requesting_user_id()`）に渡らないため
- バリデーションはインラインで実装（zod 未導入、task8 に準拠）
- モバイルファーストのレスポンシブデザイン（Requirement 11）
- 追加 UI ライブラリ不使用（Tailwind CSS のみ、task7 に準拠）
- `phone_verified=true` かつ `company_id` 設定済みのユーザーのみアクセス可（ミドルウェアで `/profile` は保護済み）

---

## 設計方針

### API エンドポイント一覧

| メソッド | パス | 目的 | 認証要件 |
|---------|------|------|---------|
| GET | `/api/users/me` | 自分のプロフィール取得 | 認証済み + SMS認証済み |
| PATCH | `/api/users/me` | 自分のプロフィール更新 | 認証済み + SMS認証済み |
| GET | `/api/users/[id]` | 他ユーザーのプロフィール取得 | 認証済み + SMS認証済み |

### 認証・認可パターン

Task 8 と同じパターンを踏襲。全 API エンドポイントで以下を実施:

```typescript
// API Route 内の統一パターン
const user = await getCurrentUser()
if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
if (!user.phone_verified) {
  return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
}
```

### GET /api/users/me

自分のプロフィール全情報を返す。

```
GET /api/users/me
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. admin client で users.select('*').eq('id', user.user_id).single()
4. userRowToResponse() で変換（phone_number マスク処理含む）
5. レスポンス: 200 OK + ユーザーデータ
```

### PATCH /api/users/me

自分のプロフィールを更新する。

```
PATCH /api/users/me
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. company_id チェック（null → 403 "Company membership required"）
   ※ Requirement 3 は「企業に所属するユーザー」が前提。
   ※ ミドルウェアは /api ルートに company_id チェックを行わないため、API 側で防御。
4. 入力バリデーション
5. admin client で users.update(許可フィールドのみ).eq('id', user.user_id)
6. レスポンス: 200 OK + 更新後のユーザーデータ
```

**`updated_at` の更新**: DB トリガー `set_users_updated_at`（`20260312000002_create_users.sql` で定義済み）が UPDATE 時に自動で `updated_at` を更新するため、アプリケーション側での明示的な設定は不要。

**更新可能フィールド**（Requirement 3.1-2 準拠）:
- `display_name` — 氏名
- `job_category` — 職種（大工・電気工事・配管工等）
- `qualifications` — 保有資格（TEXT[]）

**更新不可フィールド**（system 管理）:
- `id` — UUID（不変）
- `company_id` — 企業所属（招待/登録で管理 — Task 8/11）
- `line_user_id` — LINE ID（不変）
- `phone_number` — 電話番号（SMS 認証で管理 — Task 5/6）
- `phone_verified` — 認証状態（SMS 認証で管理）
- `role` — 権限（admin/member、管理者操作で管理 — Task 11）
- `avatar_url` — アバター（LINE プロフィールから取得 — Task 4）
- `created_at` / `updated_at` — タイムスタンプ（DB 自動管理）

**不正フィールドの扱い**: task8 と同じくサイレントに無視（ホワイトリスト方式）。

### GET /api/users/[id]

他ユーザーのプロフィールを取得する（検索結果からの詳細表示用 — Requirement 6.4）。

```
GET /api/users/[id]
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. UUID フォーマット検証（正規表現で id が有効な UUID か確認。不正 → 400 Bad Request）
4. admin client で users.select('*').eq('id', params.id).single()
5. ユーザーが見つからない → 404
6. アクセス制御 + レスポンス分岐:
   - 自分自身（user.user_id === id）: userRowToResponse()（全フィールド）
   - 他ユーザー:
     a. 対象ユーザーの company_id から companies.status を取得
     b. company_id が null → 404（企業未所属ユーザーは非公開）
     c. status='active' → userRowToPublicResponse()（公開フィールドのみ）
     d. status≠'active'（provisional/suspended）→ 404
7. レスポンス: 200 OK + ユーザーデータ
```

**レスポンスの公開/非公開分岐**（Requirement 12 AC3 + Requirement 6.4 準拠）:

- **自分**: 全フィールド返却（phone_number はマスク済み）
- **他ユーザー（active 企業所属）**: 公開プロフィールフィールドのみ
  - 公開: id, companyId, displayName, avatarUrl, jobCategory, qualifications, createdAt
  - 非公開: phoneNumber, phoneVerified, lineUserId, role, updatedAt

> **根拠**: phoneNumber は Req 7.5「マッチング成立後に連絡先開示」に従い、マッチング前は非公開。
> lineUserId は内部識別子のため一切公開しない。
> role は企業内部情報のため他社には非公開。

### 入力バリデーション

```typescript
interface UpdateProfileInput {
  displayName?: string      // 1〜100文字
  jobCategory?: string      // 1〜100文字（null 許可 = 職種クリア）
  qualifications?: string[] // 各要素1〜100文字、最大50件、空配列OK
}
```

**バリデーション関数の責務**: `validateUpdateProfileInput(body)` は **サニタイズ済みオブジェクト** を返す。不正フィールド（company_id, role 等）はエラーではなく除去。不正な値（型違い、文字数超過等）はエラーで拒否。

バリデーションルール:
- 全フィールド任意、最低1つ必須（空オブジェクトは 400 エラー）
- `displayName`: 必須フィールドのため空文字不可。1〜100文字。trim 処理
- `jobCategory`: null 許可（クリア操作）。**空文字は trim 後に null に変換**（クリア扱い）。値がある場合は1〜100文字。trim 処理
- `qualifications`: 空配列 `[]` を許可（全資格削除）。各要素を trim し、空文字を排除。**入力順序を維持しつつ重複を排除**（先に出現した方を残す）。trim + 空文字排除後に全要素がなくなった場合は `[]`（空配列）として扱う。各要素1〜100文字、最大50件（重複排除・空文字排除後の件数でカウント）

### レスポンス形式

**自分（全フィールド）: GET /api/users/me, PATCH /api/users/me, GET /api/users/[id] (自分)**

```typescript
{
  user: {
    id: string
    companyId: string | null
    displayName: string
    avatarUrl: string | null
    phoneNumber: string | null  // マスク表示: "080-****-1234"
    phoneVerified: boolean
    role: UserRole
    jobCategory: string | null
    qualifications: string[]
    createdAt: string  // ISO 8601
    updatedAt: string  // ISO 8601
  }
}
```

**他ユーザー公開（公開フィールドのみ）: GET /api/users/[id]**

```typescript
{
  user: {
    id: string
    companyId: string | null
    displayName: string
    avatarUrl: string | null
    jobCategory: string | null
    qualifications: string[]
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

DB のスネークケースからキャメルケースへの変換は task8 と同じパターンでヘルパー関数で行う。

### 電話番号マスク処理

Requirement 1 AC 11: 認証済みの電話番号はマスク表示（例：080-\*\*\*\*-1234）

```typescript
function maskPhoneNumber(phone: string | null): string | null {
  if (!phone) return null
  // 11桁の日本携帯番号のみマスク処理
  if (phone.length === 11) {
    return `${phone.slice(0, 3)}-****-${phone.slice(7)}`
  }
  // 11桁でない場合（ハイフン入り等の異常値）: 末尾4桁以外をマスク
  if (phone.length >= 4) {
    return `${'*'.repeat(phone.length - 4)}${phone.slice(-4)}`
  }
  // 極端に短い場合: 全マスク
  return '****'
}
```

- phone_number が null の場合は null をそのまま返す
- 11桁の日本携帯番号フォーマット（070/080/090 prefix）を正規パスとする
- **フォールバック**: 11桁以外の異常値に対しても安全にマスク処理を行う（DB に不正データがあっても生データを漏洩しない）

### UI 設計

#### プロフィールページ（/profile）

Server Component + Client Component ハイブリッド（task7 と同パターン）:

```
/profile (Server Component)
  ├── LINEアバター表示 + 基本情報（読み取り専用）
  │   ├── アバター画像
  │   ├── 電話番号（マスク表示）
  │   └── 所属企業名（参照表示）
  └── ProfileEditForm (Client Component)
       ├── 氏名フィールド（テキスト入力、必須）
       ├── 職種フィールド（テキスト入力、任意）
       └── QualificationsTagInput (資格タグ入力)
```

#### ProfileEditForm コンポーネント

```typescript
// Props
interface ProfileEditFormProps {
  user: {
    displayName: string
    jobCategory: string | null
    qualifications: string[]
  }
}
```

- 各フィールドを初期値で表示
- クライアントサイドバリデーション（必須チェック、文字数制限）
- 「保存」ボタン → `PATCH /api/users/me`
- 多重送信防止（送信中は disabled + ローディング表示）
- 成功時: 成功メッセージ表示 + データ反映
- エラー時: エラーメッセージ表示（400: バリデーション、401/403: セッション切れ → /auth/login、500: サーバーエラー）

#### QualificationsTagInput コンポーネント

資格の複数登録 UI（タグ形式、Requirement 3 AC 2 準拠）:

```typescript
// Props
interface QualificationsTagInputProps {
  value: string[]
  onChange: (qualifications: string[]) => void
  disabled?: boolean
}
```

- テキスト入力フィールド + Enter キーまたは「追加」ボタンで追加
- 追加済み資格をバッジ（タグ）で表示
- 各タグに「×」ボタンで削除
- 重複入力の防止（既に追加済みの場合はエラーメッセージ）
- 最大50件チェック
- 各資格100文字制限
- 空文字入力の無視

#### 職種の入力方式

Requirement 3 AC 1 では「職種（大工・電気工事・配管工等）」と例示。
design.md では `job_category` は TEXT 型。

テキスト入力で実装する。理由:
- design.md が TEXT 型で定義しており、ENUM やマスターテーブルではない
- フリーテキストのほうが多様な職種に対応できる
- 検索機能（Task 18）実装時にセレクトボックス化やサジェストを検討

---

## 影響範囲

### 新規作成ファイル

| ファイル | 目的 |
|---------|------|
| `src/app/api/users/me/route.ts` | GET（自分のプロフィール取得）+ PATCH（プロフィール更新） |
| `src/app/api/users/[id]/route.ts` | GET（他ユーザーのプロフィール取得） |
| `src/lib/users/validation.ts` | プロフィール更新バリデーション関数 |
| `src/lib/users/helpers.ts` | DB行→レスポンス変換（全フィールド版 + 公開版 + マスク処理） |
| `src/app/profile/page.tsx` | プロフィールページ（Server Component） |
| `src/components/profile/ProfileEditForm.tsx` | プロフィール編集フォーム（Client Component） |
| `src/components/profile/QualificationsTagInput.tsx` | 資格タグ入力コンポーネント |

### 変更ファイル

なし。既存ファイルの変更は不要。

### テストファイル（新規作成）

| ファイル | 内容 |
|---------|------|
| `src/__tests__/unit/users/helpers.test.ts` | ヘルパー関数の単体テスト（snake→camel 変換、マスク処理、公開/全フィールド） |
| `src/__tests__/unit/users/validation.test.ts` | バリデーション関数の単体テスト |
| `src/__tests__/unit/components/profile/QualificationsTagInput.test.tsx` | 資格タグ入力の単体テスト |
| `src/__tests__/unit/components/profile/ProfileEditForm.test.tsx` | プロフィール編集フォームの単体テスト |
| `src/__tests__/integration/users/profile.test.ts` | プロフィール CRUD API の統合テスト |

---

## 実装ステップ

### Step 1: ヘルパー関数

`src/lib/users/helpers.ts`:
- `userRowToResponse(row)` — 全フィールド変換（自分用、phone_number マスク処理）
- `userRowToPublicResponse(row)` — 公開フィールドのみ変換（他ユーザー用）
- `maskPhoneNumber(phone: string | null): string | null` — 電話番号マスク処理
- 型定義: `UserResponse`（全フィールド）, `UserPublicResponse`（公開フィールド）

テスト: `src/__tests__/unit/users/helpers.test.ts`
- snake→camel の正確な変換（全フィールド）
- マスク処理: "09012345678" → "090-\*\*\*\*-5678"（11桁正規パス）
- マスク処理: "0901234" → "\*\*\*1234"（11桁未満のフォールバック）
- マスク処理: "123" → "\*\*\*\*"（極端に短い場合）
- phone_number が null の場合 → null
- 公開レスポンスに private フィールド（phoneNumber, phoneVerified, role, updatedAt）が含まれないこと
- qualifications が空配列 `[]` の場合の正確な変換
- UUID バリデーション: 正常な UUID → true、不正な文字列 → false

**検証**: テスト全通過 + 型チェック通過。

**コミットポイント**: `feat: add user profile response helpers with phone masking`

### Step 2: バリデーション関数

`src/lib/users/validation.ts`:
- `validateUpdateProfileInput(body: unknown): UpdateProfileInput | { error: string }` — 更新時バリデーション

テスト: `src/__tests__/unit/users/validation.test.ts`
- 正常な入力の通過（displayName のみ、jobCategory のみ、qualifications のみ、全フィールド）
- 空オブジェクト `{}` でエラー（最低1フィールド必要）
- displayName: 空文字でエラー、101文字超過でエラー
- jobCategory: null 許可（クリア）、101文字超過でエラー
- qualifications: 空配列 OK、各要素の空文字排除、重複排除、101文字超過エラー、51件超過エラー
- 不正な型の入力でエラー（数値、boolean 等）
- 更新不可フィールド（company_id, role, phone_number 等）の除去

**検証**: テスト全通過。

**コミットポイント**: `feat: add user profile update validation`

### Step 3: GET /api/users/me + PATCH /api/users/me

`src/app/api/users/me/route.ts`:

**GET:**
```typescript
export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }

  const supabase = createAdminClient()
  const { data: dbUser, error } = await supabase
    .from('users')
    .select('*')
    .eq('id', user.user_id)
    .single()

  if (error || !dbUser) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  return NextResponse.json({ user: userRowToResponse(dbUser) })
}
```

**PATCH:**
```typescript
export async function PATCH(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  // Requirement 3 は「企業に所属するユーザー」前提
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  const body = await request.json()
  const validated = validateUpdateProfileInput(body)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  // ホワイトリスト方式で許可フィールドのみ抽出
  const updateData: Record<string, unknown> = {}
  if (validated.displayName !== undefined) updateData.display_name = validated.displayName
  if (validated.jobCategory !== undefined) updateData.job_category = validated.jobCategory
  if (validated.qualifications !== undefined) updateData.qualifications = validated.qualifications

  const supabase = createAdminClient()
  const { data: dbUser, error } = await supabase
    .from('users')
    .update(updateData)
    .eq('id', user.user_id)
    .select()
    .single()

  if (error || !dbUser) {
    console.error('Profile update failed:', error)
    return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 })
  }

  return NextResponse.json({ user: userRowToResponse(dbUser) })
}
```

**検証**: 手動 curl テスト（Supabase ローカル環境）。GET でプロフィール取得、PATCH で更新。

**コミットポイント**: `feat: implement user profile read and update APIs`

### Step 4: GET /api/users/[id]

`src/app/api/users/[id]/route.ts`:

**`params: Promise` について**: Next.js 15+（App Router）では動的ルートの params は Promise で提供される。task8 plan と同じパターン。

```typescript
// UUID 検証用ヘルパー（src/lib/users/helpers.ts に追加）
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

  const { id } = await params

  // UUID フォーマット検証（不正な形式は DB クエリ前に拒否）
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid user ID format' }, { status: 400 })
  }

  const supabase = createAdminClient()
  const { data: targetUser, error } = await supabase
    .from('users')
    .select('*')
    .eq('id', id)
    .single()

  if (error || !targetUser) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  // 自分自身: 全フィールド
  if (user.user_id === targetUser.id) {
    return NextResponse.json({ user: userRowToResponse(targetUser) })
  }

  // 他ユーザー: 企業ステータスチェック
  if (!targetUser.company_id) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  const { data: company } = await supabase
    .from('companies')
    .select('status')
    .eq('id', targetUser.company_id)
    .single()

  if (!company || company.status !== 'active') {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  return NextResponse.json({ user: userRowToPublicResponse(targetUser) })
}
```

**検証**: 自分（全フィールド）/ 他ユーザー active（公開フィールド）/ 他ユーザー provisional（404）の3パターン確認。

**コミットポイント**: `feat: implement user profile detail API`

### Step 5: 統合テスト

`src/__tests__/integration/users/profile.test.ts`:

| テスト | 検証内容 |
|--------|---------|
| GET /api/users/me: 正常系 | 200 OK + 全フィールド（phone マスク済み） |
| GET /api/users/me: 未認証 | 401 Unauthorized |
| GET /api/users/me: SMS 未認証 | 403 Forbidden |
| PATCH /api/users/me: displayName 更新 | 200 OK + 更新反映 |
| PATCH /api/users/me: jobCategory 更新 | 200 OK + 更新反映 |
| PATCH /api/users/me: qualifications 更新 | 200 OK + 配列更新反映 |
| PATCH /api/users/me: qualifications 空配列（全削除） | 200 OK + 空配列 |
| PATCH /api/users/me: 全フィールド同時更新 | 200 OK |
| PATCH /api/users/me: 空オブジェクト | 400 Bad Request |
| PATCH /api/users/me: バリデーションエラー | 400 Bad Request（文字数超過等） |
| PATCH /api/users/me: 不正フィールド除去 | company_id, role 等が無視されること |
| PATCH /api/users/me: 企業未所属 | 403 Forbidden（company_id=null） |
| PATCH /api/users/me: jobCategory 空文字 → null 変換 | 200 OK + jobCategory=null |
| GET /api/users/[id]: 未認証 | 401 Unauthorized |
| GET /api/users/[id]: SMS 未認証 | 403 Forbidden |
| GET /api/users/[id]: 不正な UUID 形式 | 400 Bad Request |
| GET /api/users/[id]: 自分自身 | 200 OK + 全フィールド |
| GET /api/users/[id]: 他ユーザー（active 企業） | 200 OK + 公開フィールドのみ |
| GET /api/users/[id]: 他ユーザー（provisional 企業） | 404 Not Found |
| GET /api/users/[id]: 企業未所属ユーザー | 404 Not Found |
| GET /api/users/[id]: 存在しない ID | 404 Not Found |

**検証**: 全テスト通過。

**コミットポイント**: `test: add user profile CRUD integration tests`

### Step 6: QualificationsTagInput コンポーネント

`src/components/profile/QualificationsTagInput.tsx`:

- Props: `value: string[]`, `onChange: (qualifications: string[]) => void`, `disabled?: boolean`
- テキスト入力 + Enter キーまたは「追加」ボタンで追加
- 各タグをバッジ表示（bg-blue-100 text-blue-800 rounded-full px-3 py-1）
- 各タグに「×」削除ボタン
- 重複チェック（既に追加済みの場合はエラーメッセージ）
- 最大50件チェック（超過時はエラーメッセージ + 入力無効化）
- 各資格100文字制限
- 空文字入力の無視（trim 後に空文字なら追加しない）

テスト: `src/__tests__/unit/components/profile/QualificationsTagInput.test.tsx`
- 既存タグのバッジ表示
- Enter 入力で追加 + onChange 発火
- 「追加」ボタンクリックで追加
- 「×」クリックで削除 + onChange 発火
- 重複入力の拒否
- 空文字入力の無視
- 最大件数チェック
- disabled 状態でのインタラクション無効化

**コミットポイント**: `feat: add qualifications tag input component`

### Step 7: ProfileEditForm コンポーネント

`src/components/profile/ProfileEditForm.tsx`:

- Props: `user: { displayName: string, jobCategory: string | null, qualifications: string[] }`
- フィールド:
  - 氏名（テキスト入力、必須、placeholder: "山田 太郎"）
  - 職種（テキスト入力、任意、placeholder: "大工"）
  - 資格（QualificationsTagInput）
- クライアントサイドバリデーション
- 「保存」ボタン → `PATCH /api/users/me`
- 多重送信防止（送信中は disabled + ローディングスピナー）
- 成功: 「保存しました」メッセージ表示（3秒後に自動消去）
- エラー: エラーメッセージ表示
  - 400: バリデーションエラー（サーバーサイド）
  - 401/403: セッション期限切れ → `/auth/login` 遷移
  - 500: 「保存に失敗しました。再度お試しください」

テスト: `src/__tests__/unit/components/profile/ProfileEditForm.test.tsx`
- フォーム初期値の正確な表示
- 各フィールド変更
- 必須フィールド（displayName）空のバリデーション
- API 呼び出し（fetch モック）
- 成功メッセージ表示
- エラーメッセージ表示
- 送信中の disabled 状態

**コミットポイント**: `feat: add profile edit form component`

### Step 8: プロフィールページ

`src/app/profile/page.tsx` (Server Component):

```typescript
import { getCurrentUser } from '@/lib/auth/session'
import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { userRowToResponse } from '@/lib/users/helpers'
import { ProfileEditForm } from '@/components/profile/ProfileEditForm'

export default async function ProfilePage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/login')

  const supabase = createAdminClient()
  const { data: dbUser } = await supabase
    .from('users')
    .select('*')
    .eq('id', user.user_id)
    .single()

  if (!dbUser) redirect('/auth/login')

  // 所属企業名を取得（UI 表示用）
  let companyName: string | null = null
  if (dbUser.company_id) {
    const { data: company } = await supabase
      .from('companies')
      .select('name')
      .eq('id', dbUser.company_id)
      .single()
    companyName = company?.name ?? null
  }

  const profile = userRowToResponse(dbUser)

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      {/* 読み取り専用セクション */}
      <div className="mb-8 flex items-center gap-4">
        {profile.avatarUrl && (
          <img
            src={profile.avatarUrl}
            alt={profile.displayName}
            className="h-16 w-16 rounded-full"
          />
        )}
        <div>
          <h1 className="text-xl font-bold">{profile.displayName}</h1>
          {companyName && (
            <p className="text-sm text-gray-600">{companyName}</p>
          )}
          {profile.phoneNumber && (
            <p className="text-sm text-gray-500">{profile.phoneNumber}</p>
          )}
        </div>
      </div>

      {/* 編集可能セクション */}
      <ProfileEditForm
        user={{
          displayName: profile.displayName,
          jobCategory: profile.jobCategory,
          qualifications: profile.qualifications,
        }}
      />
    </div>
  )
}
```

**検証**: `/profile` にアクセスしてプロフィール表示・編集動作確認。

**コミットポイント**: `feat: add profile page with edit form`

### Step 9: 最終検証

```bash
npm run lint          # lint エラーゼロ
npm run type-check    # 型エラーゼロ
npm test              # 全テスト通過
npm run build         # ビルド成功
```

- diff 通読: 不要なデバッグコード、ハードコード値の確認
- レスポンシブ確認: モバイル/デスクトップでの表示

**最終コミット**: `feat: implement user profile CRUD (Task 12)`

---

## エラーハンドリング

| エラーケース | HTTP ステータス | 対応 |
|-------------|----------------|------|
| 未認証 | 401 Unauthorized | `getCurrentUser()` が null |
| SMS 未認証 | 403 Forbidden | `phone_verified = false` |
| 企業未所属（PATCH 時） | 403 Forbidden | `company_id = null`（Req 3 は企業所属前提） |
| UUID フォーマット不正 | 400 Bad Request | `/api/users/[id]` の id が UUID 形式でない |
| 入力バリデーションエラー | 400 Bad Request | 具体的なエラーメッセージを返す |
| ユーザーが見つからない | 404 Not Found | DB で見つからない or アクセス不可 |
| DB エラー | 500 Internal Server Error | ログ出力（エラー詳細 + user_id） |

**ログ方針**: task8 と同じく、エラーログには user_id と操作種別を含める。リクエストボディ全体はログに含めない（個人情報保護）。

---

## セキュリティ考慮事項

1. **認証・認可**: 全エンドポイントで JWT 検証。プロフィール更新は自分自身のみ
2. **入力バリデーション**: 文字数制限、型チェック、配列要素バリデーション、不正フィールド除去
3. **更新可能フィールドの制限**: ホワイトリスト方式で displayName, jobCategory, qualifications のみ受け入れ（company_id, role, phone_number 等の変更を防止）
4. **電話番号マスク**: API レスポンスで電話番号をマスク表示（080-\*\*\*\*-1234）。DB の生データは API 応答に含まれない
5. **line_user_id 非公開**: 他ユーザーへのレスポンスに line_user_id を一切含めない
6. **phone_number 非公開**: 他ユーザーへのレスポンスに phone_number を含めない（Req 7.5 マッチング成立後のみ開示）
7. **企業ステータスによるアクセス制御**: provisional/suspended 企業のユーザーは他社から参照不可

---

## テスト計画

### 単体テスト（Vitest）

| テスト | 検証内容 |
|--------|---------|
| ヘルパー: snake→camel 変換 | 全フィールドの正確な変換 |
| ヘルパー: マスク処理 | 正常値、null、短い文字列の処理 |
| ヘルパー: 公開レスポンス | private フィールドの除外 |
| バリデーション: 正常入力 | 各フィールド単体、全フィールド同時 |
| バリデーション: エラー | 空オブジェクト、文字数超過、型不正、配列制限 |
| QualificationsTagInput | 追加、削除、重複防止、最大件数、空文字無視 |
| ProfileEditForm | 初期値、変更、API 呼び出し、成功/エラー表示 |

### 統合テスト（Vitest + Supabase ローカル）

Step 5 の表を参照。

### 手動検証（開発環境）

1. `/profile` ページ表示 — LINE アバター、表示名、職種、資格の初期表示
2. 表示名変更 → 保存 → 反映確認
3. 職種入力 → 保存 → 反映確認
4. 資格追加（複数）→ 保存 → 反映確認
5. 資格削除 → 保存 → 反映確認
6. 全資格削除（空配列）→ 保存 → 反映確認
7. バリデーションエラー表示（空の表示名、文字数超過）
8. GET /api/users/[id] で他ユーザー取得 — 公開フィールドのみ確認
9. レスポンシブ確認（モバイル/デスクトップ）

---

## リスクとロールバック

| リスク | 軽減策 |
|--------|--------|
| qualifications 配列の大量要素による DB 負荷 | 最大50件制限 + 各要素100文字制限でペイロードサイズを抑制 |
| admin client での RLS バイパス | ホワイトリスト方式による更新フィールド制限。company_id, role 等の更新は不可能 |
| 電話番号マスクの漏洩 | API レベルでマスク処理。DB の生データは全 API エンドポイントで `userRowToResponse()` / `userRowToPublicResponse()` を通じてのみ返却 |
| Task 8（企業 API）未実装で企業ステータスチェックが動作しない | GET /api/users/[id] の企業ステータスチェックは companies テーブルの直接参照のため、API 実装に依存しない |

**ロールバック**: 個別コミットのため `git revert` で戻せる。DB スキーマ変更は無し。

---

## 見送った案

### 案 A: anon client で RLS 経由のアクセス制御

RLS ポリシーで user 自身の更新を許可する方式。

**見送り理由**:
- カスタム JWT（jose）を使用しており、Supabase Auth の JWT クレームが RLS 関数（`requesting_user_id()`）に渡らない
- task8 と同じく admin client（service_role）+ アプリケーション層のアクセス制御が必須
- 二重管理の回避

### 案 B: zod バリデーション導入

入力バリデーションに zod ライブラリを使用する案。

**見送り理由**:
- task8 の方針に準拠（インラインバリデーションで十分な複雑さ）
- 現時点のバリデーション対象は限定的（displayName, jobCategory, qualifications の3フィールド）
- CLAUDE.md「ユーザーとの合意なしにライブラリを変更するな」
- 将来的にバリデーション箇所が増えた段階で導入を検討

### 案 C: qualifications をマスターテーブルで管理

資格を別テーブル（qualifications_master）で管理し、外部キー参照にする方式。

**見送り理由**:
- design.md では qualifications は `TEXT[]` として定義
- フリーテキスト入力が要件（AC 3.2「保有資格を複数登録できる」）
- マスターテーブル化は design.md からの逸脱
- サジェスト機能は将来的にフロントエンドのリストで対応可能

### 案 D: /api/profile エンドポイントにする（/api/users/me ではなく）

**見送り理由**:
- design.md の UserService が `updateProfile(userId, data)` と定義しており、ユーザーリソースの一部として扱う設計
- `/api/users/[id]` との一貫性を保つ
- REST 規約として `/api/users/me` は一般的なパターン（自分自身を指す特殊エイリアス）

---

## 未決事項

1. **職種のUI方式**: テキスト入力で実装する。requirements.md では「大工・電気工事・配管工等」と例示があるが、design.md では TEXT 型。セレクトボックス化やサジェスト機能は検索機能（Task 18）と合わせて検討。
2. **アバター画像の変更**: LINEプロフィール画像が初期値（AC 1.5）。カスタムアバターのアップロードは要件に含まれないため実装しない。LINE 側でのアバター変更は次回ログイン時に `upsert_line_user` 関数で反映。
3. **プロフィールページのレイアウト**: ダッシュボード（Task 未定義）との統合ナビゲーション。現時点では独立ページとして実装し、共通レイアウトは後続タスクで整備。

---

## Codex レビュー結果

**Verdict: NEEDS WORK** → 指摘反映済み

### 指摘と対応

| 指摘 | 対応 |
|------|------|
| API側で company_id チェックを追加（ミドルウェア任せにしない） | PATCH /api/users/me に company_id チェック追加。GET /api/users/me は自分のデータなので企業未所属でも閲覧可 |
| /profile 表示で所属企業名を出すためのデータ取得が不足 | Step 8 の ProfilePage に companies テーブルからの企業名取得を追加 |
| PATCH で updated_at を更新する方針の明記 | DB トリガー `set_users_updated_at` が自動更新することを設計方針セクションに明記 |
| GET /api/users/[id] の UUID フォーマット検証 | Step 4 に UUID 正規表現チェック追加。不正形式は 400 Bad Request |
| params: Promise の説明 | Next.js 15+ の仕様であることを Step 4 に注記 |
| バリデーション関数の責務が曖昧 | 「サニタイズ済みオブジェクトを返す」責務を明文化。不正フィールド=除去、不正値=エラー |
| maskPhoneNumber の11桁前提 | フォールバック処理を追加。11桁以外でも安全にマスク |
| jobCategory の空文字入力の扱い | trim 後に空文字なら null に変換（クリア扱い）と明記 |
| qualifications の重複排除後の順序 | 入力順序を維持しつつ重複排除（先に出現した方を残す）と明記 |
| 統合テストに /api/users/[id] の 401/403 ケース不足 | Step 5 のテスト表に追加 |

---

## 実装 PR

_（実装後に記載）_
