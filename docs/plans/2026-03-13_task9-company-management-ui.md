# Task 9: 企業管理画面実装 Plan

**日付:** 2026-03-13
**タグ:** company, management, ui, upload, storage, form
**ステータス:** Draft（codex レビュー指摘反映済み）

---

## 背景 / 目的

建設円陣アプリの企業管理画面を実装する。企業情報のフル編集（企業名、所在地、連絡先、建設業許可番号、強み、こだわり、得意分野）、ロゴ・写真のアップロード（複数枚対応）、企業ステータス表示（仮登録/本登録）を提供する。

Task 7（初回登録フロー）では企業作成時に最小限のフィールド（企業名・所在地・連絡先・許可番号）のみ入力する。Task 9 では残りのフィールド（強み・こだわり・得意分野）と画像アップロードを含む完全な企業管理画面を提供する。

Task 8（企業CRUD API）の PATCH `/api/companies/[id]` で更新可能なテキストフィールドは実装済みだが、`logo_url` / `photo_urls` は「Task 9 でストレージ連携と共に実装」として除外されている。本タスクで画像アップロード API を追加する。

> **注**: task.md の `[x]` マークは計画テンプレートの形式であり、実装完了を意味しない。

## 非ゴール（今回やらないこと）

- **受注意欲の設定・変更 API**（Task 10）— ただし `/company` ページでの受注意欲の**読み取り表示**は本タスクで実装する（API 未実装時は DB の現在値を表示するのみ）
- ユーザー招待・権限管理（Task 11）— 所属ユーザー一覧・招待は別タスク
- 本人確認（Stripe Identity）連携（Task 28）
- 反社チェック連携（Task 29）
- **紹介機能（Task 31）— Requirement 2 AC 16-22 の「LINEで紹介する」ボタン・紹介実績表示は Task 31 スコープ。** task.md で Task 31 として独立しており、紹介コード生成・LINE共有連携・紹介実績カウント・バッジ付与を含む。本タスクでは紹介関連 UI を実装しない。`/company` ページに紹介セクションのプレースホルダー（「紹介機能は今後実装予定」）も不要。Task 31 実装時に追加する
- 評価・レビュー表示（Task 30）
- 運営管理画面（Task 25）
- 企業検索・他社プロフィール閲覧（Task 18）
- 画像のリサイズ・最適化処理（Next.js Image コンポーネントで表示最適化のみ）

## 関連する過去 plan

- [2026-03-13_task8-company-crud-api.md](./2026-03-13_task8-company-crud-api.md)
  - GET `/api/companies/[id]` — 企業情報取得 API 実装済み（予定）
  - PATCH `/api/companies/[id]` — テキストフィールド更新 API 実装済み（予定）
  - `logo_url` / `photo_urls` は更新不可フィールドとして除外 → 本タスクで画像アップロード API を追加
  - `companyRowToResponse()` ヘルパー: DB 行 → API レスポンス変換（snake→camel）
  - `validateUpdateCompanyInput()`: テキストフィールドのバリデーション
  - 認証パターン: `getCurrentUser()` → null で 401、`phone_verified` false で 403
- [2026-03-13_task7-initial-registration-flow.md](./2026-03-13_task7-initial-registration-flow.md)
  - UI パターン: Server Component + Client Component ハイブリッド
  - モバイルファースト、Tailwind CSS のみ（追加 UI ライブラリ不使用）
  - JWT 更新戦略: API レスポンスの Set-Cookie → `router.refresh()`
  - `NewCompanyForm.tsx`: 最小限の企業登録フォーム（参考にするが拡張しない。別画面）
- [2026-03-12_phase1-foundation.md](./2026-03-12_phase1-foundation.md)
  - Supabase Storage バケット `companies` 設定済み
  - `storage.ts` ヘルパー: `buildCompanyLogoPath()`, `buildCompanyPhotoPath()`, `validateFileSize()`, `validateMimeType()`
  - 8MB / JPEG・PNG 制限

## 前提条件・制約

- requirements.md / design.md からの逸脱禁止
- モバイルファーストのレスポンシブデザイン（Requirement 11）
- 追加 UI ライブラリ不使用（Tailwind CSS のみ — Task 7 と同じ方針）
- 追加フォームライブラリ不使用（react-hook-form / zod は導入しない。インラインバリデーション）
- ミドルウェアが `/company/*` を保護済み（auth + phone_verified + company_id 必須）
- **依存 API**: Task 8（企業 CRUD API）の GET / PATCH が実装済みであること
- DB 操作は `createAdminClient()`（service_role）を使用（Task 8 と同じパターン）
- 画像アップロードは Supabase Storage の companies バケットを使用
- 企業の画像操作は admin ロールのみ（Requirement 2 AC 3「会社のロゴや現場写真を複数アップロードできる」は管理者操作の文脈）

---

## 設計方針

### ページ構成

| ルート | 目的 | コンポーネント構造 |
|--------|------|-------------------|
| `/company` | 企業情報表示（プロフィールビュー） | Server Component |
| `/company/edit` | 企業情報編集フォーム | Server Component（データ取得）+ Client Component（フォーム） |

**2 ページ構成の理由:**
- 表示と編集を分離することで、member ロールは表示のみ、admin は編集ページにアクセス可能
- `/company` はあらゆるロールがアクセス可能（自社情報の確認）
- `/company/edit` は admin のみ（Client Component 側でも admin チェックし、非 admin はリダイレクト）
- Server Component でデータ取得 → Client Component に props で渡すパターン（Task 7 準拠）

### 採用案: Server Component + Client Component ハイブリッド

Task 7 と同じパターンを踏襲する。

