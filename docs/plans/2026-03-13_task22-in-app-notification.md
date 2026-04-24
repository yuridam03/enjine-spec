# Task 22: アプリ内通知実装 Plan

**日付:** 2026-03-13
**タグ:** notification, api, ui, realtime
**ステータス:** Draft（codex レビュー指摘反映済み）

---

## 背景 / 目的

建設円陣アプリにおいて、ユーザーが応募・マッチング・承認などの重要イベントをリアルタイムに把握できるよう、アプリ内通知機能を実装する。

Requirements 9「通知機能」の AC1 に基づき、新規応募・マッチング成立・新着メッセージ時にアプリ内通知を表示する。加えて、企業承認/差し戻し・案件承認/差し戻し・求人承認/差し戻し等の通知タイプも design.md で定義済みのため、全 NotificationType に対応する通知基盤を構築する。

本タスクは通知の「作成サービス・取得API・一覧画面・未読バッジ・既読処理」をカバーする。LINE通知連携と通知設定ON/OFFはタスク23で実装する。

## 非ゴール（今回やらないこと）

- LINE Messaging API によるプッシュ通知送信（タスク 23）
- 通知設定 ON/OFF の管理（タスク 23）
- 通知をトリガーする各業務フローの実装（タスク 19: 応募、タスク 20: マッチング、タスク 21: メッセージ、タスク 25: 企業承認、タスク 26: 案件審査）
  - ただし、それらのフローから呼び出せる通知作成サービス関数は本タスクで提供する
- 通知のプッシュ通知（ブラウザ Push API / Service Worker）

## 関連する過去 plan

- [2026-03-12_phase1-foundation.md](./2026-03-12_phase1-foundation.md)
  - `notifications` テーブル作成済み（migration 9）
  - `idx_notifications_user_id_is_read` インデックス作成済み（migration 14）
  - RLS ポリシー設定済み: SELECT/UPDATE は自分の通知のみ、INSERT ポリシーなし（migration 15）
- [2026-03-12_line-login.md](./2026-03-12_line-login.md)
  - JWT セッション管理・`getCurrentUser()` ヘルパー
- [2026-03-13_task8-company-crud-api.md](./2026-03-13_task8-company-crud-api.md)
  - API パターン確立: `getCurrentUser()` + `phone_verified` チェック + `createAdminClient()`
- [2026-03-13_task15-project-crud-api.md](./2026-03-13_task15-project-crud-api.md)
  - API Route 実装パターンの詳細リファレンス

## 前提条件・制約

- requirements.md / design.md からの逸脱禁止
- DB スキーマは design.md 準拠で作成済み（`notifications` テーブル）
- RLS: SELECT/UPDATE は `requesting_user_id()` に制限。INSERT ポリシーなし → 通知作成は `createAdminClient()`（service_role）で実行
- 全 API エンドポイントで `phone_verified` チェック必須（Req 1 AC4）
- 型定義は `src/types/domain.ts` に `Notification` / `NotificationType` 定義済み
- ミドルウェアで `/notifications` は保護済みルート

---

## 設計方針

### 採用する方針: サービス関数 + REST API + Supabase Realtime

通知作成はサービス関数（`src/lib/notifications/service.ts`）として提供し、他タスクの API Route から import して呼び出す。REST エンドポイントとしての POST は公開しない（通知は常にサーバーサイドで生成される）。

通知取得・既読処理は REST API で提供する。未読バッジのリアルタイム更新は Supabase Realtime の `postgres_changes` サブスクリプションをクライアントサイドで利用する。

### API エンドポイント一覧

| メソッド | パス | 目的 | 認証要件 |
|---------|------|------|---------|
| GET | `/api/notifications` | 通知一覧取得（ページネーション付き） | 認証済み + SMS認証済み + 企業所属 |
| GET | `/api/notifications/unread-count` | 未読件数取得 | 認証済み + SMS認証済み + 企業所属 |
| PATCH | `/api/notifications/[id]` | 個別通知の既読処理 | 認証済み + SMS認証済み + 自分の通知 |
| PATCH | `/api/notifications/read-all` | 全通知の一括既読処理 | 認証済み + SMS認証済み + 企業所属 |

### 認証・認可パターン

Task 8/15 で確立した統一パターンを踏襲するが、通知 API には **例外** がある。

```typescript
const user = await getCurrentUser()
if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
if (!user.phone_verified) return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
```

通知は個人に紐づくため、`company_id` チェックは API 側では行わない（企業未所属でもシステム通知 `phone_reverification_required` を受け取る可能性があるため）。ただし、RLS ポリシーにより `user_id` が自分の通知のみにアクセスが制限されている。

> **修正**: 初期案では企業所属チェックを必須としていたが、design.md の `NotificationType` に `phone_reverification_required` が含まれており、これは企業未所属ユーザーにも送信されうる。`company_id` チェックは除外し、`phone_verified` チェックのみとする。

