# Task 23: LINE 通知実装 Plan

**日付:** 2026-03-13
**タグ:** notification, line-messaging-api, push-notification, settings
**ステータス:** Draft（codex レビュー指摘反映済み）

---

## 背景 / 目的

建設円陣アプリのアプリ内通知（タスク 22）に加えて、LINE Messaging API を使った
プッシュ通知を実装する。ユーザーがアプリを開いていなくても、重要なイベント
（新規応募・マッチング成立・新着メッセージ）を LINE メッセージで即座に受信できる。

Requirements 9（通知機能）の AC 9.2 / AC 9.3 をカバーする：
- AC 9.2: LINE通知（LINE Messaging API）でも通知が送信される
- AC 9.3: 通知設定（ON/OFF）をユーザーが変更できる

task.md のタスク 23:
- LINE Messaging API 連携（`@line/bot-sdk`）
- 新規応募・マッチング成立・新着メッセージ時のプッシュ通知
- 通知設定 ON/OFF API・設定画面

> **注**: task.md の `[x]` マークは計画テンプレートの形式であり、実装完了を意味しない。

## 非ゴール（今回やらないこと）

- アプリ内通知 API（タスク 22 のスコープ — 通知作成・取得・未読カウント・既読処理）
- 通知一覧画面 UI（タスク 22）
- LINE Bot としてのメッセージ受信・返信（Webhook 受信ハンドラ）
- LINE リッチメニュー・Flex Message 対応
- プッシュ通知の一斉配信（ブロードキャスト）
- 運営管理画面からの通知送信
- メール通知・SMS 通知

## 関連する過去 plan

- [2026-03-12_line-login.md](./2026-03-12_line-login.md)
  - LINE OAuth/OIDC 実装済み。`line_user_id` が `users` テーブルに保存されている
  - JWT ペイロードに `line_user_id` を含む
  - LINE Login チャネルと LINE Messaging API チャネルは **別チャネル** であることに注意
- [2026-03-12_phase1-foundation.md](./2026-03-12_phase1-foundation.md)
  - Supabase admin クライアント（service_role）設定済み
  - notifications テーブル・RLS ポリシー設定済み

## 前提条件・制約

- requirements.md / design.md からの逸脱禁止
- design.md の External API Integration: LINE Messaging API → `@line/bot-sdk` / Channel Access Token
- design.md の NotificationService:
  - `sendNotification(userId, type, data)` — 通知送信
  - `sendLineNotification(lineUserId, message)` — LINE 通知送信
  - `updateNotificationSettings(userId, settings)` — 通知設定更新
- `users.line_user_id` は全ユーザーに存在（LINE ログインが唯一の認証経路）
- LINE Messaging API チャネルは手動作成が必要（LINE Developers Console）
- 環境変数 `LINE_MESSAGING_CHANNEL_ACCESS_TOKEN` は `.env.example` に既存
- タスク 22（アプリ内通知 API）は本タスクの前提だが、並行して実装可能
  - 本タスクは LINE 通知送信サービスと通知設定のみを責務とする
  - 通知トリガー（いつ通知を作成するか）は各ビジネスロジック API 側で呼び出す想定

### LINE Messaging API の制約

- プッシュ通知は `line_user_id` 宛に送信（1対1メッセージ）
- ユーザーが LINE Login チャネルと LINE Messaging API チャネルを **同一プロバイダー** 配下にする必要がある
  - 異なるプロバイダーだと `line_user_id` が一致しない
- 無料プランでは月 200 通まで（開発段階では十分）
- ユーザーが LINE 公式アカウントをブロックしている場合、通知は送信不可（APIエラー）

---

## 設計方針

### アーキテクチャ概要

```
[ビジネスロジック API]
  │
  ├─ createNotification()  → notifications テーブルに INSERT（タスク 22 の責務）
  │
  └─ sendLineNotification() → LINE Messaging API へプッシュ通知
       │
       ├─ 通知設定チェック（line_notification_enabled）
       ├─ line_user_id 取得
       └─ @line/bot-sdk で pushMessage
```

### 1. LINE Messaging API クライアント

`@line/bot-sdk` を使用し、LINE Messaging API v2 の Push Message API を呼び出す。

