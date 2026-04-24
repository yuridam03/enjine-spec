# Task 7: 初回登録フロー画面 Plan

**日付:** 2026-03-13
**タグ:** auth, registration, sms, company, ui, onboarding
**ステータス:** Draft（codex レビュー指摘反映済み）

---

## 背景 / 目的

LINE認証後の初回登録フロー画面を実装する。ユーザーがLINEログイン後、SMS認証→企業選択（既存参加/新規登録）を完了してアプリを利用開始するまでの一連のUI画面を提供する。

LINE コールバック（Task 4 実装済み）は、`phone_verified=false` または `company_id=NULL` のユーザーを `/auth/register` にリダイレクトする。本タスクはそのリダイレクト先の画面群を実装する。

## 非ゴール（今回やらないこと）

- SMS認証バックエンドAPI実装（Task 5 スコープ — `/api/auth/sms/send`, `/api/auth/sms/verify`）
- Twilio連携の設定・設定手順（Task 5）
- 電話番号変更・再認証フロー（Task 6）
- 企業管理画面の完全CRUD（Task 9 — ロゴ・写真アップロード、強み・こだわり編集等）
- ユーザープロフィール詳細編集（Task 12 — 資格・施工実績・スケジュール管理）
- ユーザー招待・権限管理（Task 11）
- 運営による企業承認フロー（Task 25）

## 関連する過去 plan

- [2026-03-12_line-login.md](./2026-03-12_line-login.md)
  - LINE OAuth/OIDC + JWT セッション管理が実装済み
  - ミドルウェアで `phone_verified=false` / `company_id=NULL` → `/auth/register` リダイレクト設定済み
  - JWT ペイロードに `user_id`, `company_id`, `phone_verified`, `role` を含む
  - `/auth/register` は REGISTRATION_ROUTES として定義済み（認証済み＋未登録完了のユーザーのみアクセス可）
- [2026-03-12_phase1-foundation.md](./2026-03-12_phase1-foundation.md)
  - DB スキーマ設定済み（`sms_verification_codes` テーブル含む）
  - Supabase admin client 設定済み
  - ドメイン型定義済み（`SmsVerificationCode`, `Company`, `User`）

## 前提条件・制約

- requirements.md / design.md からの逸脱禁止
- モバイルファーストのレスポンシブデザイン（Requirement 11 AC 1, 2）
- 追加UIライブラリ不使用（Tailwind CSS のみ）
- 既存のミドルウェアルーティングロジックを活用
- TDD 原則: 各コンポーネントのテストを先に書き、実装で通す（phase1-foundation plan 準拠）
- **依存API**: 本タスクはUI画面のみ。以下のAPIが実装済みである前提で設計する。未実装の場合、画面はビルド可能だがE2E動作不可：
  - `POST /api/auth/sms/send` — SMS認証コード送信（Task 5）
  - `POST /api/auth/sms/verify` — 認証コード検証 + JWT更新（Task 5）
  - `POST /api/companies` — 企業作成（Task 8）
  - `POST /api/companies/join` — 招待コードによる企業参加（Task 11）
- **task.md の `[x]` マークについて**: task.md のチェックマークは計画テンプレートの形式であり、実装完了を意味しない（line-login plan と同様）。本 Plan 作成時点で Task 5/6/8/11 は未実装。

---

## 設計方針

### 全体フロー

```
LINE認証 → /api/auth/line/callback → /auth/register
  │
  ├─ [phone_verified=false]
  │   Step 1: SMS認証
  │   ├── 電話番号入力
  │   └── 認証コード入力（6桁、5分有効）
  │   → JWT更新（phone_verified=true）→ router.refresh()
  │
  ├─ [phone_verified=true, company_id=null]
  │   Step 2: 企業選択
  │   ├── 「既存企業に参加」→ Step 3A
  │   └── 「新規企業登録」→ Step 3B
  │
  ├─ Step 3A: 招待コード入力
  │   └── 送信 → 企業参加 → JWT更新（company_id設定）→ /dashboard
  │
  └─ Step 3B: 企業情報入力（最小限）
      └── 企業名・所在地・連絡先・建設業許可番号
          → 企業作成（仮登録）→ JWT更新（company_id設定, role=admin）→ /dashboard
```

