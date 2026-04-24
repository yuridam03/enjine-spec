# Task 5: SMS認証実装 Plan

**日付:** 2026-03-13
**タグ:** auth, sms, twilio, phone-verification, security
**ステータス:** Draft

---

## 背景 / 目的

建設円陣アプリの認証フローにおいて、LINEログイン（タスク4完了済み）に続く
SMS認証（携帯電話番号の確認）を実装する。

requirements.md AC 1.2〜1.4 により：
- 初回登録時にSMS認証が必須
- 認証コードの有効期限は5分間
- SMS認証完了まで全機能が利用不可

現在、LINEログイン後のユーザーは `phone_verified=false` の状態で作成され、
ミドルウェアにより保護ルートへのアクセスがブロックされている。
本タスクでSMS送信・検証のバックエンドAPIとTwilio連携を実装し、
ユーザーが電話番号を認証して `phone_verified=true` に遷移できるようにする。

## 非ゴール（今回やらないこと）

- 電話番号変更・再認証フロー（タスク6）
- 初回登録フロー画面（SMS認証UI、企業選択UI）（タスク7）
- フロントエンドUI（タスク7で実装。本タスクはAPI・ロジックのみ）
- LINE Messaging API連携（タスク23）
- SMS認証コードの電話音声読み上げ（Twilio Voice）

## 関連する過去plan

- [2026-03-12_phase1-foundation.md](./2026-03-12_phase1-foundation.md)
  - DBスキーマ・RLSポリシー設定済み
  - `sms_verification_codes` テーブル作成済み（Migration 13）
  - Supabase admin client（service_role）設定済み
- [2026-03-12_line-login.md](./2026-03-12_line-login.md)
  - JWT認証基盤（`jose`）実装済み
  - ミドルウェアで `phone_verified=false` を `/auth/register` にリダイレクト済み
  - `phone_number` nullable化済み（Migration 20260312100000、Naoki承認済み）
  - レート制限ユーティリティ（`src/lib/auth/rate-limit.ts`）実装済み
  - セッションヘルパー（`getCurrentUser`, `requireAuth`）実装済み

## 前提条件・制約

- requirements.md / design.md からの逸脱禁止
- design.md の AuthService 仕様:
  - `sendSmsVerification(phoneNumber: string)` — SMS認証コード送信
  - `verifySmsCode(userId: string, code: string)` — 認証コード検証
- design.md 外部API: Twilio — `twilio` ライブラリ、Account SID + Auth Token 認証
- design.md エラーハンドリング:
  - SMS送信失敗時はユーザーに再送ボタンを提示
  - 外部API障害（5xx）は最大3回リトライ（エクスポネンシャルバックオフ）
- `sms_verification_codes` テーブルは RLS で全ブロック → service_role（admin client）経由でのみアクセス
- SMS認証コードの有効期限は5分間（requirements.md AC 1.3）
- 同一電話番号での重複登録不可（requirements.md AC 1.12）— `users.phone_number` の UNIQUE 制約で担保
- Twilioアカウントはユーザーが手動で作成（テストはモックで実行）

---

## 設計方針

### 採用案: Twilio SMS API + DB管理のワンタイムコード

認証コードをサーバー側で生成し、`sms_verification_codes` テーブルに保存、
Twilio SMS API で送信する。検証はDBの保存値と照合する。

**理由:**
- design.md が `sms_verification_codes` テーブルとTwilioを明示的に指定
- コードのライフサイクル（生成・有効期限・検証済みフラグ）を完全にサーバー側で管理できる
- Twilio Verify Service を使うと `sms_verification_codes` テーブルが不要になり design.md から逸脱する

### 見送った案

#### 案A: Twilio Verify Service を使用
Twilioの Verify API（`/v2/Services/{sid}/Verifications`）を使い、
コードの生成・送信・検証をすべてTwilio側に委譲する。

**見送り理由:** design.md が `sms_verification_codes` テーブルを定義しており、
コード管理をアプリケーション側で行う設計。Verify Service を使うとこのテーブルが不要になり
design.md からの逸脱となる。

#### 案B: コードをJWTに埋め込んで検証（DB不使用）
認証コードをハッシュ化してJWTクレームに含め、検証時にJWTから取り出して照合する。