```typescript
// src/lib/notification/line-messaging.ts
import { messagingApi } from '@line/bot-sdk'

const client = new messagingApi.MessagingApiClient({
  channelAccessToken: process.env.LINE_MESSAGING_CHANNEL_ACCESS_TOKEN!,
})
```

**メッセージ形式**: テキストメッセージ（シンプル）
- 通知タイプに応じたテンプレートを日本語で作成
- 将来的に Flex Message 対応は可能だが、MVP ではテキストのみ

### 2. 通知設定（notification_settings）

#### DB スキーマ追加

`users` テーブルに `line_notification_enabled` カラムを追加する方式を採用。

**理由**: design.md の `updateNotificationSettings(userId, settings)` は単純な ON/OFF を示唆。
現時点では LINE 通知の ON/OFF のみなので、別テーブルは過剰。将来的に通知タイプ別の
設定が必要になった場合は別テーブル化を検討する。

```sql
-- マイグレーション
ALTER TABLE users
  ADD COLUMN line_notification_enabled BOOLEAN NOT NULL DEFAULT TRUE;
```

デフォルト `TRUE`: LINE ログインユーザーは初期状態で LINE 通知を受け取れる。
requirements.md AC 9.3 で「通知設定（ON/OFF）をユーザーが変更できる」。

#### 型定義の更新

```typescript
// src/types/domain.ts — User interface に追加
export interface User {
  // ... 既存フィールド
  lineNotificationEnabled: boolean
}

// 通知設定
export interface NotificationSettings {
  lineNotificationEnabled: boolean
}
```

### 3. LINE 通知送信サービス

#### design.md との API シグネチャ整合

design.md では `sendLineNotification(lineUserId: string, message: string)` と定義されている。
本 Plan では利便性のため `sendLineNotification(userId, type, data)` を外部 API とし、
内部で `lineUserId` を解決する。design.md 準拠の低レベル関数も併せて実装する。

```typescript
// src/lib/notification/line-messaging.ts

// design.md 準拠: 低レベル関数（lineUserId を直接受け取る）
export async function pushLineMessage(
  lineUserId: string,
  message: string
): Promise<void>

// 高レベル関数: userId → lineUserId 解決 + 設定チェック + テンプレート生成
export async function sendLineNotification(
  userId: string,
  type: NotificationType,
  data: LineNotificationData
): Promise<void>
```

**処理フロー:**
1. `userId` から `users` テーブルを参照し、`line_user_id` と `line_notification_enabled` を取得
2. `line_user_id` が null/空の場合は早期リターン（異常データ対策）
3. `line_notification_enabled === false` なら早期リターン（通知スキップ）
4. 通知タイプに応じたメッセージテキストを生成
5. `pushLineMessage(lineUserId, message)` で LINE に送信
6. 送信失敗時:
   - ユーザーブロック（400 / 403）: ログ出力のみ、エラー throw しない
   - レート制限（429）: Retry-After ヘッダーを参照しリトライ（最大 3 回）
   - サーバーエラー（5xx）: リトライ（最大 3 回、exponential backoff）
   - その他: ログ出力、エラー throw しない（LINE 通知失敗でビジネスロジックを止めない）

### 4. 通知メッセージテンプレート

```typescript
// src/lib/notification/templates.ts

const NOTIFICATION_TEMPLATES: Record<NotificationType, (data: any) => string> = {
  new_application: (data) =>
    `【新規応募】${data.projectTitle} に ${data.applicantCompanyName} から応募がありました。`,
  match_established: (data) =>
    `【マッチング成立】${data.projectTitle} で ${data.partnerCompanyName} とマッチングが成立しました。`,
  new_message: (data) =>
    `【新着メッセージ】${data.senderName} さんからメッセージが届きました。`,
  company_approved: () =>
    `【企業承認】貴社の登録が承認されました。全機能をご利用いただけます。`,
  company_rejected: (data) =>
    `【企業差し戻し】登録内容に修正が必要です。理由: ${data.reason}`,
  project_approved: (data) =>
    `【案件承認】「${data.projectTitle}」が公開されました。`,
  project_rejected: (data) =>
    `【案件差し戻し】「${data.projectTitle}」に修正が必要です。理由: ${data.reason}`,
  job_posting_approved: (data) =>
    `【求人承認】「${data.jobTitle}」が公開されました。`,
  job_posting_rejected: (data) =>
    `【求人差し戻し】「${data.jobTitle}」に修正が必要です。理由: ${data.reason}`,
  anti_social_expiring: () =>
    `【反社チェック期限】反社チェックの有効期限が近づいています。更新をお願いします。`,
  phone_reverification_required: () =>
    `【電話番号再認証】電話番号の再認証が必要です。アプリを開いて手続きしてください。`,
}
```

