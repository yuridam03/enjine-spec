# Task 13: 施工実績管理実装 Plan

**日付:** 2026-03-13
**タグ:** user, construction-records, crud, api, ui, profile
**ステータス:** Draft（codex レビュー指摘反映済み）

---

## 背景 / 目的

建設円陣アプリのユーザープロフィール機能の一部として、施工実績（ConstructionRecord）の登録・表示・編集・削除を実装する。
施工実績はユーザーの技術力・経験を示す重要なデータであり、案件マッチング時の判断材料となる。

本 Plan は task.md のタスク 13（施工実績管理実装）をカバーする。

> **注**: task.md の `[x]` マークは計画テンプレートの形式であり、実装完了を意味しない。

## 非ゴール（今回やらないこと）

- ユーザープロフィール CRUD（タスク 12）— 氏名・職種・資格の編集は別タスク
- 対応可能日程管理（タスク 14）— カレンダー UI は別タスク
- 企業・ユーザー検索の施工実績フィルタ（タスク 18）
- 施工実績による案件マッチングロジック（タスク 19-20）
- 施工実績の公開ページ表示（タスク 37）

## 関連する過去 plan

- [2026-03-12_phase1-foundation.md](./2026-03-12_phase1-foundation.md)
  - DB スキーマ作成済み（`construction_records` テーブル）
  - RLS ポリシー作成済み（自分のレコード CRUD + 同一企業メンバー閲覧可）
  - インデックス作成済み（`idx_construction_records_user_id`）
  - `updated_at` トリガー作成済み
- [2026-03-12_line-login.md](./2026-03-12_line-login.md)
  - JWT セッション管理実装済み（`getCurrentUser()`）
  - ミドルウェア実装済み
- [2026-03-13_task8-company-crud-api.md](./2026-03-13_task8-company-crud-api.md)
  - 企業 CRUD API の実装パターン（認証・バリデーション・レスポンス変換）
  - 本タスクはこのパターンに準拠する

## 前提条件・制約

- requirements.md / design.md からの逸脱禁止
- DB スキーマは design.md 準拠で作成済み（`construction_records` テーブル）
- API Routes は `getCurrentUser()` で認証（ミドルウェアのヘッダー注入に依存しない）
- DB 操作は `createAdminClient()`（service_role）を使用
  - 理由: RLS は JWT claims ベースだが、API Routes では cookie の JWT を Supabase に渡していないため、service_role でバイパスしアプリケーション層で認可制御する（task8 パターン踏襲）
- JWT 再発行は不要（施工実績の変更は JWT ペイロードに影響しない）

---

## 設計方針

### 採用案: REST API + アプリケーション層認可（task8 パターン踏襲）

### API エンドポイント一覧

| メソッド | パス | 目的 | 認証要件 |
|---------|------|------|---------|
| GET | `/api/users/[userId]/construction-records` | ユーザーの施工実績一覧取得 | 認証済み + SMS認証済み |
| POST | `/api/users/[userId]/construction-records` | 施工実績追加 | 認証済み + SMS認証済み + 本人のみ |
| PATCH | `/api/users/[userId]/construction-records/[id]` | 施工実績更新 | 認証済み + SMS認証済み + 本人のみ |
| DELETE | `/api/users/[userId]/construction-records/[id]` | 施工実績削除 | 認証済み + SMS認証済み + 本人のみ |

### URL 設計の根拠

`/api/construction-records` ではなく `/api/users/[userId]/construction-records` を採用。

理由:
- 施工実績はユーザーに従属するリソースであり、RESTful なリソース階層を表現する
- GET で他ユーザーの施工実績を取得する際にも自然な URL 構造となる
- Requirement 6「検索結果からユーザーの施工実績詳細を確認できる」に対応

### 認証・認可パターン

```typescript
// 全エンドポイント共通（認証 + SMS認証 + 企業所属チェック）
const user = await getCurrentUser()
if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
if (!user.phone_verified) return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
if (!user.company_id) return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
```