**見送り理由:** `sms_verification_codes` テーブルの存在意義がなくなる。
また、同一電話番号への複数コード送信の管理が困難。

### DBアクセス方針

**全てのDB操作は `createAdminClient()`（service_role）を使用する。**

理由:
- `sms_verification_codes` テーブルは RLS で全ブロック（ポリシーなし）
- `users` テーブルの UPDATE も service_role 経由（SMS認証フローは特権操作）
- LINE ログイン実装（タスク4）と同じパターン（`src/lib/supabase/admin.ts`）

### SMS認証フロー詳細

```
[ユーザー] → POST /api/auth/sms/send { phoneNumber }
              ↓
         レート制限チェック（IP + 電話番号）
              ↓
         JWT からユーザーID取得（認証済みであること確認）
              ↓
         phone_verified=true なら → 400（既に認証済み。再認証はタスク6）
              ↓
         電話番号バリデーション（日本の携帯番号形式）
              ↓
         同一電話番号の重複チェック（users テーブル、phone_verified=true のみ）
              ↓
         phone_verified=false の他ユーザーが同番号を保持 → その仮保存を NULL クリア
              ↓
         users テーブルに phone_number を仮保存（admin client で UPDATE）
              ↓
         6桁ランダムコード生成（crypto.randomInt）
              ↓
         既存の未検証コードを無効化（DELETE、同一phone_number）
              ↓
         コードをSHA-256ハッシュ化
              ↓
         sms_verification_codes に INSERT（ハッシュ値、有効期限: NOW() + 5分）
              ↓
         Twilio SMS API で送信（リトライ付き、平文コードを送信）
              ↓ 送信失敗時
         sms_verification_codes の当該レコードを DELETE（補償処理）
              ↓ 送信成功
         200 OK { message: "SMS sent" }

[ユーザー] → POST /api/auth/sms/verify { code }
              ↓
         レート制限チェック（IP + 電話番号/ユーザーID）
              ↓
         JWT からユーザーID取得（認証済みであること確認）
              ↓
         入力コードが6桁数字か早期検証（正規表現 /^\d{6}$/）
              ↓
         DB からユーザーの phone_number を取得（admin client で SELECT）
              ↓
         sms_verification_codes から該当レコード検索
           （phone_number一致 + verified=false + expires_at > NOW()）
              ↓
         入力コードをSHA-256ハッシュ化し、保存値と照合（タイミング安全な比較）
              ↓ 一致
         sms_verification_codes.verified = true に更新（admin client）
              ↓
         users.phone_verified = true に更新（admin client）
              ↓
         JWT 再発行（signJWT + cookieOptions で httpOnly/Secure/SameSite=Lax cookie 設定）
              ↓
         200 OK { success: true }
         （company_id がまだ NULL なので企業登録へ進む）
```

### 電話番号バリデーション

日本の携帯電話番号のみ許可:
- E.164形式: `+8190XXXXXXXX`, `+8180XXXXXXXX`, `+8170XXXXXXXX`
- 国内形式入力: `090-XXXX-XXXX`, `09012345678` → E.164に正規化して保存
- 正規表現: `/^0[789]0[-\s]?\d{4}[-\s]?\d{4}$/`（国内形式）
- 保存形式: E.164（`+81` プレフィックス、先頭の `0` を除去）

```typescript
function normalizePhoneNumber(input: string): string {
  const cleaned = input.replace(/[-\s]/g, '')
  // 国内形式 → E.164
  if (cleaned.startsWith('0')) {
    return '+81' + cleaned.slice(1)
  }
  // 既に E.164
  if (cleaned.startsWith('+81')) {
    return cleaned
  }
  throw new Error('Invalid phone number format')
}

function isValidJapanesePhoneNumber(e164: string): boolean {
  return /^\+81[789]0\d{8}$/.test(e164)
}
```

### 認証コード生成

```typescript
import { randomInt } from 'crypto'

function generateVerificationCode(): string {
  // 6桁の数字コード（000000〜999999）
  return randomInt(0, 1000000).toString().padStart(6, '0')
}
```

- `crypto.randomInt` は暗号学的に安全な乱数生成
- 6桁（100万通り）はSMS認証の業界標準
- `padStart` で先頭の0を保持

### コードのハッシュ保存（DB漏洩対策）