### 5. 通知設定 API

#### GET /api/notifications/settings
- 現在の通知設定を取得
- レスポンス: `{ lineNotificationEnabled: boolean }`

#### PATCH /api/notifications/settings
- 通知設定を更新
- リクエスト: `{ lineNotificationEnabled: boolean }`
- レスポンス: `{ lineNotificationEnabled: boolean }`

### 6. 通知設定画面

`/settings/notifications` に通知設定画面を作成。

- LINE 通知の ON/OFF トグルスイッチ
- 保存時に PATCH API を呼び出し
- 即時反映（楽観的更新）

### 7. 統合パターン: ビジネスロジックからの呼び出し

本タスクでは `sendLineNotification()` 関数を実装する。
実際のトリガー（いつ呼び出すか）は各ビジネスロジック API で行う。

呼び出しパターン例（各タスクの API で実装）:

```typescript
// 応募承認時（マッチング成立）
await sendLineNotification(applicantUserId, 'match_established', {
  projectTitle: project.title,
  partnerCompanyName: posterCompany.name,
})

// 新規メッセージ時
for (const recipientUserId of otherParticipantUserIds) {
  await sendLineNotification(recipientUserId, 'new_message', {
    senderName: sender.displayName,
  })
}
```

**fire-and-forget パターン**: LINE 通知送信は `await` せず非同期で実行してもよい。
通知送信失敗でメインのビジネスロジックをブロックしないため。

```typescript
// 推奨: fire-and-forget（エラーはログのみ）
sendLineNotification(userId, type, data).catch((e) => console.error('LINE notification failed:', e))
```

---

## 影響範囲

### 新規作成ファイル

| ファイル | 目的 |
|---------|------|
| `src/lib/notification/line-messaging.ts` | LINE Messaging API クライアント・送信関数 |
| `src/lib/notification/templates.ts` | 通知メッセージテンプレート |
| `src/app/api/notifications/settings/route.ts` | 通知設定 GET/PATCH API |
| `src/app/(app)/settings/notifications/page.tsx` | 通知設定画面 |
| `supabase/migrations/YYYYMMDDHHMMSS_add_line_notification_enabled.sql` | users テーブルにカラム追加 |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `package.json` | `@line/bot-sdk` 追加 |
| `src/types/domain.ts` | `User` に `lineNotificationEnabled` 追加、`NotificationSettings` インターフェース追加 |
| `src/types/database.ts` | `npx supabase gen types` で再生成（`line_notification_enabled` カラム反映） |
| `.env.example` | （変更なし — `LINE_MESSAGING_CHANNEL_ACCESS_TOKEN` は既存） |

### テストファイル（新規作成）

| ファイル | 内容 |
|---------|------|
| `src/__tests__/unit/notification/line-messaging.test.ts` | LINE 通知送信の単体テスト |
| `src/__tests__/unit/notification/templates.test.ts` | メッセージテンプレートの単体テスト |
| `src/__tests__/integration/notification/settings.test.ts` | 通知設定 API の統合テスト |

---

## 実装ステップ

### Step 1: 依存パッケージ追加

```bash
npm install @line/bot-sdk
```

design.md の External API Integration 表に `@line/bot-sdk` が指定されている。

**検証**: `package.json` に `@line/bot-sdk` が追加されていること。

### Step 2: DB マイグレーション（line_notification_enabled カラム追加）

```sql
-- supabase/migrations/YYYYMMDDHHMMSS_add_line_notification_enabled.sql
ALTER TABLE users
  ADD COLUMN line_notification_enabled BOOLEAN NOT NULL DEFAULT TRUE;
```