### 採用案: Server Component + Client Component ハイブリッド

`/auth/register` を Server Component ページとし、JWT 状態（`phone_verified`, `company_id`）に応じて表示ステップを判定。各ステップはインタラクティブな Client Component として実装する。

```typescript
// src/app/auth/register/page.tsx (Server Component)
const user = await getCurrentUser()
if (!user) redirect('/auth/login')
if (user.phone_verified && user.company_id) redirect('/dashboard')

if (!user.phone_verified) {
  return <SmsVerificationForm user={user} />
}
// phone_verified=true, company_id=null
return <CompanySetupFlow user={user} />
```

**選定理由:**
- ステップ判定をサーバーサイドで行うことで、JWT の直接検証が可能
- Client Component でフォーム操作（入力・送信・エラー表示）を処理
- 既存ミドルウェアのルーティングと自然に統合（/auth/register 1ページで完結）
- ステップ間遷移は JWT 更新 + `router.refresh()` で Server Component 再レンダリング

### 見送った案

#### 案 A: 別ルートによるステップ分割（/auth/register/sms, /auth/register/company）
URL ベースでステップを管理し、各ステップを独立したページにする。

**見送り理由:**
- ミドルウェアの isRegistrationRoute が `/auth/register` 配下を一括で扱っており、ステップ別の認可制御が必要になる
- JWT 状態に基づくリダイレクトロジックが複雑化する
- ユーザーが URL を直接叩いてステップをスキップする可能性への対処が必要
- Server Component でのステップ判定の方がシンプルかつ安全

#### 案 B: クライアントサイド完結（全ステップを useState で管理）
全ステップを 1 つの Client Component 内で状態管理する。

**見送り理由:**
- JWT 検証がクライアントサイドでできない（httpOnly cookie）
- ページリロード時にステップ状態が失われる
- SSR の恩恵を受けられない

### JWT 更新戦略

SMS認証完了・企業参加/登録完了時に JWT を更新する必要がある。

1. API が DB 更新後、最新のユーザー情報で新しい JWT を生成
2. レスポンスの `Set-Cookie` ヘッダーで新 JWT を設定
3. クライアントは `router.refresh()` を呼び出し
4. Server Component が新 JWT で再レンダリング → 次のステップ表示

**fetch での Set-Cookie 動作:**
同一オリジンの fetch リクエストでは、レスポンスの Set-Cookie がブラウザに自動反映される。
credentials: 'same-origin'（fetch のデフォルト）で動作する。

**フォールバック戦略:**
`router.refresh()` 後も JWT が反映されない場合（Edge ケース）は `window.location.reload()` を適用する。

### LINEプロフィール表示方針

Requirement 1 AC 5 「初回認証後にLINEプロフィール（表示名・アイコン画像）を初期情報として取得・反映する」への対応:

- **表示名**: JWT ペイロードには含まれないが、Server Component で DB から取得可能。`/auth/register` ページで `supabaseAdmin` 経由でユーザーレコードを取得し、`display_name` を Client Component に props で渡す。
- **アイコン画像**: 同様に DB の `avatar_url` を取得して渡す。
- **JWT クレーム拡張は不要**: 登録フローページでのみ必要な情報であり、JWT を肥大化させるべきでない。Server Component での DB 取得で十分。

### セッション期限切れ対応

全 API 呼び出しで 401/403 レスポンスを共通ハンドリングする:
- 401/403 受信時 → `window.location.href = '/auth/login'` でログイン画面に遷移
- ユーザーにエラーメッセージは不要（セッション切れは自然なフロー）

### 電話番号バリデーション

日本の携帯電話番号フォーマット:
- `070`, `080`, `090` で始まる 11 桁（ハイフンなし内部保存）
- 入力時は `090-1234-5678` 形式を表示（自動フォーマット）
- AC 1.12: 同一電話番号での重複登録不可（サーバーサイドで検証）

### 新規企業登録の最小フォーム

Task 7 のスコープでは、フル機能の企業管理画面（Task 9）ではなく、登録フロー完了に必要な最小限のフィールドのみ:

| フィールド | 必須 | 根拠 |
|-----------|------|------|
| 企業名 | ○ | companies.name NOT NULL |
| 所在地 | ○ | companies.address NOT NULL |
| 連絡先 | ○ | companies.contact_info NOT NULL |
| 建設業許可番号 | × | companies.construction_license_number nullable |

残りのフィールド（強み、こだわり、ロゴ、写真等）は企業管理画面（Task 9）で入力。

---

## 影響範囲

### 新規作成ファイル

| ファイル | 目的 |
|---------|------|
| `src/app/auth/login/page.tsx` | ログインページ（LINEログインボタン + エラー表示） |
| `src/app/auth/register/page.tsx` | 登録フローページ（Server Component、ステップ判定） |
| `src/app/auth/register/layout.tsx` | 登録フローレイアウト（ヘッダー、プログレス表示枠） |
| `src/components/auth/SmsVerificationForm.tsx` | SMS認証フォーム（電話番号入力 + コード入力） |
| `src/components/auth/CompanySetupFlow.tsx` | 企業セットアップ親コンポーネント（選択→参加/登録のステップ管理） |
| `src/components/auth/CompanySelectionStep.tsx` | 企業選択カード（既存参加 / 新規登録） |
| `src/components/auth/InviteCodeForm.tsx` | 招待コード入力フォーム |
| `src/components/auth/NewCompanyForm.tsx` | 新規企業登録フォーム（最小フィールド） |
| `src/components/ui/OtpInput.tsx` | 6桁 OTP 入力コンポーネント（汎用） |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/middleware.ts` | 変更不要（既存の REGISTRATION_ROUTES 設定で /auth/register をカバー済み） |

### テストファイル（新規作成）

| ファイル | 内容 |
|---------|------|
| `src/__tests__/unit/components/auth/SmsVerificationForm.test.tsx` | 電話番号バリデーション、送信/検証フロー、エラー表示、タイマー |
| `src/__tests__/unit/components/auth/CompanySetupFlow.test.tsx` | ステップ遷移、選択→招待コード/新規登録の切り替え |
| `src/__tests__/unit/components/auth/InviteCodeForm.test.tsx` | コード入力、送信、エラーハンドリング |
| `src/__tests__/unit/components/auth/NewCompanyForm.test.tsx` | フォームバリデーション、必須フィールド、送信 |
| `src/__tests__/unit/components/ui/OtpInput.test.tsx` | 入力、自動フォーカス移動、ペースト、バックスペース |

---

## 実装ステップ

### Step 1: ログインページ実装

`src/app/auth/login/page.tsx`:
- 「LINEでログイン」ボタン（`/api/auth/line/login` へのリンク）
- LINE 公式カラー（#06C755）のボタンスタイル
- URL パラメータ `error` に応じたエラーメッセージ表示:
  - `line_denied` → 「LINEログインがキャンセルされました」
  - `line_auth_failed` → 「認証に失敗しました。再度お試しください」
  - 他のエラー → 汎用メッセージ
- アプリロゴ/タイトル表示
- モバイルファースト（中央揃え、max-width: 400px）

**検証:** `/auth/login` にアクセスしてボタン表示・リンク先確認。

**コミットポイント:** `feat: add login page with LINE login button`

### Step 2: OTP入力コンポーネント実装（TDD）

**2a. テスト先行:** `src/__tests__/unit/components/ui/OtpInput.test.tsx` を作成
- 数字入力で次フィールドにフォーカス移動
- Backspace で前フィールドにフォーカス移動
- 6桁ペーストで全フィールドに分配
- 6桁完成時に onChange 発火
- 非数字入力の拒否
- disabled 状態でのインタラクション無効化

**2b. 実装:** `src/components/ui/OtpInput.tsx`
- 6つの個別 input フィールド（各1桁）
- 数字のみ入力可（inputMode="numeric", pattern="[0-9]"）
- 自動フォーカス移動（入力時→次のフィールド、Backspace→前のフィールド）
- ペースト対応（6桁をまとめてペーストした場合、各フィールドに分配）
- `onChange(code: string)` コールバック（6桁揃った時点で呼び出し）
- disabled 状態対応（送信中のインタラクション防止）
- エラー状態の視覚フィードバック（border-red）

**2c. 検証:** テスト全通過を確認。

**コミットポイント:** `feat: add OTP input component`

### Step 3: SMS認証フォーム実装（TDD）

**3a. テスト先行:** `src/__tests__/unit/components/auth/SmsVerificationForm.test.tsx` を作成（後述のテスト項目）

**3b. 実装:** `src/components/auth/SmsVerificationForm.tsx`:

**Phase 1 — 電話番号入力:**
- 電話番号入力フィールド（`inputMode="tel"`）
- 自動フォーマット表示（090-1234-5678）
- クライアントサイドバリデーション:
  - 070/080/090 プレフィックス
  - ハイフン除去後 11 桁
  - 数字のみ
- 「認証コードを送信」ボタン → `POST /api/auth/sms/send` { phoneNumber }
- エラーハンドリング:
  - 409: 「この電話番号は既に登録されています」（AC 1.12）
  - 429: 「しばらく待ってから再度お試しください」
  - 500: 「送信に失敗しました。再度お試しください」
- ローディングスピナー（送信中）

**Phase 2 — 認証コード入力:**
- OtpInput コンポーネント表示
- 5分カウントダウンタイマー（Requirement 1 AC 3 準拠）
- 「認証する」ボタン → `POST /api/auth/sms/verify` { phoneNumber, code }
- 「再送する」リンク → 再度 `/api/auth/sms/send`（タイマーリセット）
  - **再送制御**: タイマーが 0 に到達するまで再送ボタンは無効化（disabled）。連続クリック防止のため送信中もボタンを disabled にする
- 「電話番号を変更する」リンク → Phase 1 に戻る
- **多重送信防止**: 全送信ボタンは送信中に disabled + ローディング表示。API 応答前のボタン連打を抑止
- エラーハンドリング:
  - 400: 「認証コードが正しくありません」
  - 401/403: セッション期限切れ → `/auth/login` へ遷移
  - 410: 「認証コードの有効期限が切れました。再送してください」
  - 429: レート制限エラー
- 成功時: `router.refresh()` → Server Component 再レンダリング → 企業選択ステップへ。反映されない場合は `window.location.reload()` にフォールバック

**UI構成:**
```
[LINEプロフィール画像 + 表示名]  ← AC 1.5 の確認表示
[ステップインジケーター: SMS認証 → 企業設定]