`sms_verification_codes.code` にはSHA-256ハッシュ値を保存する。
平文コードはTwilio送信時のみ使用し、DBには保存しない。

```typescript
import { createHash, timingSafeEqual } from 'crypto'

function hashCode(code: string): string {
  return createHash('sha256').update(code).digest('hex')
}

function safeCompareHash(inputCode: string, storedHash: string): boolean {
  const inputHash = hashCode(inputCode)
  const a = Buffer.from(inputHash)
  const b = Buffer.from(storedHash)
  return a.length === b.length && timingSafeEqual(a, b)
}
```

**理由:**
- DB侵害時に未使用コードが即座に悪用されるリスクを排除
- 6桁コードは短いためレインボーテーブル攻撃の理論的リスクがあるが、
  5分間の有効期限 + レート制限で実用上の脅威は極めて低い
- salt なしの SHA-256 で十分（コードの有効期限が5分と短いため）

### コード照合（タイミング攻撃対策）

上記の `safeCompareHash` を使用。入力コードをハッシュ化してから
保存済みハッシュと `timingSafeEqual` で比較する。

入力値は verify API のエントリポイントで `/^\d{6}$/` による早期検証を行い、
不正な長さ・形式の入力がハッシュ比較に到達しないようにする。
```

### Twilio SMS送信

```typescript
// src/lib/auth/twilio.ts
import twilio from 'twilio'

function getTwilioClient() {
  const accountSid = process.env.TWILIO_ACCOUNT_SID
  const authToken = process.env.TWILIO_AUTH_TOKEN
  if (!accountSid || !authToken) {
    throw new Error('Twilio credentials not configured')
  }
  return twilio(accountSid, authToken)
}