#### phone_reverification_required 通知と SMS 未認証ユーザーの矛盾解決

**問題**: `phone_reverification_required` 通知は電話番号変更後の SMS 未認証ユーザーに送信されるが、`phone_verified` チェックにより通知 API にアクセスできない。

**解決策**: `phone_reverification_required` はアプリ内通知としてはアクセスできないが、以下の代替経路で対処する:

1. **ミドルウェアの再認証画面リダイレクト**: SMS 未認証ユーザーは `/auth/register` にリダイレクトされ、そこで再認証を促す UI を直接表示する（通知を介さない）
2. **LINE プッシュ通知（タスク 23）**: `phone_reverification_required` の主要な配信チャネルは LINE Messaging API。SMS 未認証でも LINE 通知は受け取れる
3. **再認証完了後**: `phone_verified = true` になれば通知 API にアクセス可能になり、通知履歴として `phone_reverification_required` を確認できる

したがって、通知 API の `phone_verified` チェックは一律で維持する。SMS 未認証ユーザーへの情報伝達は通知 API ではなく、リダイレクト先の UI と LINE プッシュ通知で担保する。

### サービス関数（内部用、REST 公開しない）

```typescript
// src/lib/notifications/service.ts

/**
 * 単一ユーザーに通知を作成する
 * 他タスクの API Route から呼び出される
 */
export async function createNotification(params: {
  userId: string
  type: NotificationType
  title: string
  body: string
  referenceId?: string
}): Promise<void>

/**
 * 企業の全ユーザーに通知を作成する
 * 企業承認・案件承認等で使用
 */
export async function createNotificationsForCompany(params: {
  companyId: string
  type: NotificationType
  title: string
  body: string
  referenceId?: string
}): Promise<void>

/**
 * チャットルーム参加者全員に通知を作成する（送信者を除く）
 * 新着メッセージ通知で使用
 */
export async function createNotificationsForChatParticipants(params: {
  chatRoomId: string
  excludeUserId: string
  type: NotificationType
  title: string
  body: string
  referenceId?: string
}): Promise<void>
```

すべて `createAdminClient()` を使用して RLS をバイパスし INSERT する。

### 通知一覧取得（GET /api/notifications）

```
GET /api/notifications?cursor=<created_at|id>&limit=20&unreadOnly=true
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. admin client で notifications を SELECT
   - WHERE user_id = user.user_id
   - オプション: unreadOnly=true → WHERE is_read = false
   - ORDER BY created_at DESC, id DESC
   - カーソルベースページネーション（cursor = "created_at|id" 形式の複合カーソル）
   - LIMIT: min(limit, 50)（デフォルト 20、最大 50）
4. 次ページ cursor の計算（最後のレコードの "created_at|id"）
5. レスポンス: { notifications: [...], nextCursor: string | null }
```

**ページネーション方式**: カーソルベース。`created_at` + `id` の複合カーソル（`"2026-03-13T10:00:00Z|uuid"` 形式）を使用する。同一秒に複数通知が作成される可能性を考慮し、`ORDER BY created_at DESC, id DESC` で一意順序を保証する。カーソル比較は `created_at < cursorDate OR (created_at = cursorDate AND id < cursorId)` で行う。

### 未読件数取得（GET /api/notifications/unread-count）

```
GET /api/notifications/unread-count
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. admin client で COUNT
   - SELECT count(*) FROM notifications WHERE user_id = user.user_id AND is_read = false
4. レスポンス: { unreadCount: number }
```

軽量エンドポイント。バッジ表示用にクライアントがポーリングまたは Realtime サブスクリプションの補完として使用する。

### 個別既読処理（PATCH /api/notifications/[id]）

```
PATCH /api/notifications/[id]
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. UUID 形式の事前検証（不正 → 404）
4. admin client で notifications を UPDATE
   - SET is_read = true
   - WHERE id = :id AND user_id = user.user_id
   - .select() で更新結果を取得
5. 更新対象なし → 404（通知が存在しないか、他人の通知）
6. レスポンス: { notification: {...} }
```

### 一括既読処理（PATCH /api/notifications/read-all）

```
PATCH /api/notifications/read-all
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. admin client で notifications を UPDATE
   - SET is_read = true
   - WHERE user_id = user.user_id AND is_read = false
4. レスポンス: { updatedCount: number }
```

### レスポンス形式

**通知レスポンス（単一）:**

```typescript
interface NotificationResponse {
  id: string
  userId: string
  type: NotificationType
  title: string
  body: string
  referenceId: string | null
  isRead: boolean
  createdAt: string  // ISO 8601
}
```

**一覧レスポンス:**

```typescript
{
  notifications: NotificationResponse[]
  nextCursor: string | null  // null = 最終ページ
}
```

**未読件数レスポンス:**

```typescript
{
  unreadCount: number
}
```

**一括既読レスポンス:**