Phase 1:
  [電話番号入力フィールド]
  [認証コードを送信ボタン]

Phase 2:
  "080-****-5678 に認証コードを送信しました"  ← AC 1.11 マスク表示
  [OTP入力 (6桁)]
  [残り時間: 4:32]
  [認証するボタン]
  [再送する / 電話番号を変更する]
```

**3c. テスト項目:** `SmsVerificationForm.test.tsx`
- 電話番号バリデーション（正常: 09012345678、異常: 1234, 空文字, 050xxx）
- 送信ボタン押下で API 呼び出し（fetch モック）
- 送信中のボタン disabled 確認（多重送信防止）
- エラーメッセージ表示（409, 429, 500, 401）
- Phase 2 切り替え（送信成功後）
- カウントダウンタイマーの動作
- タイマー 0 到達前は再送ボタン disabled
- 認証成功時の router.refresh() 呼び出し
- 電話番号変更で Phase 1 に戻る
- 401/403 でのログイン画面遷移

**3d. 検証:** テスト全通過を確認。

**コミットポイント:** `feat: add SMS verification form with phone input and OTP`

### Step 4: 企業選択画面実装

`src/components/auth/CompanySelectionStep.tsx`:
- 2つの選択肢をカード形式で表示:
  - **「既存企業に参加」**: アイコン + 説明文（「招待コードを入力して企業に参加します」）
  - **「新規企業登録」**: アイコン + 説明文（「新しく企業を登録します（管理者になります）」）
- カード選択で親コンポーネントにイベント通知

`src/components/auth/CompanySetupFlow.tsx`:
- 企業セットアップのステップ管理（Client Component）
- 内部状態: `'selection' | 'invite' | 'new-company'`
- selection → CompanySelectionStep
- invite → InviteCodeForm
- new-company → NewCompanyForm
- 「戻る」ボタンで selection に戻れる

**テスト:** `CompanySetupFlow.test.tsx`
- 初期表示が selection ステップ
- 「既存企業に参加」クリックで invite ステップ表示
- 「新規企業登録」クリックで new-company ステップ表示
- 「戻る」で selection に復帰

**コミットポイント:** `feat: add company selection step in registration flow`

### Step 5: 招待コード入力フォーム実装

`src/components/auth/InviteCodeForm.tsx`:
- 招待コード入力フィールド（テキスト入力、英数字）
- 「参加する」ボタン → `POST /api/companies/join` { inviteCode }
- **多重送信防止**: 送信中はボタン disabled + ローディング表示
- エラーハンドリング:
  - 404: 「招待コードが見つかりません」
  - 410: 「招待コードの有効期限が切れています」
  - 409: 「既に企業に所属しています」→ JWT が古い可能性あり。`router.refresh()` で再取得を試み、company_id が設定済みなら `/dashboard` へ遷移
  - 401/403: セッション期限切れ → `/auth/login` へ遷移
- 成功時: JWT が更新（company_id 設定）→ `router.refresh()` → ミドルウェアが `/dashboard` へリダイレクト。反映されない場合は `window.location.reload()` にフォールバック

**テスト:** `InviteCodeForm.test.tsx`
- コード入力とバリデーション
- API 呼び出し（fetch モック）
- エラーメッセージ表示
- 成功時のリダイレクト

**コミットポイント:** `feat: add invite code form for joining existing company`

### Step 6: 新規企業登録フォーム実装

`src/components/auth/NewCompanyForm.tsx`:
- フォームフィールド:
  - 企業名（テキスト、必須、maxLength: 100）
  - 所在地（テキスト、必須、maxLength: 200）
  - 連絡先（テキスト、必須 — 電話番号 or メールアドレス）
  - 建設業許可番号（テキスト、任意、maxLength: 50）
- クライアントサイドバリデーション（必須チェック、文字数制限）
- **多重送信防止**: 送信中はボタン disabled + ローディング表示
- 「登録する」ボタン → `POST /api/companies` { name, address, contactInfo, constructionLicenseNumber }
- 注記表示: 「登録後、運営による審査があります（仮登録状態）」（Requirement 2 AC 12, 13）
- エラーハンドリング:
  - 400: バリデーションエラー（サーバーサイド）— フィールド別エラーメッセージ表示
  - 401/403: セッション期限切れ → `/auth/login` へ遷移
  - 500: サーバーエラー
- 成功時: JWT が更新（company_id 設定, role=admin）→ `router.refresh()` → ミドルウェアが `/dashboard` へリダイレクト。反映されない場合は `window.location.reload()` にフォールバック

**テスト:** `NewCompanyForm.test.tsx`
- 必須フィールド空のバリデーション
- 全フィールド入力での送信
- API 呼び出し（fetch モック）
- エラー表示
- 成功時のリダイレクト

**コミットポイント:** `feat: add new company registration form`

### Step 7: 登録フローページ統合

`src/app/auth/register/layout.tsx`:
- 共通レイアウト（白背景、max-width: 480px、中央揃え、padding）
- 上部にアプリロゴ

`src/app/auth/register/page.tsx` (Server Component):
```typescript
import { getCurrentUser } from '@/lib/auth/session'
import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { SmsVerificationForm } from '@/components/auth/SmsVerificationForm'
import { CompanySetupFlow } from '@/components/auth/CompanySetupFlow'