マイグレーション適用 → DB 型再生成 → 型差分確認の順序で実行:

```bash
npx supabase db reset                    # マイグレーション適用
npx supabase gen types typescript --local > src/types/database.ts  # DB型再生成
```

`src/types/domain.ts` を更新:
- `User` インターフェースに `lineNotificationEnabled: boolean` を追加
- `NotificationSettings` インターフェースを追加

**検証**:
- `SELECT line_notification_enabled FROM users LIMIT 1;` が実行できること
- `src/types/database.ts` に `line_notification_enabled` カラムが反映されていること
- `npx tsc --noEmit` で型エラーがないこと

**コミット可能ポイント**: `feat: add line_notification_enabled column to users table`

### Step 3: 通知メッセージテンプレート実装

`src/lib/notification/templates.ts`:
- 全 `NotificationType` に対応するテンプレート関数を実装
- 各テンプレートは日本語で、通知タイプに応じた情報を含む
- データ型 `LineNotificationData` を定義

テスト: `src/__tests__/unit/notification/templates.test.ts`
- 全通知タイプでテンプレートが存在すること
- 各テンプレートが正しいフォーマットで出力すること
- データ未設定時にエラーにならないこと

**検証**: テスト全通過。

### Step 4: LINE Messaging API クライアント・送信関数実装

`src/lib/notification/line-messaging.ts`:

#### 4.1 クライアント初期化

**環境変数未設定時の方針**: `getClient()` は `null` を返す（throw しない）。
`sendLineNotification()` は `getClient()` が `null` ならログ出力して早期リターン。
これにより LINE チャネル未設定の環境でもアプリケーション全体が動作する。

```typescript
import { messagingApi } from '@line/bot-sdk'

let clientInstance: messagingApi.MessagingApiClient | null = null
let clientInitAttempted = false

function getClient(): messagingApi.MessagingApiClient | null {
  if (!clientInitAttempted) {
    clientInitAttempted = true
    const token = process.env.LINE_MESSAGING_CHANNEL_ACCESS_TOKEN
    if (!token) {
      console.warn('LINE_MESSAGING_CHANNEL_ACCESS_TOKEN is not set — LINE notifications disabled')
      return null
    }
    clientInstance = new messagingApi.MessagingApiClient({
      channelAccessToken: token,
    })
  }
  return clientInstance
}
```

#### 4.2 送信関数

```typescript
export async function sendLineNotification(
  userId: string,
  type: NotificationType,
  data: LineNotificationData
): Promise<void> {
  // 0. クライアント利用可能チェック（環境変数未設定時はスキップ）
  if (!getClient()) return

  // 1. users テーブルから line_user_id, line_notification_enabled を取得
  const admin = createAdminClient()
  const { data: user, error } = await admin
    .from('users')
    .select('line_user_id, line_notification_enabled')
    .eq('id', userId)
    .single()

  if (error || !user) {
    console.error('Failed to fetch user for LINE notification:', { userId, error })
    return
  }

  // 2. line_user_id の存在チェック（null/空文字の異常データ対策）
  if (!user.line_user_id) {
    console.warn('User has no line_user_id, skipping LINE notification:', { userId })
    return
  }

  // 3. 通知設定チェック
  if (!user.line_notification_enabled) return

  // 4. メッセージ生成
  const message = generateMessage(type, data)

  // 5. LINE に送信（リトライ付き）
  await pushWithRetry(user.line_user_id, message)
}
```

#### 4.3 design.md 準拠の低レベル関数

```typescript
// design.md: sendLineNotification(lineUserId, message)
export async function pushLineMessage(
  lineUserId: string,
  message: string
): Promise<void> {
  await pushWithRetry(lineUserId, message)
}
```

#### 4.4 リトライ付き送信