```typescript
{
  updatedCount: number
}
```

### 入力バリデーション

API 側のバリデーションは軽微:
- `limit`: 数値、1〜50、デフォルト 20
- `cursor`: "created_at|id" 形式の複合カーソル文字列（任意）
- `unreadOnly`: "true" / "false"（任意、デフォルト false）
- `[id]`: UUID v4 形式

サービス関数側:
- `userId`: 必須、非空文字列
- `type`: `NotificationType` に含まれること
- `title`: 必須、1〜200文字
- `body`: 必須、1〜1000文字
- `referenceId`: 任意、500文字以内

### UI コンポーネント

#### 1. 通知ベルアイコン（NotificationBell）

ヘッダーまたはナビゲーションに配置する通知アイコン。未読件数バッジを表示する。

```typescript
// src/components/notifications/NotificationBell.tsx
// - ベルアイコン + 未読バッジ（赤丸 + 件数）
// - クリック → /notifications に遷移
// - 初回マウント時に GET /api/notifications/unread-count を呼び出し
// - Supabase Realtime で notifications テーブルの INSERT を購読し、リアルタイム更新
// - 未読 0 件のときはバッジ非表示
// - 99 件超は "99+" と表示
```

#### 2. 通知一覧ページ（/notifications/page.tsx）

```typescript
// src/app/notifications/page.tsx
// - 通知一覧を表示
// - 無限スクロール（IntersectionObserver + カーソルベースページネーション）
// - 未読/全件のフィルタ切り替え
// - 「すべて既読にする」ボタン
// - 通知アイテムクリック → 既読処理 + referenceId に基づく遷移
// - 通知がない場合の空状態表示
```

#### 3. 通知アイテム（NotificationItem）

```typescript
// src/components/notifications/NotificationItem.tsx
// - 通知タイプに応じたアイコン（応募=人物、マッチング=握手、メッセージ=吹き出し等）
// - タイトル + 本文（本文は2行で省略）
// - 日時（相対表示: 「3分前」「2時間前」「昨日」）
// - 未読インジケーター（左側の青ドット）
// - クリックハンドラ（既読 + 遷移）
```

#### 4. 通知タイプ別の遷移先マッピング

```typescript
// src/lib/notifications/helpers.ts
function getNotificationLink(type: NotificationType, referenceId: string | null): string {
  // referenceId が null の場合は型別のフォールバック先に遷移
  switch (type) {
    case 'new_application':
      return referenceId ? `/projects/${referenceId}` : '/projects'
    case 'match_established':
      return '/messages'  // referenceId 不要
    case 'new_message':
      return referenceId ? `/messages/${referenceId}` : '/messages'
    case 'company_approved':
    case 'company_rejected':
    case 'anti_social_expiring':
      return '/company'  // referenceId 不要
    case 'project_approved':
    case 'project_rejected':
      return referenceId ? `/projects/${referenceId}` : '/projects'
    case 'job_posting_approved':
    case 'job_posting_rejected':
      return referenceId ? `/company/job-postings/${referenceId}` : '/company/job-postings'
    case 'phone_reverification_required':
      return '/auth/register'  // referenceId 不要
    default:
      return '/notifications'
  }
}
```

**referenceId が null のケース**: 通知作成時に referenceId が指定されなかった場合でも、安全にフォールバックするよう各タイプで null チェックを行う。referenceId を必要としないタイプ（`company_approved`, `match_established` 等）はそもそも null を想定。

### リアルタイム更新（Supabase Realtime）

クライアントサイドで `supabase.channel()` を使用して通知テーブルの INSERT および UPDATE 変更を購読する。

```typescript
// NotificationBell.tsx 内
const channel = supabase
  .channel('notifications')
  .on(
    'postgres_changes',
    {
      event: 'INSERT',
      schema: 'public',
      table: 'notifications',
      filter: `user_id=eq.${userId}`,
    },
    (payload) => {
      // 新規通知 → 未読カウントをインクリメント
      setUnreadCount(prev => prev + 1)
    }
  )
  .on(
    'postgres_changes',
    {
      event: 'UPDATE',
      schema: 'public',
      table: 'notifications',
      filter: `user_id=eq.${userId}`,
    },
    (payload) => {
      // 既読処理 → 未読カウントを再取得
      // UPDATE イベントで is_read が true に変わった場合、カウントを refetch する
      // 他端末での既読操作もここで検知される
      refetchUnreadCount()
    }
  )
  .subscribe((status) => {
    if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
      // Realtime 接続失敗 → ポーリングフォールバック開始
      startPollingFallback()
    }
  })
```

**Realtime の userId 取得元**: NotificationBell はクライアントコンポーネント。`userId` はサーバーコンポーネント（layout.tsx）から props として渡す。layout.tsx で `getCurrentUser()` を呼び出し、JWT から `user_id` を取得して NotificationBell に渡す。