```typescript
// src/app/company/page.tsx (Server Component)
const user = await getCurrentUser()
if (!user) redirect('/auth/login')

// GET /api/companies/[id] ではなく、直接 DB から取得（Server Component の利点）
const supabase = createAdminClient()
const { data: company } = await supabase
  .from('companies')
  .select('*')
  .eq('id', user.company_id)
  .single()

return <CompanyProfile company={companyRowToResponse(company)} userRole={user.role} />
```

**Server Component から直接 DB 取得する理由:**
- Server Component なので API Route を経由する必要がない
- ネットワークラウンドトリップを1つ削減
- 認証チェックは `getCurrentUser()` で行い、`createAdminClient()` でデータ取得
- Task 8 の `companyRowToResponse()` ヘルパーを再利用して snake→camel 変換

### 見送った案

#### 案 A: 表示と編集を 1 ページ内のトグルで切り替え

`/company` 1ページで、「編集」ボタンで表示モード↔編集モードを切り替える。

**見送り理由:**
- ロールベースのアクセス制御がクライアント側のみになる（URL で分けたほうが安全）
- 画像アップロード中に表示が崩れる可能性（編集中は専用レイアウトが望ましい）
- ブラウザの「戻る」が自然に動く（/company/edit → /company）

#### 案 B: react-hook-form + zod を導入してフォームバリデーション

**見送り理由:**
- Task 8 Plan で「現時点はインラインバリデーション、タスク9以降で検討」と記載
- フィールド数が 6 個（name, address, contactInfo, constructionLicenseNumber, strengths, specialties）で、インラインバリデーションで十分管理可能
- ライブラリ追加にはユーザー合意が必要（CLAUDE.md 準拠）
- Task 8 の `validateUpdateCompanyInput()` をクライアント側にも転用（ロジック共有）

#### 案 C: 画像アップロードを PATCH /api/companies/[id] に統合（multipart/form-data）

テキストフィールドと画像を 1 つのリクエストで送信する。

**見送り理由:**
- Task 8 の PATCH は JSON ボディで設計済み。multipart に変更すると既存 API の破壊的変更になる
- 画像アップロードは非同期（プログレス表示、個別削除）が UX 上望ましい
- 複数写真の追加・削除は個別 API のほうが操作が直感的

### 画像アップロード API 設計

画像操作用に 3 つの新規 API エンドポイントを追加する。

| メソッド | パス | 目的 | 認証要件 |
|---------|------|------|---------|
| POST | `/api/companies/[id]/logo` | ロゴアップロード（上書き） | 認証済み + 自社 admin |
| DELETE | `/api/companies/[id]/logo` | ロゴ削除 | 認証済み + 自社 admin |
| POST | `/api/companies/[id]/photos` | 写真追加（1枚ずつ） | 認証済み + 自社 admin |
| DELETE | `/api/companies/[id]/photos/[photoId]` | 写真削除 | 認証済み + 自社 admin |

**Route Handler の params 型:**
Next.js 15+ では `params` は `Promise` に変更された。本プロジェクトは Next.js 16.1.6 を使用しており、
`{ params }: { params: Promise<{ id: string }> }` が正しい型。`await params` でアンラップする。
Task 8 Plan でも同じパターンを使用。

**認証・認可パターン（Task 8 と同一）:**
```typescript
const user = await getCurrentUser()
if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
if (!user.phone_verified) return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
if (user.company_id !== id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
if (user.role !== 'admin') return NextResponse.json({ error: 'Admin role required' }, { status: 403 })
```

#### POST /api/companies/[id]/logo

```
[クライアント] FormData { file: File }
  ↓
1. 認証・認可チェック（上記パターン）
2. FormData からファイル取得
3. バリデーション: サイズ（≤8MB）、MIME（JPEG/PNG）
4. 既存ロゴがあれば Storage から削除
5. Storage にアップロード（パス: `{companyId}/logo.{ext}`）
6. 公開 URL 取得（`getPublicUrl()`）
7. companies テーブルの `logo_url` を UPDATE
8. レスポンス: 200 OK + { logoUrl: string }
```

**既存ロゴの上書き:**
- ロゴは 1 ファイルのみ。新しいアップロードで常に上書き
- Storage の upsert オプションを使用（`upsert: true`）
- 拡張子が変わる場合（.jpg → .png）は古いファイルを明示削除してからアップロード

#### DELETE /api/companies/[id]/logo

```
1. 認証・認可チェック
2. companies テーブルから現在の logo_url を取得
3. logo_url が null なら 404
4. Storage からファイル削除
5. companies テーブルの logo_url を NULL に UPDATE
6. レスポンス: 200 OK + { logoUrl: null }
```

#### POST /api/companies/[id]/photos

```
[クライアント] FormData { file: File }
  ↓
1. 認証・認可チェック
2. 現在の photo_urls 配列の長さチェック（上限: 10枚）
3. FormData からファイル取得
4. バリデーション: サイズ（≤8MB）、MIME（JPEG/PNG）
5. photoId 生成（crypto.randomUUID()）
6. Storage にアップロード（パス: `{companyId}/photos/{photoId}.{ext}`）
7. 公開 URL 取得
8. companies テーブルの `photo_urls` 配列に追加（`array_append`）
9. レスポンス: 201 Created + { photoUrl: string, photoUrls: string[] }
```

**写真枚数上限: 10枚**
- requirements.md に明示的な上限はないが、UI/UX とストレージコストの観点から 10枚を上限とする
- Requirement 16 AC 2 の求人情報は「最大6枚」と明示されているが、企業プロフィール写真は別仕様
- 上限値は `src/lib/companies/constants.ts` の `MAX_COMPANY_PHOTOS` で定義（クライアント/サーバー共用）
- 上限に達した場合は 400 Bad Request を返す
- **同時アップロード対策**: アプリ層のチェック（SELECT）は TOCTOU 脆弱性あり。RPC 関数内で `FOR UPDATE` 行ロック + 再カウントチェックにより、同時リクエストでの上限突破を防止