```typescript
async function pushWithRetry(
  lineUserId: string,
  message: string,
  maxRetries: number = 3
): Promise<void> {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const client = getClient()
      if (!client) return
      await client.pushMessage({
        to: lineUserId,
        messages: [{ type: 'text', text: message }],
      })
      return // 成功
    } catch (e: any) {
      const status = e?.statusCode || e?.status

      // 429 レート制限: Retry-After を参照してリトライ
      if (status === 429) {
        if (attempt < maxRetries) {
          const retryAfter = parseInt(e?.headers?.['retry-after'] || '5', 10)
          await new Promise(resolve => setTimeout(resolve, retryAfter * 1000))
          continue
        }
        console.warn('LINE push rate limited after retries:', { attempt })
        return
      }

      // ユーザーブロック等のクライアントエラー（429以外の4xx）はリトライしない
      if (status && status >= 400 && status < 500) {
        // ログには line_user_id のハッシュのみ出力（PII 保護）
        console.warn('LINE push failed (client error):', { status, errorMessage: e.message })
        return
      }

      // サーバーエラー（5xx）はリトライ
      if (attempt < maxRetries) {
        const delay = Math.pow(2, attempt) * 1000
        await new Promise(resolve => setTimeout(resolve, delay))
        continue
      }
      console.error('LINE push failed after retries:', { errorMessage: e.message })
    }
  }
}
```

テスト: `src/__tests__/unit/notification/line-messaging.test.ts`
- 正常送信: pushMessage が呼ばれること
- 通知設定 OFF: pushMessage が呼ばれないこと
- ユーザー未存在: エラーログのみ、throw しない
- line_user_id が null/空: ログ出力のみ、throw しない
- ユーザーブロック（400/403）: リトライせず、throw しない
- レート制限（429）: Retry-After に従いリトライ
- サーバーエラー（500）: 3 回リトライ
- 環境変数未設定: warn ログのみ、throw しない（LINE 通知無効で動作継続）
- pushLineMessage: lineUserId を直接渡して送信できること

**検証**: テスト全通過。

**コミット可能ポイント**: `feat: implement LINE Messaging API push notification service`

### Step 5: 通知設定 API 実装

`src/app/api/notifications/settings/route.ts`:

#### x-user-id ヘッダーの安全性

`x-user-id` はミドルウェア（`src/middleware.ts`）が JWT cookie を `jose` で署名検証し、
検証済みペイロードから `user_id` を抽出してリクエストヘッダーに設定する。
クライアントが直接設定した `x-user-id` はミドルウェアで上書きされるため改ざん不可。
この仕組みは LINE Login 実装（タスク 4）で確立済み。

#### GET — 通知設定取得

```
1. x-user-id ヘッダーから userId 取得（ミドルウェアが JWT 検証済みの値を設定）
2. userId が取得できない場合は 401 Unauthorized
3. admin client で users テーブルから line_notification_enabled を取得
4. レスポンス: { lineNotificationEnabled: boolean }
```

#### PATCH — 通知設定更新

```
1. x-user-id ヘッダーから userId 取得（JWT 検証済み）
2. userId が取得できない場合は 401 Unauthorized
3. リクエストボディから lineNotificationEnabled を取得
4. バリデーション: boolean 型チェック（typeof !== 'boolean' → 400）
5. admin client で users テーブルを UPDATE（WHERE id = userId — 自分の設定のみ変更）
6. レスポンス: { lineNotificationEnabled: boolean }
```

テスト: `src/__tests__/integration/notification/settings.test.ts`
- GET: 現在の設定を取得
- PATCH: true → false に変更、DB に反映されること
- PATCH: false → true に変更
- PATCH: 不正な値 → 400 エラー
- 未認証アクセス → 401（ミドルウェアでブロック）

**検証**: テスト全通過。

**コミット可能ポイント**: `feat: add notification settings API (GET/PATCH)`

### Step 6: 通知設定画面実装

`src/app/(app)/settings/notifications/page.tsx`:

- LINE 通知 ON/OFF トグルスイッチ
- API から現在の設定を取得して初期表示
- トグル変更時に PATCH API を呼び出し
- ローディング状態・エラー表示
- シンプルな UI（Tailwind CSS）

**検証**: ブラウザで設定画面を開き、トグル操作で DB が更新されること。

### Step 7: LINE Messaging API チャネル設定手順の文書化

LINE Developers Console でのチャネル作成手順:

1. LINE Developers Console にログイン
2. **LINE Login と同一プロバイダー** を選択（重要: user_id の一致に必要）
3. 「Messaging API」チャネル作成
4. チャネル基本設定:
   - プラン: コミュニケーションプラン（無料）
   - Webhook: 現時点では OFF（Bot メッセージ受信は非スコープ）