RLS ポリシーにより、ユーザーは自分の通知の INSERT/UPDATE イベントのみ受信する。

### ポーリングフォールバック

Supabase Realtime が不安定な場合のフォールバック:

```typescript
// NotificationBell.tsx 内
const POLLING_INTERVAL = 60_000 // 60秒

function startPollingFallback() {
  pollingRef.current = setInterval(async () => {
    const res = await fetch('/api/notifications/unread-count')
    if (res.ok) {
      const { unreadCount } = await res.json()
      setUnreadCount(unreadCount)
    }
  }, POLLING_INTERVAL)
}

// Realtime 再接続時にポーリングを停止
function stopPollingFallback() {
  if (pollingRef.current) {
    clearInterval(pollingRef.current)
    pollingRef.current = null
  }
}
```

### 未読バッジの同期戦略

| イベント | バッジ更新方法 |
|---------|---------------|
| 新規通知（Realtime INSERT） | `setUnreadCount(prev => prev + 1)` |
| 個別既読（PATCH /[id]） | API レスポンス後に `setUnreadCount(prev => Math.max(0, prev - 1))` |
| 一括既読（PATCH /read-all） | API レスポンス後に `setUnreadCount(0)` |
| 他端末で既読（Realtime UPDATE） | `refetchUnreadCount()` で GET /api/notifications/unread-count を再取得 |
| Realtime 接続断 | ポーリングフォールバック（60秒間隔で再取得） |
| ページフォーカス復帰 | `document.addEventListener('visibilitychange')` で再取得 |

**NotificationList との連携**: 通知一覧ページでの既読操作後、NotificationBell のカウントを同期するため、`useContext` または URL パラメータ経由のイベント通知パターンを使用する。最もシンプルな方法として、既読 API 呼び出し後に `window.dispatchEvent(new CustomEvent('notification-read'))` を発火し、NotificationBell 側でリッスンする。

### 通知タイプ別のタイトル・本文テンプレート

サービス関数の呼び出し元（各タスクの API Route）がタイトルと本文を指定する方針とする。
ただし、参考のためテンプレートを定義する:

```typescript
// src/lib/notifications/templates.ts
export const NOTIFICATION_TEMPLATES: Record<NotificationType, {
  title: string
  bodyTemplate: string  // {companyName} 等のプレースホルダ含む
}> = {
  new_application: {
    title: '新しい応募があります',
    bodyTemplate: '{companyName} が案件「{projectTitle}」に応募しました',
  },
  match_established: {
    title: 'マッチングが成立しました',
    bodyTemplate: '案件「{projectTitle}」でマッチングが成立しました',
  },
  new_message: {
    title: '新着メッセージ',
    bodyTemplate: '{senderName} からメッセージが届きました',
  },
  company_approved: {
    title: '企業登録が承認されました',
    bodyTemplate: 'おめでとうございます！企業の本登録が完了しました。全機能をご利用いただけます',
  },
  company_rejected: {
    title: '企業登録が差し戻されました',
    bodyTemplate: '企業登録の審査結果をご確認ください: {reason}',
  },
  project_approved: {
    title: '案件が公開されました',
    bodyTemplate: '案件「{projectTitle}」が承認され、公開されました',
  },
  project_rejected: {
    title: '案件が差し戻されました',
    bodyTemplate: '案件「{projectTitle}」の審査結果をご確認ください: {reason}',
  },
  job_posting_approved: {
    title: '求人掲載が承認されました',
    bodyTemplate: '求人「{jobTitle}」が承認され、公開されました',
  },
  job_posting_rejected: {
    title: '求人掲載が差し戻されました',
    bodyTemplate: '求人「{jobTitle}」の審査結果をご確認ください: {reason}',
  },
  anti_social_expiring: {
    title: '反社チェックの有効期限が近づいています',
    bodyTemplate: '反社チェックの有効期限が {daysLeft} 日後に切れます。更新をお願いします',
  },
  phone_reverification_required: {
    title: '電話番号の再認証が必要です',
    bodyTemplate: '電話番号が変更されました。新しい番号でSMS認証を行ってください',
  },
}
```

テンプレートはあくまで参考用のヘルパーであり、呼び出し元が直接 title/body を渡すことも可能。

---

## 影響範囲

### 新規作成ファイル