**写真配列の仕様:**
- **順序**: 追加順（array_append）。UIでの表示も配列順。並び替えは初期スコープ外
- **重複排除**: 同一 URL の重複追加は RPC 関数内で拒否。photoId が毎回ユニーク（UUID）なので通常は発生しないが、リトライ時の安全弁

#### DELETE /api/companies/[id]/photos/[photoId]

```
1. 認証・認可チェック
2. companies テーブルから photo_urls 配列を取得
3. photoId に対応する URL を配列から検索
4. 見つからなければ 404
5. Storage からファイル削除
6. companies テーブルの photo_urls 配列から該当 URL を削除（`array_remove`）
7. レスポンス: 200 OK + { photoUrls: string[] }
```

**photoId の特定方法:**
- Storage パスは `{companyId}/photos/{photoId}.{ext}`
- 公開 URL にも photoId が含まれるため、URL から photoId を抽出して一致確認
- DELETE パスの `[photoId]` パラメータと Storage パスの photoId で照合

### UI コンポーネント設計

#### /company（企業プロフィール表示）

```
[ヘッダー: 企業管理]
[ステータスバッジ: 仮登録 / 本登録]  ← Req 2 AC 15
  ※ 仮登録の場合は注意メッセージ表示
  「運営による審査中です。承認後に全機能が利用可能になります」

[ロゴ画像]（未設定なら企業名イニシャルのプレースホルダー）
[企業名]
[所在地]
[連絡先]
[建設業許可番号]  ← 設定済みの場合のみ表示
[得意分野]        ← 設定済みの場合のみ表示
[強み・こだわり]   ← 設定済みの場合のみ表示

[受注意欲: 今すぐ欲しい / 少し先で欲しい / タイミング合えば]  ← Req 2 AC 8-11
  ※ 読み取り表示のみ（設定・変更は Task 10 で実装）
  ※ 設定日時を「○日前に設定」形式で表示

[写真ギャラリー]（サムネイルグリッド）

[編集ボタン]  ← admin のみ表示
```

**受注意欲の表示方針（Req 2 AC 8-11 対応）:**
- `/company` ページで現在の受注意欲と設定日時を読み取り表示する
- 表示ラベル: `urgent` → 「今すぐ欲しい」、`soon` → 「少し先で欲しい」、`if_timing` → 「タイミング合えば」
- 設定日時は `receiving_interest_set_at` から相対表示（「3日前に設定」等）
- 変更 UI（ドロップダウン等）は Task 10 で実装。本タスクでは表示のみ
- `/company/edit` ページには受注意欲の編集 UI を含めない（Task 10 で追加）

#### /company/edit（企業情報編集）

```
[ヘッダー: 企業情報編集]

[ロゴセクション]
  [現在のロゴ or プレースホルダー]
  [アップロードボタン] [削除ボタン]

[テキストフォーム]
  企業名 *          [input]
  所在地 *          [input]
  連絡先 *          [input]
  建設業許可番号     [input]
  得意分野          [textarea]
  強み・こだわり     [textarea]

[写真セクション]
  [既存写真サムネイル × N]（各写真に×削除ボタン）
  [写真追加ボタン]（10枚上限に達していたら disabled）
  「最大10枚まで（JPEG/PNG、8MB以下）」

[保存ボタン]（テキストフォーム送信）
[戻るリンク → /company]
```

**UX 方針:**
- テキストフィールドの保存と画像アップロードは独立した操作
- テキスト: 「保存」ボタンで一括更新（PATCH /api/companies/[id]）
- 画像: アップロード/削除は即座に反映（個別 API 呼び出し）
- 画像操作中はプログレスインジケーター表示
- 多重送信防止: 全ボタンに送信中 disabled + ローディング表示（Task 7 パターン）

**テキストと画像を分離する理由:**
- 画像アップロードは時間がかかる可能性があり、テキスト保存をブロックしたくない
- 画像の追加・削除は個別操作（ドラッグ&ドロップ等の UX も将来的に検討可能）
- PATCH API は JSON ボディのまま維持（Task 8 との互換性）

### Storage 公開方針（Requirement 12 との整合）

Requirement 12 AC 3「企業データへのアクセスは所属ユーザーのみに制限される」と、`getPublicUrl()` による恒久公開 URL の関係を整理する。

**判定: 画像は公開 URL で問題ない。**

根拠:
- Requirement 17 AC 2「本登録済み企業ごとに企業紹介ページが自動生成される」— 企業のロゴ・写真は公開サイトにも表示される
- Requirement 6 AC 4「検索結果からユーザーの施工実績詳細と所属企業のプロフィールを確認できる」— 他社ユーザーも企業情報を閲覧する
- Requirement 12 AC 3 の「アクセス制限」は、API/DB レベルでの企業データ操作制限を指す（contactInfo 等の非公開フィールド）
- 画像自体は公開情報であり、URL の推測困難性（UUID ベースのパス）で十分

→ `getPublicUrl()` を使用し、signed URL は不要。Supabase Storage バケットは public 設定のまま。

### 共有定数の定義

`src/lib/companies/constants.ts`:
```typescript
/** 企業プロフィール写真の最大枚数 */
export const MAX_COMPANY_PHOTOS = 10

/** 画像アップロード制約（storage.ts の定数を re-export + 企業固有定数） */
export { MAX_FILE_SIZE, ALLOWED_IMAGE_TYPES } from '@/lib/supabase/storage'
```

クライアント/サーバー両方で import し、上限チェックのハードコードを避ける。