async function sendSmsWithRetry(
  to: string,
  code: string,
  maxRetries: number = 3
): Promise<void> {
  const client = getTwilioClient()
  const from = process.env.TWILIO_PHONE_NUMBER
  if (!from) {
    throw new Error('TWILIO_PHONE_NUMBER not configured')
  }

  const body = `【建設円陣】認証コード: ${code}\nこのコードは5分間有効です。`

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      await client.messages.create({ body, from, to })
      return
    } catch (error: unknown) {
      const statusCode = (error as { status?: number })?.status
      // 4xx: リトライしない（番号不正等）
      if (statusCode && statusCode >= 400 && statusCode < 500) {
        throw error
      }
      // 最終リトライも失敗
      if (attempt === maxRetries) {
        throw error
      }
      // エクスポネンシャルバックオフ（1s, 2s, 4s）
      await new Promise(r => setTimeout(r, 1000 * Math.pow(2, attempt)))
    }
  }
}
```

### レート制限戦略

既存の `checkRateLimit` を再利用し、SMS固有の制限を追加:

| エンドポイント | 制限 | キー | 目的 |
|---------------|------|------|------|
| `/api/auth/sms/send` | 3回/10分 | `sms:phone:{e164}` | SMS爆撃防止 |
| `/api/auth/sms/send` | 5回/10分 | `sms:ip:{ip}` | IP単位の乱用防止 |
| `/api/auth/sms/verify` | 5回/10分 | `sms-verify:ip:{ip}` | ブルートフォース防止（IP） |
| `/api/auth/sms/verify` | 5回/10分 | `sms-verify:phone:{e164}` | ブルートフォース防止（電話番号単位、分散攻撃対策） |

SMS送信は高コスト（Twilio課金）かつ悪用リスクが高いため、
LINE認証エンドポイント（10回/分/IP）より厳しい制限を設ける。

verify のレート制限は IP だけでなく電話番号単位でも実施する。
これにより、異なるIPから同一番号への分散ブルートフォース攻撃を防止する。

### JWT再発行

SMS認証成功後、`phone_verified=true` を反映した新しいJWTを発行する。

**具体的な実装:**
- `signJWT()` （`src/lib/auth/jwt.ts`）で新しいJWTを生成
- `cookieOptions` （同ファイル）の属性でcookieを設定:
  - `httpOnly: true`
  - `secure: process.env.NODE_ENV === 'production'`
  - `sameSite: 'lax'`
  - `path: '/'`
  - `maxAge: 60 * 60 * 24 * 7` (7日)
- `NextResponse` に `response.cookies.set(JWT_COOKIE_NAME, token, cookieOptions)` で設定

これにより、ミドルウェアが次のリクエストから保護ルートへのアクセスを許可する。

ただし、この時点ではまだ `company_id=NULL` の可能性が高いため、
ミドルウェアは引き続き `/auth/register` へリダイレクトする（企業登録/参加フローへ）。

### 2段階フロー: 電話番号入力 → コード検証

APIは2段階に分かれる:

1. **`/api/auth/sms/send`**: 電話番号を受け取り、コードを送信
   - リクエスト時にユーザーの `phone_number` を仮保存（`users` テーブルに UPDATE）
   - ただし `phone_verified` は `false` のまま
2. **`/api/auth/sms/verify`**: コードを受け取り、検証
   - 成功時に `phone_verified=true` に更新

**電話番号の仮保存の理由:**
- `/api/auth/sms/send` で電話番号を受け取った時点で `users.phone_number` に保存する
- これにより verify 時に電話番号を再送する必要がない（JWTから取得不可のため、DBから取得）
- 仮保存後に認証を放棄した場合、`phone_verified=false` のまま残る（問題なし）

**UNIQUE制約と電話番号の重複に関するルール:**
- `users.phone_number` は UNIQUE 制約あり（PostgreSQL は NULL を複数許容するため NULL 重複は問題なし）
- `phone_verified=true` の他ユーザーが同番号を保持 → 409 拒否（本物の重複登録）
- `phone_verified=false` の他ユーザーが同番号を保持（仮保存を放棄したケース）→ その仮保存を NULL クリアしてから自分の番号を保存
  - これにより UNIQUE 制約違反を回避し、放棄された仮保存が後続ユーザーをブロックしない
- 同一ユーザーが同じ番号で再送信 → phone_number は同じなので UPDATE は no-op、コードだけ再生成

---

## 影響範囲

### 新規作成ファイル

| ファイル | 目的 |
|---------|------|
| `src/lib/auth/twilio.ts` | Twilio SMS送信ユーティリティ（クライアント生成、リトライ付き送信） |
| `src/lib/auth/phone.ts` | 電話番号バリデーション・正規化、コード生成、安全な比較 |
| `src/app/api/auth/sms/send/route.ts` | SMS認証コード送信API |
| `src/app/api/auth/sms/verify/route.ts` | SMS認証コード検証API |
| `src/__tests__/unit/auth/phone.test.ts` | 電話番号バリデーション・コード生成の単体テスト |
| `src/__tests__/unit/auth/twilio.test.ts` | Twilio SMS送信の単体テスト（モック） |
| `src/__tests__/integration/auth/sms-send.test.ts` | SMS送信APIの統合テスト |
| `src/__tests__/integration/auth/sms-verify.test.ts` | SMS検証APIの統合テスト |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `package.json` | `twilio` パッケージ追加 |

### 変更なし（確認のみ）

| ファイル | 理由 |
|---------|------|
| `src/middleware.ts` | `phone_verified` チェックは既に実装済み。変更不要 |
| `src/lib/auth/jwt.ts` | JWT構造に変更なし。`phone_verified` は既にペイロードに含まれている |
| `src/lib/auth/session.ts` | セッションヘルパーに変更なし |
| `src/lib/auth/rate-limit.ts` | 既存のレート制限を再利用。プレフィックスで区別 |
| `src/types/domain.ts` | `SmsVerificationCode` 型は既に定義済み |
| `supabase/migrations/*` | `sms_verification_codes` テーブルは既に作成済み。新規マイグレーション不要 |

---

## 実装ステップ

### Step 1: 依存パッケージ追加

```bash
npm install twilio
```

**検証**: `package.json` に `twilio` が追加されていること。`npm run type-check` が通ること。

**コミット可能ポイント**: `chore: add twilio package for SMS authentication`

### Step 2: 電話番号ユーティリティ実装

`src/lib/auth/phone.ts`:
- `normalizePhoneNumber(input: string): string` — 国内形式 → E.164変換
- `isValidJapanesePhoneNumber(e164: string): boolean` — 日本携帯番号検証
- `generateVerificationCode(): string` — 6桁コード生成（crypto.randomInt）
- `hashVerificationCode(code: string): string` — SHA-256ハッシュ化
- `safeCompareCodeHash(inputCode: string, storedHash: string): boolean` — 入力をハッシュ化してからタイミング安全な比較

テスト: `src/__tests__/unit/auth/phone.test.ts`
- 正規化: `090-1234-5678` → `+819012345678`
- 正規化: `09012345678` → `+819012345678`
- 正規化: `+819012345678` → `+819012345678`（変換不要）
- 不正形式: `03-1234-5678`（固定電話）→ エラー
- 不正形式: `+1234567890`（非日本番号）→ false
- コード生成: 6桁、数字のみ、先頭0あり
- 安全比較: 一致/不一致の正確な判定

**検証**: テスト全通過。

### Step 3: Twilio SMS送信ユーティリティ実装

`src/lib/auth/twilio.ts`:
- `sendSmsWithRetry(to: string, code: string, maxRetries?: number): Promise<void>`
- Twilioクライアント生成（環境変数から）
- メッセージ本文: `【建設円陣】認証コード: ${code}\nこのコードは5分間有効です。`
- リトライ: 5xx → 最大3回（エクスポネンシャルバックオフ 1s/2s/4s）
- 4xx → リトライなし（番号不正等のクライアントエラー）

テスト: `src/__tests__/unit/auth/twilio.test.ts`（Twilioクライアントをモック）
- 正常送信
- 5xxエラーで3回リトライ後に成功
- 5xxエラーで3回リトライ後に失敗 → throw
- 4xxエラーでリトライせず即座にthrow
- 環境変数未設定でエラー

**検証**: テスト全通過。

**コミット可能ポイント**: `feat: add phone validation and Twilio SMS utilities`

### Step 4: SMS送信API実装

`src/app/api/auth/sms/send/route.ts` (POST):

**全てのDB操作は `createAdminClient()`（service_role）を使用する。**

```
1. レート制限チェック（IP: 5回/10分 + 電話番号: 3回/10分）
2. JWT cookie からユーザー認証（getCurrentUser）
   - 未認証 → 401
3. 既に phone_verified=true → 400 { error: "Phone already verified" }
   （再認証はタスク6のスコープ）
4. リクエストボディから phoneNumber を取得
5. 電話番号の正規化（normalizePhoneNumber）
6. 日本携帯番号バリデーション（isValidJapanesePhoneNumber）
   - 不正 → 400 { error: "Invalid phone number" }
7. 同一電話番号の重複チェック（admin client で users テーブル）:
   - phone_number = e164 AND id != user.user_id AND phone_verified = true
     → 409 { error: "Phone number already registered" }
   - phone_number = e164 AND id != user.user_id AND phone_verified = false
     → その仮保存を NULL クリア（放棄された仮保存の回収）
8. users テーブルに phone_number を仮保存（admin client で UPDATE）
   - UNIQUE 制約違反（競合） → 409
9. 6桁コード生成（generateVerificationCode）
10. コードをSHA-256ハッシュ化（hashVerificationCode）
11. 既存の未検証コードを無効化（admin client で DELETE FROM sms_verification_codes WHERE phone_number = e164 AND verified = false）
12. sms_verification_codes に INSERT（phone_number, code=ハッシュ値, expires_at = NOW() + 5min）
    - INSERT した record_id を保持
13. Twilio SMS送信（sendSmsWithRetry、平文コードを送信）
    - 送信失敗時:
      a. sms_verification_codes の当該レコードを DELETE（record_id で特定）
      b. 500 { error: "Failed to send SMS" }
14. 200 OK { message: "Verification code sent" }
```

### Step 5: SMS検証API実装

`src/app/api/auth/sms/verify/route.ts` (POST):

**全てのDB操作は `createAdminClient()`（service_role）を使用する。**

```
1. レート制限チェック（IP: 5回/10分 + 電話番号: 5回/10分）
2. JWT cookie からユーザー認証（getCurrentUser）
   - 未認証 → 401
3. リクエストボディから code を取得
   - 早期検証: /^\d{6}$/ に一致しない → 400 { error: "Invalid code format" }
   （不正な長さ・形式の入力がハッシュ比較に到達しないようにする）
4. admin client で users テーブルからユーザーの phone_number を取得
   - phone_number が NULL → 400 { error: "Phone number not set. Send verification code first." }
5. 電話番号でレート制限チェック（sms-verify:phone:{e164}: 5回/10分）
6. admin client で sms_verification_codes から該当レコード検索
   SELECT * FROM sms_verification_codes
   WHERE phone_number = user.phone_number
     AND verified = false
     AND expires_at > NOW()
   ORDER BY created_at DESC
   LIMIT 1
7. レコードなし → 400 { error: "No valid verification code found. Please request a new one." }
8. 入力コードをSHA-256ハッシュ化し、保存済みハッシュと照合（safeCompareCodeHash）
   - 不一致 → 400 { error: "Invalid verification code" }
9. admin client で sms_verification_codes.verified = true に UPDATE
10. admin client で users テーブル更新:
    UPDATE users SET phone_verified = true, updated_at = NOW()
    WHERE id = user.user_id
11. JWT 再発行:
    - signJWT({ user_id, company_id, line_user_id, role, phone_verified: true })
    - NextResponse に cookies.set(JWT_COOKIE_NAME, token, cookieOptions) で設定
    - cookieOptions: httpOnly=true, secure=production, sameSite=lax, path=/, maxAge=7days
12. 200 OK { success: true }
```

### Step 6: 統合テスト実装

`src/__tests__/integration/auth/sms-send.test.ts`:
- 正常: コード送信成功、DB にハッシュ化レコード作成、users.phone_number 更新
- 未認証: 401
- 不正番号形式: 400
- 重複番号（phone_verified=true の他ユーザー）: 409
- 仮保存放棄された番号の回収: 他ユーザーの phone_verified=false 番号を NULL クリアして自分が保存
- 同一ユーザー・同一番号で再送信: コードだけ再生成、phone_number は変わらず
- phone_verified=true のユーザーが send: 400
- レート制限超過（IP）: 429
- レート制限超過（電話番号）: 429
- 既存未検証コードの無効化（DELETE → INSERT）
- Twilio送信失敗時の補償: DB のコードレコードが DELETE されること

`src/__tests__/integration/auth/sms-verify.test.ts`:
- 正常: ハッシュ一致、phone_verified=true、JWT再発行（cookie更新、httpOnly/Secure/SameSite確認）
- 未認証: 401
- 不正コード形式（6桁数字以外）: 400（早期拒否、DB アクセスなし）
- 不正コード（形式OK、値不一致）: 400
- 期限切れコード: 400
- phone_number未設定: 400
- レート制限超過（IP）: 429
- レート制限超過（電話番号）: 429

**検証**: テスト全通過。

**コミット可能ポイント**: `feat: implement SMS verification send and verify APIs`

### Step 7: 最終検証

```bash
npm run verify   # lint + type-check + test
npm run build    # ビルド成功確認
```

**コミット**: `feat: implement Twilio SMS authentication (Task 5)`

---

## エラーハンドリング

| エラーケース | HTTPステータス | レスポンス | 対応 |
|-------------|---------------|-----------|------|
| レート制限超過（SMS送信） | 429 | `{ error: "Too many requests. Please wait before requesting another code." }` | IP + 電話番号ベースの制限 |
| レート制限超過（SMS検証） | 429 | `{ error: "Too many verification attempts. Please wait." }` | IPベースの制限 |
| 未認証（JWT なし/無効） | 401 | `{ error: "Unauthorized" }` | ログインページへ誘導 |
| 不正な電話番号形式 | 400 | `{ error: "Invalid phone number format. Please enter a valid Japanese mobile number." }` | クライアントバリデーションも併用 |
| 電話番号重複 | 409 | `{ error: "This phone number is already registered to another account." }` | UNIQUE制約 + アプリレベルチェック |
| 不正な認証コード | 400 | `{ error: "Invalid verification code." }` | タイミング安全な比較 |
| 認証コード期限切れ | 400 | `{ error: "Verification code has expired. Please request a new one." }` | expires_at チェック |
| phone_number 未設定で verify | 400 | `{ error: "Phone number not set. Please request a verification code first." }` | send → verify の順序強制 |
| Twilio 4xx（番号不正等） | 400 | `{ error: "Unable to send SMS to this number. Please check and try again." }` | リトライなし |
| Twilio 5xx（サーバー障害） | 500 | `{ error: "SMS service temporarily unavailable. Please try again later." }` | 3回リトライ後に失敗 |
| Twilio 未設定 | 500 | `{ error: "SMS service not configured." }` | 環境変数チェック |
| DB エラー | 500 | `{ error: "Internal server error" }` | ログ出力 |

**ログ方針**: エラーログには原因詳細（エラーメッセージ、HTTPステータス、電話番号の下4桁のみ）を含める。
電話番号全体、認証コード、Twilio認証情報はログに含めない。

---

## セキュリティ考慮事項

1. **認証コードのブルートフォース防止**: 6桁コード（100万通り）+ レート制限（5回/10分/IP + 5回/10分/電話番号）で実質突破不可
2. **分散ブルートフォース対策**: verify のレート制限を IP だけでなく電話番号単位でも実施。異なるIPからの同一番号攻撃を防止
3. **コードのハッシュ保存**: DB にはSHA-256ハッシュ値のみ保存。DB漏洩時に未使用コードが即座に悪用されるリスクを排除
4. **タイミング攻撃防止**: `crypto.timingSafeEqual` でハッシュ比較（文字列一致の早期リターンを防止）
5. **入力の早期検証**: verify API エントリポイントで `/^\d{6}$/` チェック。不正な長さ・形式の入力がハッシュ比較に到達しない
6. **暗号学的乱数**: `crypto.randomInt` でコード生成（Math.random は不可）
7. **コード有効期限**: 5分間（requirements.md AC 1.3 準拠）
8. **既存コード無効化**: 新コード送信時に未検証の古いコードを DELETE
9. **電話番号重複防止**: DB の UNIQUE 制約 + アプリレベルの事前チェック
10. **電話番号のログマスク**: ログには下4桁のみ出力（例: `****5678`）
11. **SMS爆撃防止**: 電話番号単位のレート制限（3回/10分）で特定番号への大量送信を防止
12. **JWT再発行**: 認証成功後に `phone_verified=true` を含む新JWTを即座に発行
13. **service_role アクセス**: `sms_verification_codes` および `users` 更新はすべて admin client（service_role）経由。RLS をバイパス
14. **Twilio送信失敗時の補償**: 送信失敗した場合、DBに挿入済みのコードレコードを DELETE（使えないコードがDBに残らない）

---

## テスト計画

### 単体テスト（Vitest）

| テスト | 検証内容 |
|--------|---------|
| 電話番号正規化 | 各形式（ハイフン付き/なし/E.164/固定電話/海外番号）の変換・拒否 |
| 電話番号バリデーション | 090/080/070 の許可、固定電話・海外番号の拒否 |
| コード生成 | 6桁数字、先頭0保持、暗号学的乱数（分布テスト不要） |
| コードハッシュ化 | SHA-256ハッシュが決定的であること、同一入力→同一出力 |
| ハッシュ安全比較 | 入力ハッシュ→保存ハッシュ一致→true、不一致→false |
| Twilio送信 | 正常送信、5xxリトライ成功、5xxリトライ全失敗、4xx即失敗 |
| Twilio環境変数 | 未設定時のエラー |

### 統合テスト（Vitest + Supabase ローカル）

| テスト | 検証内容 |
|--------|---------|
| SMS送信（正常） | DB にコード保存、users.phone_number 更新 |
| SMS送信（重複番号） | 409 エラー |
| SMS送信（既存コード上書き） | 古いコードが DELETE されること |
| SMS検証（正常） | phone_verified=true、JWT再発行 |
| SMS検証（不正コード） | 400、phone_verified 変わらず |
| SMS検証（期限切れ） | 400 |
| SMS検証（phone_number未設定） | 400 |
| レート制限 | 制限超過で 429 |

### 手動検証（Twilioアカウント設定後）

1. LINEログイン → `/auth/register` にリダイレクト確認
2. `/api/auth/sms/send` に有効な電話番号を POST → SMS受信確認
3. 受信したコードで `/api/auth/sms/verify` → 200 OK
4. DB で `phone_verified=true` 確認
5. 保護ルートにアクセス可能になること確認（company_id=NULL なら引き続き `/auth/register`）
6. 同一番号で別ユーザーが send → 409 確認
7. 期限切れコードで verify → 400 確認

---

## リスクとロールバック

| リスク | 軽減策 |
|--------|--------|
| Twilioアカウント未作成でテスト不可 | Twilioクライアントをモックしてテスト。手動検証はアカウント作成後 |
| Twilio SMS送信の課金 | テスト環境では Twilio Test Credentials を使用（実際のSMS送信なし） |
| 電話番号仮保存後に認証放棄 | phone_verified=false のまま残る。次回ログイン時に再度 send→verify 可能。問題なし |
| SMS爆撃（悪意ある大量送信） | IP + 電話番号のダブルレート制限で緩和 |
| 認証コードの推測攻撃 | 6桁 + レート制限 + 5分有効期限で実質不可能 |
| sms_verification_codes テーブルの肥大化 | 将来的にcronで古いレコードを削除するジョブを追加（本タスクスコープ外） |
| Twilio の日本向けSMS送信制限 | Twilio の日本番号 or Alphanumeric Sender ID の設定が必要。セットアップ手順を文書化 |

**ロールバック**: 個別コミットのため `git revert` で戻せる。
DBスキーマの変更はなし（既存テーブルのみ使用）。

---

## Twilio セットアップ手順（実際のSMS送信テスト用）

1. [Twilio Console](https://www.twilio.com/console) でアカウント作成
2. Account SID と Auth Token を取得
3. 電話番号を購入（日本の番号、または US 番号 + 国際SMS有効化）
4. `.env.local` に設定:
   ```
   TWILIO_ACCOUNT_SID=AC...
   TWILIO_AUTH_TOKEN=...
   TWILIO_PHONE_NUMBER=+1234567890
   ```
5. テスト送信: `curl -X POST http://localhost:3000/api/auth/sms/send -H 'Content-Type: application/json' -d '{"phoneNumber":"090-1234-5678"}'`
   （JWT cookie が必要なため、実際にはブラウザ or httpie で）

**テスト用クレデンシャル（課金なし）:**
Twilio のテスト用 SID/Token を使用すると、実際のSMS送信なしでAPI呼び出しが検証可能。
テスト用の `from` 番号: `+15005550006`、テスト用の `to` 番号: `+14108675310`

---

## 未決事項

1. **Twilioアカウント作成**: ユーザーが Twilio Console で手動作成する必要がある
2. **日本向けSMS Sender ID**: 日本のキャリア向けSMS送信には、Twilio の日本番号購入または Alphanumeric Sender ID の登録が必要な場合がある。実運用前に確認が必要
3. **sms_verification_codes の定期クリーンアップ**: 古いレコードの削除ジョブは本タスクスコープ外。将来タスクとして起票推奨
4. **SMSメッセージ本文の最終文言**: 現在「【建設円陣】認証コード: XXXXXX」。サービス名やフォーマットはユーザー確認が望ましい

---

## Codex レビュー結果（2026-03-13）

### 初回レビュー: NEEDS WORK

**指摘事項と対応:**

| # | 指摘 | 対応 |
|---|------|------|
| 1 | API ルートで admin client（service_role）を使うことが明記されていない | 「DBアクセス方針」セクションを追加。Step 4/5 に admin client 使用を明記 |
| 2 | verify のレート制限が IP のみ。分散攻撃に弱い | 電話番号単位のレート制限（`sms-verify:phone:{e164}`: 5回/10分）を追加 |
| 3 | Twilio 送信失敗時に DB の未使用コードが残る | 送信失敗時の補償処理（当該レコード DELETE）を Step 4 に追加 |
| 4 | JWT 再発行の cookie 属性が曖昧 | `signJWT` + `cookieOptions`（httpOnly/Secure/SameSite=Lax）を明記 |
| 5 | phone_verified=false の別ユーザーが同番号を保持するケースの扱い | 仮保存の NULL クリアルールを「UNIQUE制約と電話番号の重複」セクションに追加 |
| 6 | phone_verified=true のユーザーが send を叩いた場合の扱い | 400 で拒否（再認証はタスク6）。Step 4 に追加 |
| 7 | sms_verification_codes のコードが平文保存 | SHA-256ハッシュ保存に変更。「コードのハッシュ保存」セクションを追加 |
| 8 | verify の入力長さ検証が不明確 | `/^\d{6}$/` による早期検証を Step 5 に明記 |

---

## 実装 PR

_（実装後に記載）_
