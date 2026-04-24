# Task 6: 電話番号変更・再認証フロー Plan

**日付:** 2026-03-13
**タグ:** auth, phone, sms, reverification, security
**ステータス:** Draft（codex レビュー指摘反映済み）

---

## 背景 / 目的

建設円陣アプリでは LINE ログイン後に SMS 認証で携帯電話番号を確認する（AC 1.2）。
ユーザーが携帯電話番号を変更した場合、新しい番号での SMS 再認証を強制し、
再認証が完了するまで全機能をロックする必要がある（AC 1.9, AC 1.10）。

本 Plan は task.md のタスク 6（電話番号変更・再認証フロー）をカバーする。
design.md の `AuthService.updatePhoneNumber()` メソッドに準拠して実装する。

## 非ゴール（今回やらないこと）

- SMS 認証の送信・検証 API 自体の実装（タスク 5 のスコープ）
- Twilio 連携の初期セットアップ（タスク 5 のスコープ）
- 初回 SMS 認証画面の UI（タスク 7 のスコープ）
- LINE アカウント連携解除（Requirement 1.8 — 別タスク）
- プロフィール画面全体の実装（タスク 12 のスコープ。マスク表示ヘルパーのみ本タスク）

## 関連する過去 plan

- [2026-03-12_line-login.md](./2026-03-12_line-login.md)
  - JWT ペイロードに `phone_verified` フラグが含まれる
  - ミドルウェアで `phone_verified=false` → `/auth/register` へリダイレクト済み
  - `signJWT` / `verifyJWT` / `getCurrentUser` / `requireAuth` ヘルパーが実装済み
  - レート制限ユーティリティ `checkRateLimit` が実装済み
- [2026-03-12_phase1-foundation.md](./2026-03-12_phase1-foundation.md)
  - `users` テーブル: `phone_number TEXT UNIQUE`（nullable）、`phone_verified BOOLEAN`
  - `sms_verification_codes` テーブル: `phone_number`, `code`, `expires_at`, `verified`
  - RLS: `sms_verification_codes` は service_role 経由のみアクセス可
  - Supabase admin クライアント設定済み

## 前提条件・制約

- **requirements.md / design.md からの逸脱禁止**
- **タスク 5（SMS 認証実装）が完了していること** — 本タスクはタスク 5 の SMS 送信・検証 API（`/api/auth/sms/send`, `/api/auth/sms/verify`）を再利用する
- design.md の `AuthService.updatePhoneNumber(userId, newPhoneNumber)` に準拠
- design.md の `NotificationType` に `phone_reverification_required` が定義済み
- JWT HS256, 7 日有効期限, httpOnly cookie（LINE Login plan で確定済み）
- ミドルウェアの `phone_verified=false` → `/auth/register` リダイレクトを活用

---

## 設計方針

### 採用案: 即時更新 + 全機能ロック + 補償ロールバック方式

電話番号変更時に以下を実行する:

1. 新しい電話番号のバリデーション（形式 + 重複チェック + 同一番号チェック）
2. 現在の `phone_number` を変数に退避（補償ロールバック用）
3. `users.phone_number` を新しい番号に更新 + `phone_verified = false`
4. SMS 認証コードを新しい番号に送信（タスク 5 のインフラを再利用）
   - **失敗時**: 退避した旧番号に補償更新（phone_number を旧値に戻し、phone_verified も旧値に復元）
5. JWT を `phone_verified: false` で再発行
6. 以降、既存ミドルウェアにより全機能ロック → 再認証画面へ

```
[ユーザー] → POST /api/auth/phone/change { newPhoneNumber }
               ↓
        バリデーション（形式 + 重複 + 同一番号チェック）
               ↓
        旧 phone_number を退避
               ↓
        DB: UPDATE users SET phone_number = $1, phone_verified = false
               ↓
        SMS 送信（タスク 5 の sendSmsVerification を呼び出し）
          ├─ 成功 → JWT 再発行（phone_verified: false）
          │         → レスポンス: { success: true, maskedPhone: "090-****-5678" }
          └─ 失敗 → 補償: UPDATE users SET phone_number = 旧値, phone_verified = 旧値
                    → 500 エラー（SMS送信失敗を通知）
               ↓
[ミドルウェア] → phone_verified=false → /auth/register → /auth/reverify へ転送
               ↓
[ユーザー] → SMS コード入力 → POST /api/auth/sms/verify（タスク 5 の既存 API）
               ↓
        DB: UPDATE users SET phone_verified = true
               ↓
        JWT 再発行（phone_verified: true）
               ↓
        /dashboard へリダイレクト（全機能復帰）
```