**リクエスター（操作者）の企業ステータスチェック:**
- 全エンドポイントで、リクエスターが企業に所属していることを確認する（`company_id` が null → 403）
- design.md のエラーハンドリング「仮登録企業・未SMS認証ユーザーのアクセスはミドルウェアで一律ブロック」に準拠
- ミドルウェアはページルートのみ保護するため、API Routes では明示的にチェックする
- **注**: リクエスターの企業が `provisional` / `suspended` でも API 自体は拒否しない。
  理由: 施工実績の登録・閲覧は企業ステータスに依存しない機能（Requirement 3 は「企業に所属するユーザー」としか規定していない）。
  企業ステータスによるブロックが必要なのは案件投稿（Requirement 4.7）や応募（Requirement 2.13）であり、施工実績管理には該当しない。

**GET（一覧取得）の認可:**
- 自分の施工実績: 常に取得可
- 他ユーザーの施工実績: 対象ユーザーが実在し、かつ `active` ステータスの企業に所属している場合のみ取得可
  - 対象 userId が users テーブルに存在しない → 404（レコード 0 件の空配列と明確に区別）
  - 対象ユーザーが企業未所属（company_id = null）→ 404
  - 対象ユーザーの所属企業が `provisional` / `suspended` → 404
  - **根拠**: Requirement 6 AC4「検索結果からユーザーの施工実績詳細を確認できる」は、検索結果に表示されるユーザー（= active 企業所属）を前提としている。RLS の「同一企業メンバー閲覧可」はDB層の最低限の制約であり、API層ではより広いアクセス（active 企業の全ユーザー閲覧可）を提供する。RLS はあくまで admin client バイパス時のフォールバック防御として残す。

**POST / PATCH / DELETE の認可:**
- 本人のみ（`userId` パラメータが JWT の `user_id` と一致すること）

### 施工実績作成フロー

```
[ユーザー] POST /api/users/{userId}/construction-records { content, count, yearsOfExperience }
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. company_id チェック（null → 403）
4. userId パラメータ == JWT の user_id チェック（不一致 → 403）
5. 入力バリデーション
6. admin client で construction_records に INSERT（user_id = userId）
7. レスポンス: 201 Created + 施工実績データ
```

### 施工実績一覧取得フロー

```
[ユーザー] GET /api/users/{userId}/construction-records
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. company_id チェック（null → 403）
4. アクセス制御:
   - 自分のレコード（userId === user.user_id）→ そのまま取得
   - 他ユーザー:
     a. users テーブルで対象 userId の存在確認（不在 → 404）
     b. 対象ユーザーの company_id 取得（null → 404）
     c. companies テーブルで対象企業の status 確認（active 以外 → 404）
5. admin client で construction_records を SELECT（user_id = userId, created_at DESC）
6. レスポンス: 200 OK + 施工実績配列
```

### 施工実績更新フロー

```
[ユーザー] PATCH /api/users/{userId}/construction-records/{id} { content?, count?, yearsOfExperience? }
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. company_id チェック（null → 403）
4. userId パラメータ == JWT の user_id チェック（不一致 → 403）
5. 入力バリデーション（最低 1 フィールド必須）
6. admin client で construction_records を UPDATE（id = id AND user_id = userId）
7. 対象レコードが見つからない → 404
8. レスポンス: 200 OK + 更新後の施工実績データ
```

### 施工実績削除フロー

```
[ユーザー] DELETE /api/users/{userId}/construction-records/{id}
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. company_id チェック（null → 403）
4. userId パラメータ == JWT の user_id チェック（不一致 → 403）
5. admin client で construction_records を DELETE（id = id AND user_id = userId）
6. 対象レコードが見つからない → 404
7. レスポンス: 204 No Content
```

### 入力バリデーション

```typescript
// 施工実績作成時の必須フィールド
interface CreateConstructionRecordInput {
  content: string              // 必須、1〜500文字（施工内容）
  count: number                // 必須、1以上の整数（施工回数）
  yearsOfExperience: number    // 必須、0以上の整数（経験年数）
}

// 施工実績更新時（全フィールド任意、最低1つ必須）
interface UpdateConstructionRecordInput {
  content?: string             // 任意、1〜500文字
  count?: number               // 任意、1以上の整数
  yearsOfExperience?: number   // 任意、0以上の整数
}
```

バリデーションルール:
- `content`: 文字列、1〜500文字（空文字不可）
- `count`: 整数、1以上（0件の施工実績は意味をなさない）
- `yearsOfExperience`: 整数、0以上（0年 = 未経験だが登録は許可）
- 更新時: 空オブジェクト（フィールド指定なし）は 400 エラー
- 更新不可フィールド（`id`, `userId`, `createdAt`, `updatedAt`）はサイレントに無視