| ファイル | 目的 |
|---------|------|
| `src/lib/notifications/service.ts` | 通知作成サービス関数（createNotification, createNotificationsForCompany, createNotificationsForChatParticipants） |
| `src/lib/notifications/helpers.ts` | DB行→レスポンス変換 + UUID検証 + 遷移先マッピング + 相対日時フォーマット |
| `src/lib/notifications/templates.ts` | 通知タイプ別タイトル・本文テンプレート |
| `src/app/api/notifications/route.ts` | GET /api/notifications（一覧取得） |
| `src/app/api/notifications/unread-count/route.ts` | GET /api/notifications/unread-count（未読件数） |
| `src/app/api/notifications/[id]/route.ts` | PATCH /api/notifications/[id]（個別既読） |
| `src/app/api/notifications/read-all/route.ts` | PATCH /api/notifications/read-all（一括既読） |
| `src/app/notifications/page.tsx` | 通知一覧ページ |
| `src/components/notifications/NotificationBell.tsx` | ベルアイコン + 未読バッジ |
| `src/components/notifications/NotificationItem.tsx` | 通知アイテムコンポーネント |
| `src/components/notifications/NotificationList.tsx` | 通知一覧コンポーネント（無限スクロール） |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/app/layout.tsx` | NotificationBell をヘッダーに追加（認証済みユーザーのみ表示） |

### テストファイル（新規作成）

| ファイル | 内容 |
|---------|------|
| `src/__tests__/unit/notifications/helpers.test.ts` | ヘルパー関数の単体テスト |
| `src/__tests__/unit/notifications/service.test.ts` | サービス関数の単体テスト（Supabase モック） |
| `src/__tests__/integration/notifications/api.test.ts` | 通知 API の統合テスト |

---

## 実装ステップ

### Step 1: ヘルパー関数・テンプレート

`src/lib/notifications/helpers.ts`:
- `notificationRowToResponse(row)` — snake_case → camelCase 変換
- `isValidUUID(id: string)` — UUID v4 形式検証（既存の `src/lib/projects/helpers.ts` からインポートまたは共通化）
- `getNotificationLink(type, referenceId)` — 通知タイプ別の遷移先 URL
- `formatRelativeTime(date: Date)` — 相対日時表示

`src/lib/notifications/templates.ts`:
- `NOTIFICATION_TEMPLATES` — 全 NotificationType のタイトル・本文テンプレート

**検証**: 型チェック通過。ヘルパーの単体テスト作成・通過。

**コミット可能ポイント**: Step 1 完了後

### Step 2: 通知作成サービス関数

`src/lib/notifications/service.ts`:

```typescript
import { createAdminClient } from '@/lib/supabase/admin'
import type { NotificationType } from '@/types/domain'

export async function createNotification(params: {
  userId: string
  type: NotificationType
  title: string
  body: string
  referenceId?: string
}): Promise<void> {
  const supabase = createAdminClient()
  const { error } = await supabase
    .from('notifications')
    .insert({
      user_id: params.userId,
      type: params.type,
      title: params.title,
      body: params.body,
      reference_id: params.referenceId ?? null,
    })

  if (error) {
    console.error('Failed to create notification:', error, { userId: params.userId, type: params.type })
    // 通知作成失敗は業務フローをブロックしない（fire-and-forget）
    // ただしエラーログは残す
  }
}

export async function createNotificationsForCompany(params: {
  companyId: string
  type: NotificationType
  title: string
  body: string
  referenceId?: string
}): Promise<void> {
  const supabase = createAdminClient()

  // 企業に所属する全ユーザーの user_id を取得
  const { data: users, error: usersError } = await supabase
    .from('users')
    .select('id')
    .eq('company_id', params.companyId)

  if (usersError || !users || users.length === 0) {
    console.error('Failed to fetch company users for notification:', usersError, { companyId: params.companyId })
    return
  }

  // 全ユーザーに一括 INSERT
  const rows = users.map(u => ({
    user_id: u.id,
    type: params.type,
    title: params.title,
    body: params.body,
    reference_id: params.referenceId ?? null,
  }))

  const { error } = await supabase
    .from('notifications')
    .insert(rows)

  if (error) {
    console.error('Failed to create company notifications:', error, { companyId: params.companyId, type: params.type })
  }
}