**採用理由:**
- task.md の仕様「変更時に `phone_verified = false` に設定」に厳密に準拠
- design.md の `updatePhoneNumber` メソッドが「電話番号変更・再認証トリガー」を 1 メソッドで定義
- 既存ミドルウェア（`phone_verified=false` → リダイレクト）をそのまま活用でき、追加のゲーティングロジック不要
- タスク 5 の SMS 送信・検証 API を完全に再利用
- SMS 送信（外部 API）は DB トランザクションに含められないため、明示的な補償ロールバックで整合性を担保

### 複数セッション対策（AC 1.10: 全機能ロック）

電話番号変更後、別端末/別ブラウザの古い JWT（`phone_verified=true`）が有効なままだと
AC 1.10（全機能ロック）に違反する。

**対策: `phone_verified_at` カラムの追加 + ミドルウェアでの DB 照合**

```sql
-- マイグレーション: users テーブルにカラム追加
ALTER TABLE users ADD COLUMN phone_verified_at TIMESTAMPTZ;
```

JWT ペイロードに `phone_verified_at` を追加:
```typescript
interface JWTPayload {
  user_id: string
  company_id: string | null
  line_user_id: string
  role: 'admin' | 'member'
  phone_verified: boolean
  phone_verified_at: number | null  // ★ 追加: Unix timestamp
  iat: number
  exp: number
}
```

ミドルウェアでの照合:
```typescript
// 保護ルートへのアクセス時（phone_verified=true の JWT のみ対象）
if (user.phone_verified && isProtectedRoute(pathname)) {
  // DB の phone_verified を確認（古い JWT の無効化）
  const dbUser = await getPhoneVerifiedStatus(user.user_id)
  if (!dbUser.phone_verified) {
    // DB では未認証 → JWT が古い → 再認証画面へ
    return redirectTo('/auth/register', request)
  }
}
```

**パフォーマンス考慮:**
- 保護ルートアクセス時のみ DB 照合（公開ルート・API ルートはスキップ）
- `users` テーブルの PRIMARY KEY（UUID）による参照のため高速
- 将来的に Redis キャッシュの導入も可能

> **注**: この DB 照合は design.md のスキーマに `phone_verified_at` カラムを追加するため、
> 厳密には design.md からの軽微な逸脱となる。ただし、AC 1.10（全機能ロック）を
> 複数セッションで保証するために必要な変更であり、ユーザー承認を求める（未決事項に記載）。

### 見送った案

#### 案 B: 2段階方式（仮更新 + 検証後に確定）

新しい電話番号を一時テーブルに保存し、SMS 検証が完了してから `users.phone_number` を更新する。

**見送り理由:**
- task.md が「変更時に `phone_verified = false` に設定」と明示しており、即時更新を前提としている
- 一時テーブルの追加は design.md のスキーマに存在しない（逸脱）
- 全機能ロック（AC 1.10）の実現に追加の状態管理が必要になり複雑化
- 旧番号への復帰が必要な場合は別途検討（未決事項に記載）

#### 案 C: 現在の電話番号の SMS 認証を先に要求

変更前に現在の番号で SMS 認証を行い、本人確認後に新番号へ変更する。

**見送り理由:**
- design.md の `updatePhoneNumber` は `userId` と `newPhoneNumber` のみを引数に取り、現在番号の再認証は定義されていない
- requirements.md の AC 1.9 も「新しい番号でのSMS再認証が必須」のみ記載
- 追加のセキュリティ層として将来検討可能だが、現時点では仕様外

#### 案 D: JWT のみで全セッション制御（DB 照合なし）

`phone_verified_at` を JWT にのみ持たせ、DB 照合を行わない。

**見送り理由:**
- JWT は自己完結型トークンのため、発行済みの他セッション JWT を無効化できない
- AC 1.10 の「全機能ロック」を複数セッションで保証できない
- DB 照合のコストは PRIMARY KEY 参照のため許容範囲内