export default async function RegisterPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/login')
  if (user.phone_verified && user.company_id) redirect('/dashboard')

  // DB からユーザー情報取得（LINEプロフィール表示用 — Requirement 1 AC 5）
  const supabase = createAdminClient()
  const { data: dbUser } = await supabase
    .from('users')
    .select('display_name, avatar_url')
    .eq('id', user.user_id)
    .single()

  const displayName = dbUser?.display_name ?? ''
  const avatarUrl = dbUser?.avatar_url ?? null

  return (
    <>
      {!user.phone_verified ? (
        <SmsVerificationForm
          displayName={displayName}
          avatarUrl={avatarUrl}
        />
      ) : (
        <CompanySetupFlow />
      )}
    </>
  )
}
```

**検証:**
- `phone_verified=false` で `/auth/register` → SMS認証画面表示
- `phone_verified=true, company_id=null` で `/auth/register` → 企業選択画面表示
- `phone_verified=true, company_id=set` で `/auth/register` → `/dashboard` リダイレクト
- 未認証で `/auth/register` → `/auth/login` リダイレクト

**コミットポイント:** `feat: integrate registration flow page with step routing`

### Step 8: テスト・最終検証

```bash
npm run lint          # lint エラーゼロ
npm run type-check    # 型エラーゼロ
npm run test          # 全テスト通過
npm run build         # ビルド成功
```

- レスポンシブ確認（モバイル/タブレット/デスクトップ）
- diff 通読（不要ファイル、デバッグコード、ハードコード値の確認）

**コミットポイント:** `feat: implement initial registration flow screens (Task 7)`

---

## API コントラクト（依存API仕様）

本タスクの画面が呼び出すAPIのインターフェース定義。実装は各依存タスクで行う。

### POST /api/auth/sms/send（Task 5）

```typescript
// Request
{ phoneNumber: string }  // ハイフンなし11桁