### ファイル入力の実装

ブラウザ標準の `<input type="file" accept="image/jpeg,image/png">` を使用。

- `accept` 属性でファイル選択ダイアログを画像のみにフィルタ
- クライアント側でファイルサイズチェック（8MB 超過時はアップロード前にエラー表示）
- ファイル選択後、即座にプレビュー表示（`URL.createObjectURL()`）
- アップロードは `FormData` で送信

### エラーハンドリング

| 操作 | エラーケース | HTTP ステータス | ユーザー表示 |
|------|------------|----------------|-------------|
| テキスト保存 | バリデーションエラー | 400 | フィールド別エラーメッセージ |
| テキスト保存 | 権限なし | 403 | 「管理者権限が必要です」 |
| 画像アップロード | ファイルサイズ超過 | 400 | 「ファイルサイズは8MB以下にしてください」 |
| 画像アップロード | 不正なファイル形式 | 400 | 「JPEG または PNG のみアップロードできます」 |
| 画像アップロード | 写真枚数上限 | 400 | 「写真は最大10枚までです」 |
| 画像アップロード | Storage エラー | 500 | 「アップロードに失敗しました。再度お試しください」 |
| 画像削除 | 画像が見つからない | 404 | 「画像が見つかりません」 |
| 全操作 | 未認証 | 401 | `/auth/login` へ遷移 |
| 全操作 | セッション期限切れ | 401/403 | `/auth/login` へ遷移 |

---

## 影響範囲

### 新規作成ファイル

| ファイル | 目的 |
|---------|------|
| `src/app/company/page.tsx` | 企業プロフィール表示ページ（Server Component） |
| `src/app/company/layout.tsx` | 企業管理画面の共通レイアウト |
| `src/app/company/edit/page.tsx` | 企業情報編集ページ（Server Component + Client Component） |
| `src/components/company/CompanyProfile.tsx` | 企業プロフィール表示コンポーネント（Client Component） |
| `src/components/company/CompanyEditForm.tsx` | テキストフィールド編集フォーム（Client Component） |
| `src/components/company/LogoUploader.tsx` | ロゴアップロード・削除コンポーネント（Client Component） |
| `src/components/company/PhotoGallery.tsx` | 写真ギャラリー・追加・削除コンポーネント（Client Component） |
| `src/components/company/StatusBadge.tsx` | 企業ステータスバッジ表示（Server or Client Component） |
| `src/app/api/companies/[id]/logo/route.ts` | ロゴアップロード・削除 API（POST / DELETE） |
| `src/app/api/companies/[id]/photos/route.ts` | 写真追加 API（POST） |
| `src/app/api/companies/[id]/photos/[photoId]/route.ts` | 写真削除 API（DELETE） |
| `src/lib/companies/storage-helpers.ts` | Storage URL パース・photoId 抽出ヘルパー |
| `src/lib/companies/constants.ts` | 写真枚数上限等の共有定数（クライアント/サーバー共用） |
| `supabase/migrations/20260313100000_company_photo_rpc.sql` | append/remove_company_photo RPC 関数 |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| なし | 既存ファイルの変更は不要。Task 8 の企業 CRUD API・ヘルパーをそのまま使用 |

> **注**: `supabase/migrations/` への RPC 関数追加はスキーマ変更ではないが、`npx supabase db reset` で適用確認が必要。

### テストファイル（新規作成）

| ファイル | 内容 |
|---------|------|
| `src/__tests__/unit/components/company/CompanyEditForm.test.tsx` | フォームバリデーション、送信、エラー表示 |
| `src/__tests__/unit/components/company/LogoUploader.test.tsx` | ファイル選択、プレビュー、アップロード、削除 |
| `src/__tests__/unit/components/company/PhotoGallery.test.tsx` | 写真一覧表示、追加、削除、上限チェック |
| `src/__tests__/integration/companies/upload.test.ts` | 画像アップロード API の統合テスト |

---

## 実装ステップ

### Step 1: 画像アップロード API — ロゴ

`src/app/api/companies/[id]/logo/route.ts`:

POST（ロゴアップロード）:
```typescript
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })

  const { id } = await params
  if (user.company_id !== id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  if (user.role !== 'admin') return NextResponse.json({ error: 'Admin role required' }, { status: 403 })

  const formData = await request.formData()
  const file = formData.get('file') as File | null
  if (!file) return NextResponse.json({ error: 'No file provided' }, { status: 400 })

  // バリデーション
  if (!validateFileSize(file.size)) {
    return NextResponse.json({ error: 'File size must be 8MB or less' }, { status: 400 })
  }
  if (!validateMimeType(file.type, STORAGE_BUCKETS.COMPANIES)) {
    return NextResponse.json({ error: 'Only JPEG and PNG are allowed' }, { status: 400 })
  }

  const supabase = createAdminClient()
  const ext = file.type === 'image/png' ? 'png' : 'jpg'
  const path = buildCompanyLogoPath(id, ext)

  // 既存ロゴが別拡張子の場合、旧ファイルを削除
  const { data: company } = await supabase
    .from('companies')
    .select('logo_url')
    .eq('id', id)
    .single()

  if (company?.logo_url) {
    // 旧ロゴの Storage パスを抽出して削除
    const oldPath = extractStoragePath(company.logo_url)
    if (oldPath && oldPath !== path) {
      await supabase.storage.from(STORAGE_BUCKETS.COMPANIES).remove([oldPath])
    }
  }

  // アップロード（同パスなら upsert で上書き）
  const buffer = Buffer.from(await file.arrayBuffer())
  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKETS.COMPANIES)
    .upload(path, buffer, { contentType: file.type, upsert: true })

  if (uploadError) {
    console.error('Logo upload failed:', uploadError)
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 })
  }

  // 公開 URL 取得
  const { data: urlData } = supabase.storage
    .from(STORAGE_BUCKETS.COMPANIES)
    .getPublicUrl(path)

  // DB 更新
  await supabase
    .from('companies')
    .update({ logo_url: urlData.publicUrl })
    .eq('id', id)

  return NextResponse.json({ logoUrl: urlData.publicUrl })
}
```