5. Channel Access Token を発行（長期トークン推奨）
6. `.env.local` に設定:
   ```
   LINE_MESSAGING_CHANNEL_ACCESS_TOKEN=<Channel Access Token>
   ```
7. LINE Login チャネルと同一プロバイダー配下であることを確認

### Step 8: 最終検証

```bash
npm run lint          # lint チェック
npx tsc --noEmit      # 型チェック
npm test              # テスト全通過
npm run build         # ビルド成功確認
```

**コミット**: `feat: implement LINE notification with settings UI`

---

## エラーハンドリング

| エラーケース | 対応 |
|-------------|------|
| LINE_MESSAGING_CHANNEL_ACCESS_TOKEN 未設定 | `getClient()` が null を返す → warn ログ出力、LINE 通知無効で動作継続（throw しない） |
| ユーザーが LINE 公式アカウントをブロック | 400/403 エラー → ログ出力のみ、通知スキップ（リトライしない） |
| LINE API レート制限（429） | Retry-After ヘッダーを参照し最大 3 回リトライ |
| LINE API サーバーエラー（5xx） | 最大 3 回リトライ（exponential backoff: 1s→2s→4s） |
| ユーザー未存在（userId 無効） | ログ出力、throw しない |
| line_user_id が null/空（異常データ） | warn ログ出力、通知スキップ（throw しない） |
| line_user_id 不一致（プロバイダー違い） | LINE API 400 エラー → ログ出力。セットアップ手順で同一プロバイダーを強調 |
| 通知設定 API: 不正な値 | 400 Bad Request |
| 通知設定 API: 未認証 | 401 Unauthorized（ミドルウェアでブロック） |

**重要原則**: LINE 通知の送信失敗はビジネスロジックをブロックしない。
全てのエラーはログ出力のみで処理し、呼び出し元には影響しない。

---

## セキュリティ考慮事項

1. **Channel Access Token**: サーバーサイドのみで使用。`NEXT_PUBLIC_` プレフィックス不可
2. **サーバーサイド限定**: `@line/bot-sdk` と `createAdminClient()` はサーバーサイド（API Routes / Server Components）でのみ import。クライアントバンドルに含まれないことをビルド時に確認
3. **通知設定 API**: ミドルウェアが JWT を `jose` で署名検証し、`x-user-id` を設定。クライアントからの改ざん不可
4. **通知設定更新**: 自分自身の設定のみ変更可能（userId は JWT 検証済みヘッダーから取得、リクエストボディから取らない）
5. **PII の取り扱い**: LINE 通知メッセージには最小限の情報のみ含める
6. **レート制限**: LINE Messaging API には月間メッセージ数制限あり。大量通知時は考慮必要
7. **ログ出力方針**: Channel Access Token はログに絶対出力しない。`line_user_id` はエラーログに含めない（userId のみ可）。メッセージ本文もログに含めない

---

## テスト計画

### 単体テスト（Vitest）

| テスト | 検証内容 |
|--------|---------|
| メッセージテンプレート | 全通知タイプのテンプレート存在・フォーマット |
| LINE 通知送信 | 正常送信、設定 OFF でスキップ、ブロック時の挙動 |
| リトライロジック | 5xx でリトライ、4xx でリトライなし |
| クライアント初期化 | 環境変数未設定時のエラー |

### 統合テスト（Vitest + Supabase ローカル）

| テスト | 検証内容 |
|--------|---------|
| 通知設定取得 | GET API が現在の設定を返す |
| 通知設定更新 | PATCH API で DB が更新される |
| 通知送信 + 設定連携 | 設定 OFF のユーザーに通知が送信されない |

### 手動検証（LINE チャネル設定後）

1. LINE Messaging API チャネルを作成し、Channel Access Token を設定
2. テストユーザーで LINE ログイン
3. `sendLineNotification()` を直接呼び出し、LINE にメッセージが届くことを確認
4. 通知設定画面で OFF に変更し、通知が届かないことを確認
5. 再度 ON に変更し、通知が届くことを確認

---

## リスクとロールバック