// Response 200
{ success: true }

// Response 409 — 重複番号
{ error: 'PHONE_ALREADY_REGISTERED' }

// Response 429 — レート制限
{ error: 'RATE_LIMIT_EXCEEDED' }
```

### POST /api/auth/sms/verify（Task 5）

```typescript
// Request
{ phoneNumber: string, code: string }  // 6桁コード

// Response 200 + Set-Cookie (新JWT: phone_verified=true)
{ success: true }

// Response 400 — コード不正
{ error: 'INVALID_CODE' }

// Response 410 — 期限切れ
{ error: 'CODE_EXPIRED' }
```

### POST /api/companies（Task 8）

```typescript
// Request
{
  name: string,
  address: string,
  contactInfo: string,
  constructionLicenseNumber?: string
}

// Response 201 + Set-Cookie (新JWT: company_id設定, role=admin)
{ id: string, name: string, status: 'provisional' }

// Response 400 — バリデーションエラー
{ error: string, details: Record<string, string> }
```

### POST /api/companies/join（Task 11）

```typescript
// Request
{ inviteCode: string }

// Response 200 + Set-Cookie (新JWT: company_id設定, role=member)
{ companyId: string, companyName: string }

// Response 404 — コード不正
{ error: 'INVALID_INVITE_CODE' }