DELETE（ロゴ削除）: 同ファイルに追加。

**Storage パス抽出ヘルパー:**
`src/lib/companies/storage-helpers.ts`（新規ファイル）:
```typescript
// Supabase Storage 公開 URL からバケット内パスを抽出
export function extractStoragePath(publicUrl: string): string | null {
  // URL 形式: {SUPABASE_URL}/storage/v1/object/public/{bucket}/{path}
  // エンコードされたパスにも対応（decodeURIComponent）
  try {
    const decoded = decodeURIComponent(publicUrl)
    const match = decoded.match(/\/storage\/v1\/object\/public\/[^/]+\/(.+)$/)
    return match ? match[1] : null
  } catch {
    // decodeURIComponent が失敗した場合は生 URL で試行
    const match = publicUrl.match(/\/storage\/v1\/object\/public\/[^/]+\/(.+)$/)
    return match ? match[1] : null
  }
}

// URL から photoId を抽出
export function extractPhotoId(url: string): string | null {
  // URL 形式: .../companies/{companyId}/photos/{photoId}.{ext}
  const match = url.match(/\/photos\/([^/.]+)\.[^/]+$/)
  return match ? match[1] : null
}
```

**Storage 削除失敗時のリカバリ方針:**
- **ロゴ削除/上書き時**: Storage 削除が失敗しても DB の `logo_url` は更新する。孤立ファイルは次回アップロードの `upsert: true` で上書きされるため、実害は軽微。エラーログに記録する。
- **写真削除時**: Storage 削除が失敗した場合、DB の `photo_urls` 配列からの除去は**実行しない**（Storage にファイルが残っているのに URL だけ消すと、孤立ファイルの追跡手段を失う）。500 エラーを返し、ユーザーにリトライを促す。
- **写真追加時**: Storage アップロード成功 → DB 更新（RPC）失敗の場合、Storage の孤立ファイルが残る。許容する（再アップロードで別 UUID が振られるため、ストレージの無駄は微小）。将来的にクリーンアップスクリプトで対応可能。

**検証:** curl でロゴアップロード・削除を確認。

**コミットポイント:** `feat: add company logo upload and delete API`

### Step 2: 画像アップロード API — 写真

`src/app/api/companies/[id]/photos/route.ts` — POST（写真追加）
`src/app/api/companies/[id]/photos/[photoId]/route.ts` — DELETE（写真削除）

POST:
```typescript
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // ... 認証・認可チェック（Step 1 と同一）

  // 写真枚数上限チェック
  const { data: company } = await supabase
    .from('companies')
    .select('photo_urls')
    .eq('id', id)
    .single()

  if ((company?.photo_urls?.length ?? 0) >= 10) {
    return NextResponse.json({ error: 'Maximum 10 photos allowed' }, { status: 400 })
  }

  // ... ファイルバリデーション

  const photoId = crypto.randomUUID()
  const ext = file.type === 'image/png' ? 'png' : 'jpg'
  const path = buildCompanyPhotoPath(id, photoId, ext)

  // ... Storage アップロード + 公開 URL 取得

  // photo_urls 配列に追加（Postgres の array_append）
  const { data: updated, error: updateError } = await supabase.rpc('append_company_photo', {
    p_company_id: id,
    p_photo_url: urlData.publicUrl,
  })

  return NextResponse.json({ photoUrl: urlData.publicUrl, photoUrls: updated }, { status: 201 })
}
```

DELETE:
```typescript
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; photoId: string }> }
) {
  // ... 認証・認可チェック

  const { data: company } = await supabase
    .from('companies')
    .select('photo_urls')
    .eq('id', id)
    .single()

  // photoId に対応する URL を検索
  const targetUrl = company?.photo_urls?.find((url: string) => url.includes(photoId))
  if (!targetUrl) {
    return NextResponse.json({ error: 'Photo not found' }, { status: 404 })
  }

  // Storage から削除
  const storagePath = extractStoragePath(targetUrl)
  if (storagePath) {
    await supabase.storage.from(STORAGE_BUCKETS.COMPANIES).remove([storagePath])
  }

  // photo_urls 配列から削除（Postgres の array_remove）
  const { data: updated } = await supabase.rpc('remove_company_photo', {
    p_company_id: id,
    p_photo_url: targetUrl,
  })

  return NextResponse.json({ photoUrls: updated })
}
```

**DB RPC 関数（マイグレーション追加）:**