export async function createNotificationsForChatParticipants(params: {
  chatRoomId: string
  excludeUserId: string
  type: NotificationType
  title: string
  body: string
  referenceId?: string
}): Promise<void> {
  const supabase = createAdminClient()

  // チャットルームの参加者を取得
  const { data: chatRoom, error: chatError } = await supabase
    .from('chat_rooms')
    .select('participant_user_ids')
    .eq('id', params.chatRoomId)
    .single()

  if (chatError || !chatRoom) {
    console.error('Failed to fetch chat room for notification:', chatError, { chatRoomId: params.chatRoomId })
    return
  }

  // 送信者を除外
  const recipientIds = (chatRoom.participant_user_ids as string[])
    .filter(id => id !== params.excludeUserId)

  if (recipientIds.length === 0) return

  const rows = recipientIds.map(userId => ({
    user_id: userId,
    type: params.type,
    title: params.title,
    body: params.body,
    reference_id: params.referenceId ?? null,
  }))

  const { error } = await supabase
    .from('notifications')
    .insert(rows)

  if (error) {
    console.error('Failed to create chat notifications:', error, { chatRoomId: params.chatRoomId, type: params.type })
  }
}
```

**設計判断**: 通知作成はエラー時に例外を投げず、ログを残して静かに失敗する（fire-and-forget）。理由: 通知の失敗が元の業務操作（応募・承認等）をブロックすべきではない。

**検証**: サービス関数の単体テスト作成・通過。

**コミット可能ポイント**: Step 2 完了後

### Step 3: 通知 API エンドポイント（GET 系）

`src/app/api/notifications/route.ts` — GET /api/notifications:

```typescript
export async function GET(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }

  const { searchParams } = request.nextUrl
  const limitParam = parseInt(searchParams.get('limit') ?? '20', 10)
  const limit = Math.min(Math.max(isNaN(limitParam) ? 20 : limitParam, 1), 50)
  const cursor = searchParams.get('cursor')  // "created_at|id" 形式
  const unreadOnly = searchParams.get('unreadOnly') === 'true'

  const supabase = createAdminClient()
  let query = supabase
    .from('notifications')
    .select('*')
    .eq('user_id', user.user_id)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit + 1)  // 次ページの有無を判定

  if (unreadOnly) {
    query = query.eq('is_read', false)
  }

  if (cursor) {
    // カーソル: "created_at|id"
    const [cursorDate, cursorId] = cursor.split('|')
    if (cursorDate && cursorId) {
      // created_at が同じ場合は id で比較
      query = query.or(`created_at.lt.${cursorDate},and(created_at.eq.${cursorDate},id.lt.${cursorId})`)
    }
  }

  const { data: notifications, error } = await query

  if (error) {
    console.error('Notifications fetch failed:', error)
    return NextResponse.json({ error: 'Failed to fetch notifications' }, { status: 500 })
  }

  const hasMore = (notifications?.length ?? 0) > limit
  const items = (notifications ?? []).slice(0, limit)
  const lastItem = items[items.length - 1]
  const nextCursor = hasMore && lastItem
    ? `${lastItem.created_at}|${lastItem.id}`
    : null

  return NextResponse.json({
    notifications: items.map(notificationRowToResponse),
    nextCursor,
  })
}
```

`src/app/api/notifications/unread-count/route.ts` — GET /api/notifications/unread-count:

```typescript
export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }

  const supabase = createAdminClient()
  const { count, error } = await supabase
    .from('notifications')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', user.user_id)
    .eq('is_read', false)

  if (error) {
    console.error('Unread count fetch failed:', error)
    return NextResponse.json({ error: 'Failed to fetch unread count' }, { status: 500 })
  }

  return NextResponse.json({ unreadCount: count ?? 0 })
}
```

**検証**: 手動テスト + 統合テスト。

**コミット可能ポイント**: Step 3 完了後

### Step 4: 通知 API エンドポイント（PATCH 系）

`src/app/api/notifications/[id]/route.ts` — PATCH /api/notifications/[id]:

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
  if (!isValidUUID(id)) {
    return NextResponse.json({ error: 'Notification not found' }, { status: 404 })
  }

  const supabase = createAdminClient()
  const { data: notification, error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', id)
    .eq('user_id', user.user_id)  // 自分の通知のみ
    .select()
    .single()

  if (error || !notification) {
    return NextResponse.json({ error: 'Notification not found' }, { status: 404 })
  }

  return NextResponse.json({ notification: notificationRowToResponse(notification) })
}
```

`src/app/api/notifications/read-all/route.ts` — PATCH /api/notifications/read-all:

```typescript
export async function PATCH() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }

  const supabase = createAdminClient()

  // 未読件数を先に取得（updatedCount として返すため）
  const { count: beforeCount } = await supabase
    .from('notifications')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', user.user_id)
    .eq('is_read', false)

  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', user.user_id)
    .eq('is_read', false)

  if (error) {
    console.error('Read-all failed:', error)
    return NextResponse.json({ error: 'Failed to mark notifications as read' }, { status: 500 })
  }

  return NextResponse.json({ updatedCount: beforeCount ?? 0 })
}
```

**検証**: 手動テスト + 統合テスト。

**コミット可能ポイント**: Step 4 完了後 `feat: implement notification API endpoints`

### Step 5: UI コンポーネント（NotificationBell）

`src/components/notifications/NotificationBell.tsx`:
- クライアントコンポーネント（`'use client'`）
- props: `userId: string`（layout.tsx のサーバーコンポーネントから渡す）
- マウント時に `GET /api/notifications/unread-count` を呼び出し
- Supabase Realtime で `notifications` テーブルの INSERT + UPDATE を購読
- INSERT → `setUnreadCount(prev => prev + 1)`
- UPDATE（is_read 変更）→ `refetchUnreadCount()` で未読数を再取得
- Realtime 接続エラー時はポーリングフォールバック（60秒間隔）を開始
- `visibilitychange` イベントでページフォーカス復帰時に未読数を再取得
- `notification-read` カスタムイベントをリッスンし、NotificationList での既読操作を反映
- 未読件数をステートで管理
- ベルアイコン（SVG）+ 赤バッジ（件数表示）
- クリック → `router.push('/notifications')`
- 99件超は "99+" 表示
- 未読 0 件はバッジ非表示