| リスク | 軽減策 |
|--------|--------|
| LINE Login と Messaging API のプロバイダー不一致 | セットアップ手順で同一プロバイダーを明記。不一致時は `line_user_id` が異なるため通知不可 |
| 月間メッセージ上限超過 | 開発段階では 200 通/月で十分。本番前にプラン検討。テンプレートに上限チェックは不要（LINE API 側で制御） |
| users テーブルへのカラム追加 | 単純な ALTER TABLE + DEFAULT 値のためリスク低。ロールバック: `ALTER TABLE users DROP COLUMN line_notification_enabled;` |
| @line/bot-sdk のバージョン互換性 | 最新安定版を使用。型定義で変更を検知 |
| LINE 通知の遅延 | fire-and-forget パターンにより、メインのレスポンスには影響なし |

**ロールバック**: 個別コミットのため `git revert` で戻せる。マイグレーションも `DROP COLUMN` で戻せる。

---

## 見送った案

### 案 A: notification_settings テーブルを別途作成

通知タイプごとの ON/OFF 設定を管理する専用テーブル。

**見送り理由**: 現時点では LINE 通知の ON/OFF のみ（AC 9.3）。別テーブルはオーバーエンジニアリング。
将来的に通知タイプ別・チャネル別の設定が必要になった場合にマイグレーションで対応可能。

### 案 B: LINE Messaging API を REST API で直接呼び出し

`@line/bot-sdk` を使わず、`fetch` で REST API を直接呼び出す。

**見送り理由**: design.md が `@line/bot-sdk` を明示的に指定。SDK の型安全性・エラーハンドリングの恩恵もある。

### 案 C: Supabase Edge Function で LINE 通知を送信

DB トリガーで Edge Function を起動し、LINE 通知を送信する。

**見送り理由**: design.md の NotificationService は Next.js API Routes 内での処理を想定。
Edge Function はインフラの複雑化を招く。通知設定のチェックもアプリケーション層で行うのが自然。

### 案 D: キューシステム（BullMQ / inngest）を導入

通知をキューに入れ、非同期ワーカーで処理する。

**見送り理由**: MVP ではオーバーエンジニアリング。fire-and-forget + リトライで十分。
大量通知が必要になった段階でキューを検討。

---

## 未決事項

1. **LINE Messaging API チャネル作成**: ユーザーが LINE Developers Console で手動作成する必要がある。Step 7 の手順を参照。
2. **LINE Login チャネルとの同一プロバイダー確認**: 既存の LINE Login チャネルと同じプロバイダーに作成する必要がある。
3. **タスク 22（アプリ内通知 API）との統合タイミング**: 本タスクの `sendLineNotification` は単体で動作するが、各ビジネスロジックからの呼び出しはタスク 22 と合わせて実装する想定。
4. **月間メッセージ数のプラン選択**: 本番環境でのメッセージ量に応じたプラン選択が必要。

---

## Codex レビュー結果（2026-03-13）

### 初回レビュー: NEEDS WORK

**指摘事項と対応:**

| # | 指摘 | 対応 |
|---|------|------|
| 1 | DB 型再生成（`src/types/database.ts`）が未記載 | Step 2 に `npx supabase gen types` を追加 |
| 2 | design.md の `sendLineNotification(lineUserId, message)` と本 Plan の `sendLineNotification(userId, ...)` の差異 | 低レベル関数 `pushLineMessage(lineUserId, message)` を併設し、design.md 準拠の API も提供 |
| 3 | 環境変数未設定時の扱いが「throw」と「ログのみ」で矛盾 | `getClient()` は `null` を返す方式に統一。throw しない |
| 4 | `x-user-id` の取得元と改ざん耐性が不明確 | Step 5 にミドルウェアの JWT 検証フローを明記 |
| 5 | `line_user_id` が null/空のケースが未対応 | 送信関数に null/空チェックを追加 |
| 6 | LINE API 429（レート制限）の扱いが未記載 | リトライロジックに 429 + Retry-After 対応を追加 |
| 7 | ログに `line_user_id` 等 PII を含めない方針が不徹底 | セキュリティ考慮事項とコード例のログ出力を修正 |

---

## 実装 PR

_（実装後に記載）_