// Response 410 — 期限切れ
{ error: 'INVITE_CODE_EXPIRED' }
```

---

## リスクとロールバック

| リスク | 軽減策 |
|--------|--------|
| Task 5（SMS API）未実装で SMS 画面が動作しない | UI テストは fetch モックで実施。API 実装後に E2E で統合検証。画面単体でのビルド・lint・型チェックは通る |
| Task 8（企業 API）未実装で企業登録が動作しない | 同上 |
| Task 11（招待コード API）未実装で企業参加が動作しない | 同上 |
| JWT 更新が fetch の Set-Cookie で正しく反映されない | 同一オリジンでは自動反映。万が一の場合は window.location.reload() にフォールバック |
| OTP 入力の UX がモバイルで悪い | inputMode="numeric" で数字キーボード表示。autocomplete="one-time-code" で SMS 自動入力対応 |
| phone_verified=false なのに company_id が設定済み等の状態不整合 | Server Component のステップ判定は phone_verified を優先チェック。不整合があっても SMS 認証から順に進むため安全 |
| API の多重送信（ボタン連打） | 全送信ボタンに disabled + ローディング表示。API 応答まで操作を無効化 |
| セッション期限切れ中の操作 | 全 API 呼び出しで 401/403 をキャッチし `/auth/login` へ遷移 |
| 登録途中でブラウザを閉じた場合 | JWT はサーバー状態を反映しているため、再アクセス時に適切なステップから再開される |
| 企業作成後に仮登録で機能制限される認識不足 | 登録フォームに「仮登録」説明文を表示（AC 2.12, 2.13） |

**ロールバック:** 各 Step が個別コミットのため `git revert` で部分的に戻せる。UI のみの変更で DB スキーマ変更は無し。

---

## テスト計画

| テスト種別 | 対象 | 内容 |
|-----------|------|------|
| ユニット | OtpInput | 数字入力、フォーカス移動、ペースト、disabled 状態 |
| ユニット | SmsVerificationForm | 電話番号バリデーション、Phase切替、タイマー、エラー表示、API呼び出し |
| ユニット | CompanySetupFlow | ステップ遷移（selection → invite/new-company → 戻る） |
| ユニット | InviteCodeForm | 入力バリデーション、API呼び出し、エラー、成功リダイレクト |
| ユニット | NewCompanyForm | 必須バリデーション、API呼び出し、エラー、成功リダイレクト |
| スナップショット | 全コンポーネント | 意図しない UI 変更の検知 |
| 手動検証 | 登録フロー全体 | JWT 状態別のステップ表示、レスポンシブ、タッチ操作 |
| E2E（Task 5/8/11 完了後） | 全フロー | LINE ログイン → SMS → 企業登録 → ダッシュボード |

---

## 未決事項

1. **OTP コードの桁数**: 6桁を想定（業界標準）。requirements.md に明示記載なし。Task 5 の API 実装時に確定。
2. **招待コードのフォーマット**: 英数字、長さ未定。Task 11 の実装時に確定。UI は任意長テキスト入力で対応。
3. **依存タスクの実装順序**: Task 5 → Task 8 → Task 7（本タスク）→ Task 11 の順が理想的。ただし Task 7 は API モックでの先行実装が可能。
4. **LINEプロフィール表示**: SMS認証画面でLINEの表示名とアイコンを表示するかどうか。AC 1.5 準拠で表示を推奨するが、getCurrentUser() の JWT には avatar_url が含まれない。DB から取得するか、JWT にクレームを追加するか。
5. **電話番号の表示フォーマット**: マスク表示（080-****-1234）は AC 1.11 で定義済み。SMS 送信後の確認画面で使用。
6. **紹介コード経由の登録**: AC 2.18 の紹介コード付きURL経由で来たユーザーへの対応は Task 31（紹介機能）スコープ。本タスクでは考慮しない。

---

## Codex レビュー結果（2026-03-13）

### 初回レビュー: NEEDS WORK

**指摘事項と対応:**

| # | 指摘 | 対応 |
|---|------|------|
| 1 | task.md の `[x]` マークと Plan の「API未実装前提」が不整合 | 前提条件に「[x] はテンプレート形式、実装完了ではない」の注記を追加 |
| 2 | LINEプロフィール（表示名・アイコン）の取得方針が未確定 | 「LINEプロフィール表示方針」セクション追加。Server Component で DB 取得する方針を確定 |
| 3 | TDD 原則（テスト先行）の明文化がない | 前提条件に TDD 原則を追加。各 Step をテスト先行の構成に変更 |
| 4 | SMS 再送制御・多重送信防止の仕様が不明確 | Phase 2 に再送タイマー制御（0 到達まで disabled）、全ボタンの多重送信防止を明記 |
| 5 | `router.push` と `router.refresh` の使い分けが曖昧 | 全遷移を `router.refresh()` に統一。ミドルウェアがリダイレクト判定。フォールバックに `window.location.reload()` |
| 6 | セッション期限切れ（401/403）時の扱いが未記載 | 「セッション期限切れ対応」セクション追加。401/403 → `/auth/login` 遷移 |
| 7 | 招待コード 409（既に所属）で JWT が古いだけの可能性 | InviteCodeForm の 409 ハンドリングに `router.refresh()` で JWT 再取得を追加 |
| 8 | phone_verified/company_id の状態不整合ケース | リスクテーブルに追加。phone_verified 優先チェックで安全に処理 |

---

## 実装 PR

_（実装後に記載）_