```sql
-- 写真 URL を配列に追加（上限チェック + 重複排除付き）
CREATE OR REPLACE FUNCTION public.append_company_photo(
  p_company_id UUID,
  p_photo_url TEXT,
  p_max_photos INT DEFAULT 10
)
RETURNS TEXT[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_photo_urls TEXT[];
  v_current_count INT;
BEGIN
  -- 行ロックを取得して競合を防止
  SELECT photo_urls INTO v_photo_urls
  FROM companies
  WHERE id = p_company_id
  FOR UPDATE;

  v_current_count := coalesce(array_length(v_photo_urls, 1), 0);

  -- 上限チェック（DB レベルで競合時の超過を防止）
  IF v_current_count >= p_max_photos THEN
    RAISE EXCEPTION 'Maximum % photos allowed', p_max_photos;
  END IF;

  -- 重複 URL チェック
  IF p_photo_url = ANY(v_photo_urls) THEN
    RAISE EXCEPTION 'Photo URL already exists';
  END IF;

  UPDATE companies
  SET photo_urls = array_append(photo_urls, p_photo_url),
      updated_at = NOW()
  WHERE id = p_company_id
  RETURNING photo_urls INTO v_photo_urls;

  RETURN v_photo_urls;
END;
$$;

-- 写真 URL を配列から削除
CREATE OR REPLACE FUNCTION public.remove_company_photo(
  p_company_id UUID,
  p_photo_url TEXT
)
RETURNS TEXT[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_photo_urls TEXT[];
BEGIN
  UPDATE companies
  SET photo_urls = array_remove(photo_urls, p_photo_url),
      updated_at = NOW()
  WHERE id = p_company_id
  RETURNING photo_urls INTO v_photo_urls;

  RETURN v_photo_urls;
END;
$$;

-- 実行権限制限
REVOKE EXECUTE ON FUNCTION public.append_company_photo FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.append_company_photo FROM anon;
REVOKE EXECUTE ON FUNCTION public.append_company_photo FROM authenticated;
GRANT EXECUTE ON FUNCTION public.append_company_photo TO service_role;

REVOKE EXECUTE ON FUNCTION public.remove_company_photo FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.remove_company_photo FROM anon;
REVOKE EXECUTE ON FUNCTION public.remove_company_photo FROM authenticated;
GRANT EXECUTE ON FUNCTION public.remove_company_photo TO service_role;
```

**検証:** curl で写真アップロード・削除・上限チェックを確認。

**コミットポイント:** `feat: add company photo upload and delete API with RPC functions`

### Step 3: 企業プロフィール表示ページ

`src/app/company/layout.tsx`:
- 共通レイアウト（白背景、max-width、padding）
- ナビゲーションヘッダー（戻るリンク → /dashboard）

`src/app/company/page.tsx` (Server Component):
```typescript
export default async function CompanyPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/login')

  const supabase = createAdminClient()
  const { data: company } = await supabase
    .from('companies')
    .select('*')
    .eq('id', user.company_id)
    .single()

  if (!company) redirect('/dashboard')

  return (
    <CompanyProfile
      company={companyRowToResponse(company)}
      userRole={user.role}
    />
  )
}
```

`src/components/company/CompanyProfile.tsx` (Client Component):
- ステータスバッジ表示（仮登録: 黄色、本登録: 緑）
- 仮登録時の注意メッセージ（Req 2 AC 12-15）
- ロゴ画像表示（`next/image` で最適化）
- 企業情報表示（名前、住所、連絡先、許可番号、得意分野、強み）
- 写真ギャラリー（サムネイルグリッド表示）
- admin の場合のみ「編集」ボタン表示（`/company/edit` へのリンク）
- 未設定フィールドは非表示 or 「未設定」プレースホルダー

`src/components/company/StatusBadge.tsx`:
- `provisional`: 黄色バッジ「仮登録」
- `active`: 緑バッジ「本登録」
- `suspended`: 赤バッジ「停止中」

**検証:** `/company` にアクセスして企業情報が表示されること。admin/member 両方で確認。

**コミットポイント:** `feat: add company profile page with status display`

### Step 4: 企業情報編集フォーム

`src/app/company/edit/page.tsx` (Server Component):
```typescript
export default async function CompanyEditPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/login')
  if (user.role !== 'admin') redirect('/company')  // member はリダイレクト

  const supabase = createAdminClient()
  const { data: company } = await supabase
    .from('companies')
    .select('*')
    .eq('id', user.company_id)
    .single()

  if (!company) redirect('/dashboard')

  return (
    <CompanyEditForm
      company={companyRowToResponse(company)}
      companyId={user.company_id!}
    />
  )
}
```

`src/components/company/CompanyEditForm.tsx` (Client Component):
- 初期値: props の company データ
- フィールド:
  - 企業名 * (input, maxLength: 200)
  - 所在地 * (input, maxLength: 500)
  - 連絡先 * (input, maxLength: 500)
  - 建設業許可番号 (input, maxLength: 50)
  - 得意分野 (textarea, maxLength: 2000)
  - 強み・こだわり (textarea, maxLength: 2000)
- クライアントサイドバリデーション: 必須チェック、文字数上限（Task 8 のバリデーション仕様に準拠）
- 「保存」ボタン → PATCH `/api/companies/[id]`
- 成功時: 成功メッセージ表示 + `router.refresh()` でデータ再取得
- 多重送信防止: 送信中は disabled + ローディング
- 401/403 → `/auth/login` へ遷移

**検証:** フォーム入力・保存・バリデーションエラーを確認。

**コミットポイント:** `feat: add company edit form with text field validation`

### Step 5: ロゴアップロードコンポーネント

`src/components/company/LogoUploader.tsx` (Client Component):
- 現在のロゴ表示（`next/image` or プレースホルダー）
- 「ロゴを変更」ボタン → `<input type="file" accept="image/jpeg,image/png">`
- ファイル選択時:
  1. クライアント側バリデーション（サイズ、形式）
  2. プレビュー表示（`URL.createObjectURL()`）
  3. `FormData` で POST `/api/companies/[id]/logo`
  4. 成功 → 新 URL で表示更新
  5. 失敗 → エラーメッセージ、プレビュー解除
- 「ロゴを削除」ボタン → DELETE `/api/companies/[id]/logo`
- アップロード中: プログレスインジケーター（送信中ステータス）
- `<input>` は隠し、ボタンクリックで ref.click() 発火（スタイリングのため）

**検証:** ロゴのアップロード、上書き、削除を確認。

**コミットポイント:** `feat: add logo uploader component`

### Step 6: 写真ギャラリーコンポーネント