**Supabase Realtime の設定:**
- ブラウザクライアント（`createClient()` from `@/lib/supabase/client`）を使用
- RLS により自分の通知の INSERT/UPDATE のみ受信される
- コンポーネントのアンマウント時に `.unsubscribe()` + ポーリング停止でクリーンアップ

**userId の取得方法:**
- layout.tsx（サーバーコンポーネント）で `getCurrentUser()` を呼び出し
- 認証済みの場合のみ `<NotificationBell userId={user.user_id} />` をレンダリング

### Step 6: UI コンポーネント（NotificationItem + NotificationList）

`src/components/notifications/NotificationItem.tsx`:
- 通知タイプ別アイコン
- タイトル + 本文（2行省略 `line-clamp-2`）
- 相対日時表示（`formatRelativeTime`）
- 未読インジケーター（左側の青ドット）
- クリック → PATCH で既読 + `getNotificationLink()` で遷移

`src/components/notifications/NotificationList.tsx`:
- 通知一覧表示
- 無限スクロール（IntersectionObserver）
- ローディングスピナー
- 空状態表示（「通知はありません」）

### Step 7: 通知一覧ページ + レイアウト統合

`src/app/notifications/page.tsx`:
- NotificationList を使用
- 未読/全件フィルタタブ
- 「すべて既読にする」ボタン → PATCH /api/notifications/read-all
- ページタイトル（`<title>通知 | 建設円陣</title>`）

`src/app/layout.tsx` を更新:
- 認証済みユーザーの場合のみ NotificationBell を表示
- ヘッダーコンポーネントの適切な位置に配置

**コミット可能ポイント**: Step 5-7 完了後 `feat: implement notification UI components and page`

### Step 8: 統合テスト

`src/__tests__/integration/notifications/api.test.ts`:

| テスト | 検証内容 |
|--------|---------|
| GET /api/notifications: 正常系 | 自分の通知一覧が created_at DESC で返る |
| GET /api/notifications: ページネーション | limit + cursor による次ページ取得 |
| GET /api/notifications: unreadOnly | 未読のみフィルタ |
| GET /api/notifications: 未認証 | 401 Unauthorized |
| GET /api/notifications: SMS未認証 | 403 Forbidden |
| GET /api/notifications: 通知なし | 空配列 + nextCursor=null |
| GET /api/notifications/unread-count: 正常系 | 未読件数が正しく返る |
| GET /api/notifications/unread-count: 全既読 | unreadCount=0 |
| PATCH /api/notifications/[id]: 正常系 | is_read=true に更新 |
| PATCH /api/notifications/[id]: 他人の通知 | 404 Not Found |
| PATCH /api/notifications/[id]: 存在しない通知 | 404 Not Found |
| PATCH /api/notifications/[id]: 不正UUID | 404 Not Found |
| PATCH /api/notifications/read-all: 正常系 | 全未読通知が既読に |
| PATCH /api/notifications/read-all: 未読なし | updatedCount=0 |
| サービス: createNotification | DB に通知レコード作成 |
| サービス: createNotificationsForCompany | 企業全ユーザーに通知作成 |

**コミット可能ポイント**: `test: add notification API integration tests`

### Step 9: 最終検証

```bash
npm run lint         # lint エラーなし
npm run type-check   # 型エラーなし
npm test             # 全テスト通過
npm run build        # ビルド成功
```

**最終コミット**: `feat: implement in-app notification system`

---

## エラーハンドリング

| エラーケース | HTTP ステータス | 対応 |
|-------------|----------------|------|
| 未認証 | 401 Unauthorized | `getCurrentUser()` が null |
| SMS 未認証 | 403 Forbidden | `phone_verified = false` |
| 通知が見つからない | 404 Not Found | DB で見つからない or 他人の通知 |
| UUID 形式不正 | 404 Not Found | `isValidUUID()` で事前検証 |
| DB エラー | 500 Internal Server Error | ログ出力 |
| 通知作成失敗（サービス関数） | ログ出力のみ | 業務フローをブロックしない |

---

## セキュリティ考慮事項

1. **認証**: 全 API エンドポイントで JWT 検証 + `phone_verified` チェック
2. **認可**: RLS ポリシーにより `user_id` が自分の通知のみにアクセス制限。API 側でも `eq('user_id', user.user_id)` で二重チェック
3. **INSERT 制限**: RLS に INSERT ポリシーなし → `createAdminClient()`（service_role）でのみ作成可能。ユーザーが自分で通知を作成することは不可能
4. **Realtime セキュリティ**: Supabase Realtime は RLS を尊重するため、他人の通知 INSERT イベントは受信されない
5. **ページネーション上限**: limit は最大 50 に制限（DoS 防止）
6. **入力バリデーション**: サービス関数の title/body に文字数制限