### レスポンス形式

**単一レコード（POST / PATCH）:**

```typescript
{
  constructionRecord: {
    id: string
    userId: string
    content: string
    count: number
    yearsOfExperience: number
    createdAt: string   // ISO 8601
    updatedAt: string   // ISO 8601
  }
}
```

**一覧（GET）:**

```typescript
{
  constructionRecords: [
    {
      id: string
      userId: string
      content: string
      count: number
      yearsOfExperience: number
      createdAt: string
      updatedAt: string
    }
  ]
}
```

**エラー時:**

```typescript
{
  error: string
}
```

DB のスネークケースからキャメルケースへの変換は `constructionRecordRowToResponse()` ヘルパー関数で行う。

### UI 設計

施工実績一覧・入力フォームは `/profile` ページ内に配置する。

**コンポーネント構成:**

```
src/app/(protected)/profile/page.tsx         — プロフィールページ（既存予定）
src/components/construction-records/
  ├── ConstructionRecordList.tsx              — 施工実績一覧（自分の場合は編集・削除ボタン付き）
  ├── ConstructionRecordForm.tsx              — 追加・編集フォーム（モーダル or インライン）
  └── ConstructionRecordItem.tsx              — 個別の施工実績表示
```

**UI 仕様:**
- 施工実績一覧: カード形式で表示（施工内容、回数、経験年数）
- 「施工実績を追加」ボタン → フォーム表示
- フォーム: 施工内容（テキスト入力）、施工回数（数値入力）、経験年数（数値入力）
- 編集: 既存レコードの「編集」ボタン → フォームに既存値をプリセット
- 削除: 「削除」ボタン → 確認ダイアログ → 削除実行
- 複数レコード対応: 一覧に複数レコードを表示、追加は何度でも可能
- ローディング状態: API 通信中はボタン無効化 + スピナー表示
- エラー表示: API エラー時はフォーム上部にエラーメッセージ表示

**フォームバリデーション（クライアントサイド）:**
- サーバーサイドと同じルールをクライアントでも実装（二重バリデーション）
- フォーム送信前にバリデーションエラーを表示

---

## 見送った案

### 案 A: `/api/construction-records` フラットルート

施工実績をトップレベルリソースとして `/api/construction-records` にルーティングする案。

**見送り理由:**
- 施工実績はユーザーに従属するリソースであり、URL に所有者（userId）を含めたほうが意図が明確
- 他ユーザーの施工実績取得時に `?userId=xxx` クエリパラメータが必要になり、REST 的でない
- 将来的に他の子リソース（対応可能日程等）を追加する際にも `users/[userId]/` プレフィックスの一貫性が保たれる

### 案 B: RLS を直接活用（anon client 使用）

RLS ポリシーが既に `construction_records` に設定済みのため、anon client を使用して RLS で認可する案。

**見送り理由:**
- task8 で確立したパターン（admin client + アプリケーション層認可）との一貫性を維持する
- API Routes では cookie の JWT を Supabase に渡す仕組みがなく、RLS の `requesting_user_id()` が動作しない
- アプリケーション層で明示的にアクセス制御を行うほうが、ロジックが追跡しやすい

### 案 C: UI を先に実装してから API を作る

UI コンポーネントをモック API で先に作り、後から実 API に差し替える案。

**見送り理由:**
- API が先にあれば、手動テスト（curl）と統合テストで品質を担保できる
- UI は API のレスポンス型に依存するため、API が先のほうが型の整合性を保ちやすい
- task8 のパターン（API → テスト → UI）に準拠する

---

## 影響範囲

### 新規作成ファイル

| ファイル | 目的 |
|---------|------|
| `src/app/api/users/[userId]/construction-records/route.ts` | GET（一覧取得）+ POST（追加） |
| `src/app/api/users/[userId]/construction-records/[id]/route.ts` | PATCH（更新）+ DELETE（削除） |
| `src/lib/construction-records/validation.ts` | 入力バリデーション関数 |
| `src/lib/construction-records/helpers.ts` | DB 行→レスポンス変換（snake→camel） |
| `src/components/construction-records/ConstructionRecordList.tsx` | 施工実績一覧コンポーネント |
| `src/components/construction-records/ConstructionRecordForm.tsx` | 追加・編集フォーム |
| `src/components/construction-records/ConstructionRecordItem.tsx` | 個別施工実績表示 |