`src/components/company/PhotoGallery.tsx` (Client Component):
- 既存写真をサムネイルグリッドで表示（`next/image`）
- 各写真に ✕ 削除ボタン（admin のみ表示）
- 「写真を追加」ボタン → `<input type="file" accept="image/jpeg,image/png">`
  - 10枚上限に達していたら disabled + 「最大10枚です」表示
- ファイル選択 → プレビュー → アップロード → グリッドに追加
- 削除 → 確認ダイアログ → DELETE API → グリッドから削除
- 写真 0 枚時: 「写真はまだ登録されていません」

**写真の photoId 抽出:**
```typescript
// URL から photoId を抽出するユーティリティ
function extractPhotoId(url: string): string | null {
  // URL 形式: .../companies/{companyId}/photos/{photoId}.{ext}
  const match = url.match(/\/photos\/([^/.]+)\.[^/]+$/)
  return match ? match[1] : null
}
```

**検証:** 写真の追加、削除、上限チェック、空状態を確認。

**コミットポイント:** `feat: add photo gallery component with upload and delete`

### Step 7: 編集ページ統合

`src/app/company/edit/page.tsx` にロゴアップローダー・写真ギャラリーを統合:
```typescript
return (
  <div>
    <LogoUploader
      companyId={user.company_id!}
      currentLogoUrl={responseCompany.logoUrl}
    />
    <CompanyEditForm
      company={responseCompany}
      companyId={user.company_id!}
    />
    <PhotoGallery
      companyId={user.company_id!}
      initialPhotos={responseCompany.photoUrls}
    />
  </div>
)
```

**検証:** `/company/edit` で全セクション（ロゴ、テキスト、写真）が統合表示・動作すること。

**コミットポイント:** `feat: integrate logo uploader and photo gallery into company edit page`

### Step 8: テスト

**ユニットテスト:**

`src/__tests__/unit/components/company/CompanyEditForm.test.tsx`:
- 初期値の表示
- 必須フィールド空でバリデーションエラー
- 文字数超過でバリデーションエラー
- 送信成功時の API 呼び出し
- 送信中の disabled 状態
- エラーメッセージ表示

`src/__tests__/unit/components/company/LogoUploader.test.tsx`:
- 現在のロゴ表示
- ファイル選択でプレビュー表示
- サイズ超過でエラー
- 不正形式でエラー
- アップロード成功で URL 更新
- 削除成功で null 更新

`src/__tests__/unit/components/company/PhotoGallery.test.tsx`:
- 写真一覧表示
- 追加→プレビュー→アップロード→グリッド追加
- 削除→確認→グリッドから除去
- 10枚上限で追加ボタン disabled
- 空状態の表示

**統合テスト:**

`src/__tests__/integration/companies/upload.test.ts`:
- POST /api/companies/[id]/logo — 正常アップロード、サイズ超過、形式不正
- DELETE /api/companies/[id]/logo — 正常削除、logo_url=null 時の 404
- POST /api/companies/[id]/photos — 正常追加、上限到達時の 400
- DELETE /api/companies/[id]/photos/[photoId] — 正常削除、存在しない photoId の 404
- 認証・認可テスト（未認証、member、他社 admin）

**検証:** 全テスト通過。

**コミットポイント:** `test: add company management UI and upload API tests`

### Step 9: 最終検証（セルフレビューループ）

```bash
npm run lint          # lint エラーゼロ
npm run type-check    # 型エラーゼロ
npm run test          # 全テスト通過
npm run build         # ビルド成功
```

- diff 通読（デバッグコード、ハードコード値、不要ファイルの確認）
- レスポンシブ確認（モバイル/タブレット/デスクトップ）
- `codex-delegate --role code-reviewer --full-auto` で最終レビュー

**最終コミット:** `feat: implement company management UI with image upload (Task 9)`

---

## リスクとロールバック

| リスク | 軽減策 |
|--------|--------|
| Task 8 API が未実装で編集フォームが動作しない | UI テストは fetch モックで実施。API 完成後に統合検証 |
| Supabase Storage の公開 URL 形式が変わる | `extractStoragePath()` ヘルパーを1箇所にまとめ、変更時の影響を最小化 |
| 画像アップロードと DB 更新の間で失敗（非アトミック） | Storage アップロード成功後に DB 更新失敗 → 孤立ファイルが残るが、定期クリーンアップ or 再アップロードで上書きされる。致命的ではない |
| 写真枚数上限 10 枚が不足 | 上限はアプリケーション定数として定義し、変更容易にする。requirements.md に明示的な上限がないため、運用後の調整可能 |
| `array_append` / `array_remove` の競合（同時操作） | RPC 関数内で行ロックされるため安全。2人の admin が同時に写真操作する場合も順序実行 |
| 大きい画像のアップロードタイムアウト | 8MB 上限により現実的な時間内に完了する。Vercel の API Route タイムアウト（10秒〜60秒）内に収まる |
| member が `/company/edit` を直接 URL アクセス | Server Component 側で `user.role !== 'admin'` チェック → `/company` リダイレクト |

**ロールバック:** 各 Step が個別コミットのため `git revert` で段階的に戻せる。RPC 関数は `DROP FUNCTION` で除去可能。Storage にアップロード済みの画像はバケットから手動削除。

---

## セキュリティ考慮事項

1. **認証・認可**: 全画像 API で JWT 検証 + 自社 admin チェック
2. **ファイルバリデーション**: サイズ（8MB）、MIME タイプ（JPEG/PNG）をサーバーサイドで検証。クライアント側チェックはUX改善のみ（信頼しない）
3. **Storage パス**: `companyId` ベースでパスを構成し、他社のファイルを操作できない
4. **RPC 関数権限**: `SECURITY DEFINER` + `service_role` のみ実行可能
5. **FormData のバリデーション**: `formData.get('file')` の null チェック、File オブジェクトの型チェック
6. **SSRF 防止**: URL は Supabase Storage から直接取得（ユーザー入力 URL を保存しない）