---

## テスト計画

### 単体テスト（Vitest）

| テスト | 検証内容 |
|--------|---------|
| notificationRowToResponse | snake_case → camelCase 変換の正確性 |
| getNotificationLink | 全 NotificationType に対する遷移先 URL |
| formatRelativeTime | 相対日時表示（秒・分・時間・日・週・月） |
| NOTIFICATION_TEMPLATES | 全 NotificationType にテンプレートが定義されていること |

### 統合テスト（Vitest + Supabase ローカル）

Step 8 の表を参照。

### 手動検証（開発環境）

1. サービス関数で通知を作成し、GET /api/notifications で取得できることを確認
2. PATCH /api/notifications/[id] で既読になることを確認
3. PATCH /api/notifications/read-all で全未読が既読になることを確認
4. GET /api/notifications/unread-count が正しい件数を返すことを確認
5. /notifications ページで通知一覧が表示されることを確認
6. NotificationBell が未読件数を表示し、新規通知でリアルタイム更新されることを確認
7. 通知クリックで適切な遷移先に移動することを確認

---

## リスクとロールバック

| リスク | 軽減策 |
|--------|--------|
| Supabase Realtime の接続不安定 | フォールバック: 60秒間隔のポーリングを併用。Realtime 接続が切れた場合に自動で GET /api/notifications/unread-count にフォールバック |
| 大量通知による DB 負荷 | `idx_notifications_user_id_is_read` インデックス作成済み。一覧取得はカーソルベースページネーションで制限 |
| 通知作成の失敗がサイレント | エラーログを出力し、監視で検知する。業務フローのブロックよりも、通知欠損のほうがリスクが低い |
| カーソルベースページネーションの同一秒問題 | `created_at` + `id` の複合カーソルで一意性を担保 |

**ロールバック**: 個別コミットのため `git revert` で戻せる。新規マイグレーションは不要。

---

## 見送った案

### 案 A: POST /api/notifications を公開 API として公開する

通知は常にサーバーサイドの業務ロジック（応募承認等）に伴い生成されるため、ユーザーが直接通知を作成できる API は不要。内部サービス関数として提供する。

### 案 B: WebSocket / SSE で通知を配信する

Supabase Realtime（内部的には WebSocket）が既に利用可能なため、独自の WebSocket/SSE 実装は不要。Supabase のインフラを活用する。

### 案 C: 通知の削除機能

Requirement 9 には通知の削除に関する記述がないため、スコープ外。必要になった場合は別タスクで対応する。

### 案 D: 通知のグルーピング（例: 「5件の新着メッセージ」）

初期実装では個別通知として表示する。UX 改善として将来的に検討可能だが、MVP では不要。

---

## 未決事項

なし。

---

## Codex レビュー結果（2026-03-13）

### 初回レビュー: NEEDS WORK

**指摘事項と対応:**

| # | 指摘 | 対応 |
|---|------|------|
| 1 | `phone_reverification_required` を受け取る SMS 未認証ユーザーが通知 API にアクセスできない矛盾 | 認証・認可パターンセクションに「phone_reverification_required と SMS 未認証ユーザーの矛盾解決」を追加。ミドルウェアのリダイレクト + LINE プッシュ通知（タスク 23）で代替。通知 API の phone_verified チェックは一律維持 |
| 2 | Realtime が INSERT のみで UPDATE を扱っておらず、既読時のバッジ減算・他端末同期がない | Realtime セクションに UPDATE イベント購読を追加。「未読バッジの同期戦略」テーブルを追加し、全パターン（個別既読・一括既読・他端末既読・接続断・フォーカス復帰）を明文化 |
| 3 | ポーリングフォールバック（60秒）の実装手順がステップに存在しない | 「ポーリングフォールバック」セクションを追加。Step 5 にポーリング実装を明記 |
| 4 | カーソル仕様が `created_at` 単独と `"created_at\|id"` で不一致 | 通知一覧取得セクションのカーソル仕様を `"created_at\|id"` 複合カーソルに統一。入力バリデーションセクションも修正 |
| 5 | NotificationBell の Realtime フィルタに使う userId の取得元が不明 | Step 5 に userId の取得方法を追加: layout.tsx（サーバーコンポーネント）から props として渡す |
| 6 | `referenceId` が null の通知タイプで遷移リンクが成立しないケース | `getNotificationLink` に referenceId null 時のフォールバック先を追加。各タイプで null チェックを実装 |
| 7 | 既読処理直後にベルの未読数が残る（stale state）問題 | 「未読バッジの同期戦略」テーブルで対応。個別既読後は `prev - 1`、一括既読後は `0`、NotificationList との連携は `CustomEvent('notification-read')` で通知 |

---

## 実装 PR

_（実装後に記載）_