### テストファイル（新規作成）

| ファイル | 内容 |
|---------|------|
| `src/__tests__/unit/construction-records/validation.test.ts` | バリデーション関数の単体テスト |
| `src/__tests__/unit/construction-records/helpers.test.ts` | ヘルパー関数の単体テスト |
| `src/__tests__/integration/construction-records/crud.test.ts` | CRUD API の統合テスト |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/middleware.ts` | `/profile` が PROTECTED_ROUTES に含まれていることを確認（既に含まれている場合は変更なし） |

### DB マイグレーション

なし。`construction_records` テーブル・RLS ポリシー・インデックスは全て作成済み。

---

## 実装ステップ

### Step 1: バリデーション関数

`src/lib/construction-records/validation.ts`:
- `validateCreateConstructionRecordInput(body: unknown): CreateConstructionRecordInput | { error: string }`
- `validateUpdateConstructionRecordInput(body: unknown): UpdateConstructionRecordInput | { error: string }`

テスト: `src/__tests__/unit/construction-records/validation.test.ts`
- 正常な入力の通過
- 必須フィールド欠如でエラー
- content 空文字 / 500文字超でエラー
- count 0以下 / 小数でエラー
- yearsOfExperience 負数 / 小数でエラー
- 不正な型の入力でエラー
- 更新時: 空オブジェクトでエラー（最低1フィールド必要）
- 更新不可フィールド（id, userId）の除去

**検証**: テスト全通過。

**コミット可能ポイント**: `feat: add construction record validation functions`

### Step 2: ヘルパー関数

`src/lib/construction-records/helpers.ts`:
- `constructionRecordRowToResponse(row)` — スネークケース→キャメルケース変換
- 型定義: `ConstructionRecordResponse`

テスト: `src/__tests__/unit/construction-records/helpers.test.ts`
- 全フィールドの正確な変換
- null / 空配列のハンドリング

**検証**: テスト全通過 + 型チェック通過。

**コミット可能ポイント**: `feat: add construction record helper functions`

### Step 3: GET + POST API 実装

`src/app/api/users/[userId]/construction-records/route.ts`:

**GET（一覧取得）:**
1. 認証チェック（getCurrentUser → 401 / phone_verified → 403 / company_id → 403）
2. アクセス制御:
   - 自分のレコード（userId === user.user_id）→ そのまま取得
   - 他ユーザー:
     a. users テーブルで対象 userId の存在確認（不在 → 404）
     b. 対象ユーザーの company_id 取得（null → 404）
     c. companies テーブルで status 確認（active 以外 → 404）
3. admin client で `construction_records` を SELECT（`user_id = userId`、`created_at DESC`）
4. レスポンス: 200 OK + 施工実績配列

**POST（追加）:**
1. 認証チェック
2. 本人チェック（userId !== user.user_id → 403）
3. 入力バリデーション
4. admin client で INSERT
5. レスポンス: 201 Created + 施工実績データ

**検証**: curl テストで GET（自分・他ユーザー）、POST の正常系・異常系を確認。

**コミット可能ポイント**: `feat: implement construction record list and create APIs`

### Step 4: PATCH + DELETE API 実装

`src/app/api/users/[userId]/construction-records/[id]/route.ts`:

**PATCH（更新）:**
1. 認証チェック
2. 本人チェック（userId !== user.user_id → 403）
3. 入力バリデーション（最低1フィールド必須）
4. admin client で UPDATE（`id = id AND user_id = userId`）
5. 対象レコードなし → 404
6. レスポンス: 200 OK + 更新後データ

**DELETE（削除）:**
1. 認証チェック
2. 本人チェック（userId !== user.user_id → 403）
3. admin client で DELETE（`id = id AND user_id = userId`）
4. 対象レコードなし → 404
5. レスポンス: 204 No Content

**検証**: curl テストで PATCH、DELETE の正常系・異常系を確認。

**コミット可能ポイント**: `feat: implement construction record update and delete APIs`

### Step 5: 統合テスト

`src/__tests__/integration/construction-records/crud.test.ts`:

| テスト | 検証内容 |
|--------|---------|
| 施工実績追加: 正常系 | レコード作成、全フィールド返却、201 |
| 施工実績追加: SMS 未認証 | 403 Forbidden |
| 施工実績追加: 企業未所属（company_id=null） | 403 Forbidden |
| 施工実績追加: 他人の userId | 403 Forbidden |
| 施工実績追加: バリデーションエラー | 400 Bad Request |
| 施工実績一覧取得: 自分 | 200 OK + 全レコード |
| 施工実績一覧取得: 同一企業メンバー（active 企業） | 200 OK |
| 施工実績一覧取得: 他企業（active） | 200 OK |
| 施工実績一覧取得: 他企業（provisional） | 404 Not Found |
| 施工実績一覧取得: 存在しない userId | 404 Not Found |
| 施工実績一覧取得: 対象ユーザーが企業未所属 | 404 Not Found |
| 施工実績一覧取得: レコードなし（ユーザー存在、0件） | 200 OK + 空配列 |
| 施工実績一覧取得: リクエスター企業未所属 | 403 Forbidden |
| 施工実績更新: 正常系 | 200 OK + 更新反映 |
| 施工実績更新: 存在しないレコード | 404 Not Found |
| 施工実績更新: 他人のレコード | 403 Forbidden |
| 施工実績削除: 正常系 | 204 No Content |
| 施工実績削除: 存在しないレコード | 404 Not Found |
| 施工実績削除: 他人のレコード | 403 Forbidden |
| phone_verified=false 全操作 | 403 Forbidden |

**検証**: 全テスト通過。

**コミット可能ポイント**: `test: add construction record CRUD integration tests`

### Step 6: UI コンポーネント実装

**ConstructionRecordItem.tsx:**
- 施工内容、回数、経験年数の表示
- 自分のレコードの場合: 編集・削除ボタン表示

**ConstructionRecordForm.tsx:**
- 施工内容（テキスト入力）、施工回数（数値入力）、経験年数（数値入力）
- 新規追加モード / 編集モード（既存値プリセット）
- クライアントサイドバリデーション（サーバーと同じルール）
- 送信中のローディング状態
- エラー表示

**ConstructionRecordList.tsx:**
- 施工実績一覧表示（ConstructionRecordItem を使用）
- 「施工実績を追加」ボタン
- 追加・編集フォーム表示制御（state 管理）
- API 通信（fetch）+ ローディング・エラーハンドリング
- 削除確認ダイアログ

**プロフィールページ統合:**
- `src/app/(protected)/profile/page.tsx` に ConstructionRecordList を配置

**検証**: ブラウザでの手動確認（追加・編集・削除・一覧表示）。

**コミット可能ポイント**: `feat: implement construction record UI components`

### Step 7: 最終検証

```bash
npm run verify   # lint + type-check + test
npm run build    # ビルド成功確認
```

**最終コミット**: `feat: implement construction record management (task 13)`

---

## エラーハンドリング

| エラーケース | HTTP ステータス | 対応 |
|-------------|----------------|------|
| 未認証 | 401 Unauthorized | `getCurrentUser()` が null |
| SMS 未認証 | 403 Forbidden | `phone_verified = false` |
| 企業未所属 | 403 Forbidden | `company_id = null`（リクエスター） |
| 他人のレコードへの書き込み | 403 Forbidden | `userId !== user.user_id` |
| 入力バリデーションエラー | 400 Bad Request | 具体的なエラーメッセージ |
| レコードが見つからない | 404 Not Found | DB で見つからない（自分のレコードのみ） |
| 対象ユーザーが存在しない（GET） | 404 Not Found | users テーブルに userId が不在 |
| 対象ユーザーが企業未所属（GET） | 404 Not Found | 対象ユーザーの company_id が null |
| 対象ユーザーの企業が non-active（GET） | 404 Not Found | 対象ユーザーの所属企業が provisional / suspended |
| UUID 形式不正 | 404 Not Found | DB エラーを catch して 404 に変換 |
| DB エラー | 500 Internal Server Error | ログ出力（user_id + 操作種別） |

**ログ方針**: task8 と同様。エラーログには user_id と操作種別を含めるが、リクエストボディ全体は含めない。

---

## セキュリティ考慮事項

1. **認証・認可**: 全エンドポイントで JWT 検証。書き込み操作は本人のみ
2. **企業所属チェック**: 全エンドポイントで `company_id` の存在を確認（企業未所属ユーザーのアクセス防止）
3. **入力バリデーション**: 文字数制限、型チェック、整数チェック
4. **更新可能フィールドの制限**: ホワイトリスト方式（content, count, yearsOfExperience のみ）
5. **userId パラメータの検証**: JWT の user_id と一致しない場合は 403（IDOR 防止）
6. **phone_verified 必須**: 全 API エンドポイントで SMS 認証完了をチェック（Requirement 1 AC4 準拠）
7. **二重バリデーション**: クライアント + サーバーの両方でバリデーション（クライアントのみの検証は信用しない）
8. **DELETE の WHERE 句**: `id = id AND user_id = userId` で他人のレコード削除を防止
9. **対象ユーザー存在確認（GET）**: 他ユーザー閲覧時に users テーブルで存在確認し、不在なら 404（レコード 0 件の空配列と明確に区別）

---

## テスト計画

### 単体テスト（Vitest）

| テスト | 検証内容 |
|--------|---------|
| 作成バリデーション | 必須フィールド、文字数制限、型チェック、整数チェック |
| 更新バリデーション | 任意フィールド、空オブジェクト拒否、不正フィールド除去 |
| ヘルパー: snake→camel 変換 | 全フィールドの正確な変換 |

### 統合テスト（Vitest + Supabase ローカル）

Step 5 の表を参照。

### 手動検証（開発環境）

1. LINE ログイン → SMS 認証 → プロフィールページで施工実績追加
2. 施工実績一覧に追加したレコードが表示されること
3. 編集ボタンでフォームが既存値でプリセットされること
4. 更新後にリストが即反映されること
5. 削除確認ダイアログ → 削除実行 → リストから消えること
6. 複数レコードの追加・表示が正常であること

---

## リスクとロールバック

| リスク | 軽減策 |
|--------|--------|
| DB マイグレーション不要のため DB レベルのリスクは低い | — |
| IDOR（他人のレコードへのアクセス） | userId パラメータ検証 + WHERE 句で二重防御 |
| UI 状態管理の複雑さ（追加・編集・削除の状態遷移） | シンプルな state 管理（useState）で対応。状態遷移が複雑化したら useReducer に移行 |
| バリデーションのクライアント/サーバー不整合 | サーバーサイドバリデーションを信頼の源とする。クライアントは UX 向上目的のみ |

**ロールバック**: 個別コミットのため `git revert` で戻せる。DB マイグレーションは不要なため DB のロールバックも不要。

---

## 未決事項

1. **プロフィールページの全体レイアウト**: タスク 12（ユーザープロフィール CRUD）との統合方法。タスク 12 が先に実装される場合はそのレイアウトに合わせる。タスク 13 が先の場合は最小限のプロフィールページを作成し、タスク 12 で拡張する。
2. **施工実績の表示順**: 現在は `created_at DESC`（新しい順）。ユーザーによるドラッグ&ドロップ並び替えは初期スコープ外。

---

## Codex レビュー結果（2026-03-13）

### 初回レビュー: NEEDS WORK

**指摘事項と対応:**

| # | 指摘 | 対応 |
|---|------|------|
| 1 | API 全操作で「requester が会社所属かつ active 企業か」を明示チェックする手順がない | 全フローに `company_id` チェック（null → 403）を追加。ただし企業 status チェックは施工実績管理には不要と判断（根拠を認可パターンセクションに明記） |
| 2 | GET 他ユーザー取得時に対象ユーザーの存在確認（users テーブル）を先に行う手順がない | GET フローに users テーブルでの存在確認ステップを追加。不在 → 404（レコード 0 件と区別） |
| 3 | 「他ユーザーの所属企業が active なら取得可」の根拠が曖昧。RLS との差分理由が不明確 | 認可パターンセクションに Requirement 6 AC4 準拠の根拠と RLS との差分理由を明記 |
| 4 | requester が company_id=null の場合の API 応答が未定義 | 全フローに company_id null チェック追加。統合テストにも追加 |
| 5 | userId が存在しない場合のエラーパスが未定義（レコード 0 件と区別不能） | GET フローに対象ユーザー存在確認を追加。統合テストに「存在しない userId → 404」を追加 |

---

## 実装 PR

_（実装後に記載）_