---

## 影響範囲

### 新規作成ファイル

| ファイル | 目的 |
|---------|------|
| `src/app/api/auth/phone/change/route.ts` | 電話番号変更 API エンドポイント |
| `src/lib/auth/phone.ts` | 電話番号バリデーション・マスク表示ユーティリティ |
| `src/app/(auth)/auth/reverify/page.tsx` | 再認証画面（電話番号変更後の SMS 認証 UI） |
| `src/__tests__/unit/auth/phone.test.ts` | 電話番号ユーティリティの単体テスト |
| `src/__tests__/integration/auth/phone-change.test.ts` | 電話番号変更フローの統合テスト |
| `supabase/migrations/XXXXXXXX_add_phone_verified_at.sql` | `phone_verified_at` カラム追加 |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/middleware.ts` | `/auth/reverify` を REGISTRATION_ROUTES に追加 + `phone_verified=true` の JWT に対する DB 照合追加 |
| `src/app/(auth)/auth/register/page.tsx` | Server Component で `phone_number IS NOT NULL AND phone_verified = false` を判定し `redirect('/auth/reverify')` |
| `src/lib/auth/jwt.ts` | `JWTPayload` に `phone_verified_at` フィールド追加 |
| `src/types/domain.ts` | `User` に `phoneVerifiedAt` フィールド追加 |

### 変更しないファイル

| ファイル | 理由 |
|---------|------|
| `src/lib/auth/session.ts` | セッションヘルパーは変更不要 |
| DB スキーマ（既存テーブル） | `users.phone_number`, `phone_verified`, `sms_verification_codes` は既存 |

---

## API 設計詳細

### `POST /api/auth/phone/change`

**リクエスト:**
```typescript
{
  newPhoneNumber: string  // 例: "09012345678"
}
```

**処理フロー:**
```typescript
1. レート制限チェック（IP + ユーザー ID ベース、3回/時間 — 電話番号変更は高セキュリティ操作）
2. セッション検証（requireAuth() — ログイン済みユーザーのみ）
3. リクエストボディのパース・バリデーション
4. 電話番号フォーマット検証（validatePhoneNumber()）
5. 現在のユーザー情報を DB から取得（旧 phone_number, phone_verified を退避）
6. 同一番号チェック: 正規化後の新番号 === 旧番号なら 200 OK（no-op）で返す
   → phone_verified は変更しない
7. 重複チェック: SELECT id FROM users WHERE phone_number = $1 AND id != $2
   → 重複あり: 409 Conflict
8. DB 更新:
   UPDATE users
   SET phone_number = $1, phone_verified = false, phone_verified_at = NULL, updated_at = NOW()
   WHERE id = $2
   RETURNING *
9. SMS 認証コード送信（タスク 5 の sendSmsVerification を内部呼び出し）
   → 失敗時: 補償更新 — UPDATE users SET phone_number = 旧値, phone_verified = 旧値, phone_verified_at = 旧値
   → 補償更新も失敗した場合: エラーログ出力 + 500 レスポンス
10. JWT 再発行:
    signJWT({
      user_id, company_id, line_user_id, role,
      phone_verified: false,
      phone_verified_at: null
    })
11. レスポンス cookie に新 JWT を設定
12. レスポンス: 200 OK { success: true, maskedPhone: "090-****-5678" }
```

**エラーレスポンス:**

| ステータス | 条件 | レスポンス |
|-----------|------|----------|
| 400 | 電話番号フォーマット不正 | `{ error: 'invalid_phone_format' }` |
| 401 | 未認証 | `{ error: 'unauthorized' }` |
| 409 | 電話番号重複 | `{ error: 'phone_already_registered' }` |
| 429 | レート制限超過 | `{ error: 'rate_limit_exceeded' }` |
| 500 | DB/SMS 送信エラー | `{ error: 'internal_error' }` |

### 電話番号バリデーション仕様

```typescript
// src/lib/auth/phone.ts

/**
 * 日本の携帯電話番号をバリデーション
 * - 070/080/090 で始まる
 * - ハイフンあり/なし両対応
 * - 正規化して 11 桁の数字のみに変換
 */