---

## テスト計画

### 単体テスト（Vitest）

| テスト | 検証内容 |
|--------|---------|
| CompanyEditForm | バリデーション（必須、文字数）、送信、エラー表示、ローディング |
| LogoUploader | ファイル選択、プレビュー、サイズ/形式チェック、アップロード、削除 |
| PhotoGallery | 一覧表示、追加、削除、上限、空状態 |
| StatusBadge | ステータス別の色・テキスト表示 |
| extractStoragePath | URL からパス抽出の正確性 |
| extractPhotoId | URL から photoId 抽出の正確性 |

### 統合テスト（Vitest + Supabase ローカル）

| テスト | 検証内容 |
|--------|---------|
| ロゴアップロード | POST → Storage 保存 → DB 更新 → 公開 URL 返却 |
| ロゴ上書き | 既存ロゴがある状態で POST → 旧ファイル削除 → 新ファイル保存 |
| ロゴ削除 | DELETE → Storage 削除 → DB null 更新 |
| 写真追加 | POST → Storage 保存 → DB 配列追加 |
| 写真削除 | DELETE → Storage 削除 → DB 配列除去 |
| 写真上限 | 10枚目まで成功、11枚目で 400 |
| 認証エラー | 未認証 → 401、member → 403、他社 → 403 |

### 手動検証（開発環境）

1. `/company` でプロフィール表示（仮登録・本登録バッジ確認）
2. admin で `/company/edit` にアクセス → フォーム表示
3. member で `/company/edit` にアクセス → `/company` リダイレクト
4. テキストフィールド編集 → 保存 → `/company` で反映確認
5. ロゴアップロード → 表示更新 → 削除 → プレースホルダー表示
6. 写真 10 枚追加 → 11 枚目でエラー → 1 枚削除 → 追加可能
7. モバイル表示でのフォーム操作、画像アップロード

---

## 未決事項

1. **写真の並び順**: 追加順（配列順）で表示するか、ドラッグ&ドロップで並び替え可能にするか。→ 初期実装は追加順。並び替えは将来の UX 改善として検討
2. **画像の圧縮/リサイズ**: サーバーサイドでの画像リサイズは行わない（要件に記載なし）。`next/image` の表示最適化のみ。将来的に必要であれば Edge Function で対応
3. **ロゴの推奨サイズ**: UI に「推奨: 200×200px 以上の正方形」等のガイドを表示するか。→ 実装時に判断
4. **写真枚数上限の確定**: 10 枚は暫定値。requirements.md に明示なし。運用開始前に確認が望ましい
5. **フォームバリデーションライブラリ**: Task 8 Plan で「タスク 9 以降で zod 導入を検討」と記載あり。本 Plan ではインラインバリデーションで進めるが、フィールド数が増えた場合に再検討

---

## Codex レビュー結果（2026-03-13）

### 初回レビュー: NEEDS WORK

**指摘事項と対応:**

| # | 指摘 | 対応 |
|---|------|------|
| 1 | Req 2 AC16-22「LINEで紹介する」ボタンが非ゴール化されているが要件との矛盾 | 非ゴールセクションに Task 31 先送りの根拠（task.md で独立タスク）を明記。紹介機能はコード生成・LINE共有・実績カウント・バッジ付与を含む独立機能であり、UI 表示のみ先行実装する意味がない |
| 2 | Req 2 AC8-11 の受注意欲 UI が設計・ステップに存在しない | `/company` ページに受注意欲の読み取り表示を追加。設定・変更 UI は Task 10 スコープ。UI ワイヤーフレームと表示方針セクションを追加 |
| 3 | DB マイグレーション（RPC 関数）が影響範囲の「変更ファイル: なし」と矛盾 | 影響範囲に `supabase/migrations/20260313100000_company_photo_rpc.sql` を追加 |
| 4 | `getPublicUrl()` と Req 12「企業データアクセス制限」の衝突 | 「Storage 公開方針」セクション追加。画像は公開情報（Req 17 公開サイト、Req 6 企業検索）であり、public URL で問題ないと判定。根拠を明記 |
| 5 | 写真上限10枚が共有定数でない | `src/lib/companies/constants.ts` を追加し、`MAX_COMPANY_PHOTOS` を定義。クライアント/サーバーで共用 |
| 6 | Route Handler の `params: Promise<{id: string}>` 型が不正との指摘 | **指摘は誤り**: Next.js 15+ で params は Promise に変更。本プロジェクトは Next.js 16.1.6。Task 8 Plan と同一パターン。型の根拠を設計方針に追記 |
| 7 | `append_company_photo` の重複許容・順序保証が曖昧 | RPC 関数に重複 URL チェックを追加。順序は追加順（array_append）と明記。「写真配列の仕様」セクション追加 |
| 8 | 同時アップロードで上限超過する競合 | RPC 関数内に `FOR UPDATE` 行ロック + 再カウントチェックを追加。TOCTOU 脆弱性を DB レベルで防止 |
| 9 | Storage 削除失敗と DB 更新の不整合リカバリが未定義 | 「Storage 削除失敗時のリカバリ方針」セクション追加。ロゴ/写真削除/追加それぞれのケースで方針を明記 |
| 10 | `extractStoragePath()` の URL エンコード対応が未定義 | `decodeURIComponent` 対応とフォールバック処理を追加。専用ファイル `storage-helpers.ts` に分離 |

---

## 実装 PR

_（実装後に記載）_