export function validatePhoneNumber(phone: string): {
  valid: boolean
  normalized: string | null  // 正規化後の番号（ハイフンなし）
  error?: string
}

/**
 * 電話番号をマスク表示（AC 1.11）
 * 例: "09012345678" → "090-****-5678"
 */
export function maskPhoneNumber(phone: string): string
```

**バリデーションルール:**
- 入力: `090-1234-5678`, `09012345678`, `080-1234-5678` 等
- 正規化: ハイフン除去 → 11 桁数字のみ
- 先頭 3 桁: `070`, `080`, `090` のいずれか
- 合計桁数: 11 桁

### マスク表示仕様（AC 1.11）

```
入力: "09012345678"
出力: "090-****-5678"

ルール:
- 先頭 3 桁を表示
- 中央 4 桁を **** に置換
- 末尾 4 桁を表示
- ハイフン区切りで表示
```

---

## ミドルウェア変更

### 変更 1: `/auth/reverify` のルート追加

`/auth/reverify` を `REGISTRATION_ROUTES` に追加し、
認証済み + SMS 未認証のユーザーのみアクセス可能にする。

### 変更 2: DB 照合による複数セッション対策

`phone_verified=true` の JWT を持つユーザーが保護ルートにアクセスした際、
DB の `phone_verified` フラグを確認する。DB 側が `false` なら JWT が古いとみなし、
再認証画面へリダイレクトする。

```typescript
// src/middleware.ts の変更点

if (isProtectedRoute(pathname)) {
  if (!user) return redirectTo('/auth/login', request)
  if (!user.phone_verified) {
    return redirectTo('/auth/register', request)
  }
  // ★ 追加: DB 照合による phone_verified の最新状態チェック
  const dbVerified = await checkPhoneVerifiedInDb(user.user_id)
  if (!dbVerified) {
    return redirectTo('/auth/register', request)
  }
  if (!user.company_id) return redirectTo('/auth/register', request)
  // ...ヘッダーにユーザー情報を埋め込み
}
```

### 変更 3: `/auth/register` → `/auth/reverify` のサーバーサイドリダイレクト

`/auth/register` ページの Server Component で DB を参照し、
`phone_number IS NOT NULL AND phone_verified = false` なら
Next.js の `redirect('/auth/reverify')` でサーバーサイドリダイレクトする。
クライアントサイドリダイレクトは使わない（AC 1.10 の UI ちらつき防止）。

```typescript
// src/app/(auth)/auth/register/page.tsx
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'  // キャッシュ無効化

export default async function RegisterPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/login')

  // DB からユーザー情報取得
  const dbUser = await getUserById(user.user_id)

  // 電話番号変更後の再認証ケース → 専用ページへ転送
  if (dbUser?.phone_number && !dbUser.phone_verified) {
    redirect('/auth/reverify')
  }

  // 通常の初回登録フロー
  // ...
}
```

---

## SMS 再送のセキュリティ

再認証画面での SMS コード再送は、リクエストボディから電話番号を受け取らず、
**サーバー側で認証ユーザーの現在の `phone_number` を DB から取得して送信する**。
これにより、任意の番号への SMS 送信を防止する。

```typescript
// /api/auth/sms/send の再送フロー（タスク 5 側への要件）
// - リクエストボディの phone_number は無視（または受け付けない）
// - JWT の user_id から DB の phone_number を取得
// - その番号にのみ SMS を送信
```

> **注**: この制約はタスク 5 の SMS 送信 API 設計に影響する。
> タスク 5 側で「認証済みユーザーの再送は DB の phone_number のみ使用」を
> 実装する必要がある。これはタスク 5 Plan との整合性確認が必要。

---

## 再認証画面（`/auth/reverify`）

### UI 構成

```
┌──────────────────────────────────────┐
│          電話番号の再認証              │
│                                      │
│  新しい電話番号に SMS 認証コードを     │
│  送信しました。                       │
│                                      │
│  送信先: 090-****-5678               │
│                                      │
│  ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐ │
│  │    │ │    │ │    │ │    │ │    │ │    │ │
│  └────┘ └────┘ └────┘ └────┘ └────┘ └────┘ │
│                                      │
│  [認証する]                           │
│                                      │
│  コードが届かない場合                  │
│  [再送信する]  (60秒クールダウン)      │
│                                      │
│  ※ 認証が完了するまで                 │
│    全ての機能はご利用いただけません     │
└──────────────────────────────────────┘
```

### 機能要件

- Server Component で DB からユーザーの `phone_number` を取得（マスク表示用）
- マスク表示された電話番号を表示（`maskPhoneNumber`）
- 6 桁の認証コード入力フィールド
- 認証ボタン → `POST /api/auth/sms/verify`（タスク 5 の既存 API）
- 再送信ボタン → `POST /api/auth/sms/send`（タスク 5 の既存 API。**電話番号はサーバー側で取得**）
- 再送信クールダウン: 60 秒
- 認証成功 → JWT 再発行 → `/dashboard` へリダイレクト
- 全機能ロックの案内メッセージ表示（AC 1.10）

### ルーティング制御

- `/auth/reverify` は認証済み（JWT あり）かつ `phone_verified=false` のユーザーのみアクセス可
- `phone_verified=true` の場合は `/dashboard` へリダイレクト
- 未認証の場合は `/auth/login` へリダイレクト

---

## 実装ステップ

### Step 1: DB マイグレーション（phone_verified_at カラム追加）

```sql
-- supabase/migrations/XXXXXXXX_add_phone_verified_at.sql
ALTER TABLE users ADD COLUMN phone_verified_at TIMESTAMPTZ;

-- 既存の phone_verified=true ユーザーには現在時刻を設定
UPDATE users SET phone_verified_at = updated_at WHERE phone_verified = true;
```

`src/types/domain.ts` の `User` に `phoneVerifiedAt: Date | null` を追加。
`src/lib/auth/jwt.ts` の `JWTPayload` に `phone_verified_at: number | null` を追加。

`npx supabase db reset` で適用確認。型再生成: `npm run db:generate-types`。

**検証**: マイグレーション適用成功 + 型チェック通過。

**コミットポイント**: `feat: add phone_verified_at column for multi-session invalidation`

### Step 2: 電話番号ユーティリティ実装

`src/lib/auth/phone.ts`:
- `validatePhoneNumber(phone: string)` — フォーマット検証 + 正規化
- `maskPhoneNumber(phone: string)` — マスク表示（AC 1.11）

テスト: `src/__tests__/unit/auth/phone.test.ts`
- 正常な電話番号（ハイフンあり/なし）の検証
- 不正な電話番号（桁数不足、先頭不正、英字混入）の拒否
- マスク表示の正確性（`090-****-5678`）
- エッジケース: 空文字、null、国際形式

**検証**: テスト全通過。

**コミットポイント**: `feat: add phone number validation and masking utilities`

### Step 3: 電話番号変更 API 実装

`src/app/api/auth/phone/change/route.ts`:
- POST ハンドラ
- レート制限（IP + ユーザー ID、3回/時間）
- セッション検証（`requireAuth()`）
- 電話番号バリデーション
- **同一番号チェック（no-op で 200 OK を返し、phone_verified は変更しない）**
- 重複チェック（DB SELECT）
- DB 更新（`phone_number`, `phone_verified=false`, `phone_verified_at=NULL`）
- SMS 送信（タスク 5 のヘルパー関数を呼び出し）
- **SMS 送信失敗時の補償ロールバック（旧 phone_number, 旧 phone_verified に復元）**
- JWT 再発行

テスト: `src/__tests__/integration/auth/phone-change.test.ts`
- 正常系: 電話番号変更 → phone_verified=false → JWT 更新
- 同一番号変更 → 200 OK no-op（phone_verified 維持）
- 重複電話番号 → 409 Conflict
- 不正フォーマット → 400 Bad Request
- 未認証 → 401 Unauthorized
- レート制限超過 → 429 Too Many Requests
- SMS 送信失敗 → 補償ロールバック確認（phone_number が旧値、phone_verified=true のまま）
- 補償ロールバック失敗 → 500 エラー + エラーログ

**検証**: テスト全通過 + DB 状態確認。

**コミットポイント**: `feat: implement phone number change API with compensation rollback`

### Step 4: ミドルウェア更新

`src/middleware.ts`:
- `/auth/reverify` を `REGISTRATION_ROUTES` に追加
- `phone_verified=true` の JWT に対する DB 照合追加（複数セッション対策）

`src/app/(auth)/auth/register/page.tsx`:
- `export const dynamic = 'force-dynamic'`
- Server Component で DB 参照 → `phone_number IS NOT NULL AND phone_verified = false` → `redirect('/auth/reverify')`（サーバーサイドリダイレクト）

**検証**: 以下のシナリオを確認
- 初回登録ユーザー（phone_number=null） → `/auth/register` に留まる
- 電話番号変更ユーザー（phone_number!=null, phone_verified=false） → `/auth/reverify` へサーバーサイド転送
- 認証済みユーザー → `/dashboard`
- **別端末の古い JWT（phone_verified=true）** → DB 照合で再認証画面へリダイレクト

**コミットポイント**: `feat: add multi-session phone verification check in middleware`

### Step 5: 再認証画面 UI 実装

`src/app/(auth)/auth/reverify/page.tsx`:
- `export const dynamic = 'force-dynamic'`
- Server Component で DB からユーザーの phone_number を取得（マスク表示用）
- SMS コード入力フォーム（6 桁）
- 認証ボタン → `/api/auth/sms/verify` 呼び出し
- 再送信ボタン（60 秒クールダウン） → `/api/auth/sms/send` 呼び出し（**電話番号をリクエストに含めない**）
- 全機能ロック案内メッセージ
- 認証成功 → `/dashboard` へリダイレクト

**検証**: 手動確認 + スナップショットテスト（可能なら）

**コミットポイント**: `feat: add phone reverification page with SMS code input`

### Step 6: セルフレビューループ

- `npm run lint` — エラーゼロ
- `npm run type-check` — 型エラーゼロ
- `npm run test` — 全テスト通過
- `git diff` — 不要なデバッグコード、ハードコード値がないことを確認
- SQL 変更あり → EXPLAIN 検証

**コミットポイント**: セルフレビューで発見した問題の修正コミット

### Step 7: codex-delegate コードレビュー

```bash
timeout 360s codex-delegate --role code-reviewer --full-auto </dev/null
```

指摘があれば修正し、Step 6 を再度回す。

---

## リスクとロールバック

| リスク | 軽減策 |
|--------|--------|
| タスク 5（SMS 認証基盤）が未完了 | 本タスクはタスク 5 完了後に実装開始。SMS 送信/検証のインターフェースを先に定義し、モックでテスト可能にする |
| SMS 送信失敗で旧番号に戻れない | 補償ロールバック: SMS 送信失敗時に旧 phone_number + 旧 phone_verified に復元。補償更新も失敗した場合はエラーログ + 500 レスポンス |
| 同時リクエストによる phone_number UNIQUE 制約違反 | DB の UNIQUE 制約がガード。アプリ側で 409 エラーハンドリング |
| 同一番号への変更で phone_verified が誤って false になる | 同一番号チェックで no-op を返す |
| 複数端末の古い JWT で全機能ロックが破れる（AC 1.10） | ミドルウェアで DB の phone_verified を照合。DB が false なら古い JWT でもブロック |
| ミドルウェアの DB 照合によるレイテンシ増加 | PRIMARY KEY 参照のため高速。将来的に Redis キャッシュ導入可 |
| `phone_verified_at` カラム追加が design.md からの逸脱 | AC 1.10 準拠に必要な最小限の変更。ユーザー承認を取得する（未決事項） |

**ロールバック**: 各ステップが個別コミットのため `git revert` で戻せる。マイグレーションは `ALTER TABLE users DROP COLUMN phone_verified_at` で戻せる。

---

## テスト計画

### 単体テスト（Vitest）

| テスト | 検証内容 |
|--------|---------|
| `validatePhoneNumber` | 正常系（ハイフンあり/なし）、異常系（桁数不正、先頭不正、英字混入、空文字） |
| `maskPhoneNumber` | `09012345678` → `090-****-5678`、`08011112222` → `080-****-2222` |

### 統合テスト（Vitest + Supabase ローカル）

| テスト | 検証内容 |
|--------|---------|
| 電話番号変更（正常系） | DB 更新確認（phone_number, phone_verified=false, phone_verified_at=NULL）、JWT の phone_verified=false |
| 同一番号変更 | 200 OK no-op。phone_verified, phone_verified_at が変更前のまま |
| 電話番号重複 | 409 Conflict レスポンス |
| フォーマット不正 | 400 Bad Request レスポンス |
| 未認証アクセス | 401 Unauthorized レスポンス |
| レート制限 | 4回目のリクエストで 429（3回/時間） |
| SMS 送信失敗時の補償ロールバック | phone_number が旧値、phone_verified=true のまま |
| 複数セッションの JWT 無効化 | DB phone_verified=false → 古い JWT でもミドルウェアがブロック |

### 手動検証シナリオ

1. ログイン済みユーザーが電話番号を変更 → 全機能ロック確認（AC 1.10）
2. 再認証画面でマスク表示確認（AC 1.11）
3. SMS コード入力 → 認証成功 → 全機能復帰
4. 既に登録済みの電話番号で変更試行 → エラー表示（AC 1.12）
5. 電話番号変更後にページリロード → 再認証画面にリダイレクト
6. **別端末でログイン中 → 電話番号変更後にそちらも機能ロック確認**
7. **同じ電話番号で変更 → 何も変わらない（no-op）確認**

### E2E テスト（タスク 41 で対応）

- 電話番号変更 → 再認証フロー全体の E2E テストはタスク 41 のスコープ

---

## Codex レビュー結果（2026-03-13）

### 初回レビュー: NEEDS WORK

**指摘事項と対応:**

| # | 指摘 | 対応 |
|---|------|------|
| 1 | 複数セッションの古い JWT（phone_verified=true）で全機能ロック（AC 1.10）が破れる | `phone_verified_at` カラム追加 + ミドルウェアで DB 照合を導入 |
| 2 | 同一番号への変更で phone_verified=false になるバグリスク | 同一番号チェック追加。一致時は 200 OK no-op で phone_verified を維持 |
| 3 | SMS 送信失敗時の補償手順が不明確（外部 API はトランザクションに含められない） | 旧 phone_number / phone_verified を退避 → SMS 失敗時に補償更新で復元する手順を明記 |
| 4 | SMS 再送が任意番号に送れると悪用される | 再送 API はリクエストの phone_number を使わず、DB からユーザーの現在の phone_number を取得して送信 |
| 5 | `/auth/register` → `/auth/reverify` がクライアントリダイレクトだと AC 1.10 の UI ちらつき | Server Component の `redirect()` + `force-dynamic` でサーバーサイドリダイレクトに変更 |
| 6 | IP ベースのレート制限のみでは共有環境で不十分 | IP + ユーザー ID の二重レート制限に変更（3回/時間） |

---

## 未決事項

1. **タスク 5 の完了状況**: SMS 送信 API（`/api/auth/sms/send`）、検証 API（`/api/auth/sms/verify`）が未実装の場合、本タスクはブロックされる。タスク 5 の完了を前提とする。
2. **`phone_verified_at` カラム追加の承認**: design.md のスキーマに存在しないカラムの追加。AC 1.10（複数セッションでの全機能ロック）を保証するために必要。ユーザー承認が必要。
3. **タスク 5 の SMS 再送 API との整合性**: 再送時に「認証済みユーザーの DB 上の phone_number のみに送信」する制約をタスク 5 側に要求。タスク 5 Plan との調整が必要。
4. **電話番号変更の頻度制限**: レート制限（3回/時間）に加え、1日あたりの変更回数制限を設けるべきか。requirements.md には明示なし。将来検討。
5. **管理者への通知**: 電話番号変更時に `phone_reverification_required` 通知をユーザーに送るべきか。design.md に `NotificationType` として定義されているが、タスク 22（通知基盤）の完了が前提。通知送信は通知基盤完了後に追加する。
6. **再認証画面のデザイン**: 本 Plan ではワイヤーフレームレベル。詳細デザインはタスク 7（初回登録フロー画面）と統一的に決定することを推奨。
7. **ミドルウェア DB 照合のパフォーマンス**: 保護ルートアクセスごとに DB 参照が発生。初期段階では PRIMARY KEY 参照で問題ないが、スケール時は Redis キャッシュ等の最適化を検討。

---

## 実装 PR

_（実装後に記載）_
