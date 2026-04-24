# Task 21: メッセージ機能実装 Plan

## 背景 / 目的

建設業界B2Bマッチングプラットフォーム「エンジン」のメッセージ機能を実装する。
マッチング成立（応募承認）後、企業間でチャット形式のメッセージのやり取りを可能にする。
同企業の関係ユーザーがグループチャットとして参加でき、テキスト・画像・ファイル添付・未読管理・リアルタイム通信を提供する。

## 非ゴール（今回やらないこと）

- チャットルーム作成ロジック（Task 20: マッチング成立時に作成済み）
- LINE通知・プッシュ通知（Task 22, 23で実装）
- メッセージの編集・削除（messagesテーブルにUPDATE/DELETE RLSなし、設計上read-only）
- 運営管理画面でのチャット監視
- メッセージ検索機能
- タイピングインジケータ

## 関連する過去plan

- `docs/plans/2026-03-12_phase1-foundation.md` — DBスキーマ、RLS、Supabaseクライアント、ストレージバケット
- `docs/plans/2026-03-12_line-login.md` — JWT/セッション管理、カスタム認証
- `docs/plans/2026-03-13_task8-company-crud-api.md` — APIパターン（getCurrentUser、createAdminClient、snake-to-camelヘルパー）
- `docs/plans/2026-03-13_task15-project-crud-api.md` — APIルートパターン、バリデーション、UUIDチェック

## 前提条件・制約

### 既存インフラ（実装済み）

| リソース | ステータス | ファイル |
|---------|-----------|---------|
| chat_roomsテーブル | 実装済み | `supabase/migrations/20260312000007_create_chat_rooms.sql` |
| messagesテーブル | 実装済み | `supabase/migrations/20260312000008_create_messages.sql` |
| notificationsテーブル | 実装済み | `supabase/migrations/20260312000009_create_notifications.sql` |
| chat_rooms RLS (SELECT) | 実装済み | `supabase/migrations/20260312000015_create_rls_policies.sql` |
| messages RLS (SELECT, INSERT) | 実装済み | 同上 |
| messagesストレージバケット | 実装済み | `supabase/migrations/20260312000016_create_storage_buckets.sql` |
| ストレージRLS (CRUD) | 実装済み | 同上 |
| ストレージヘルパー | 実装済み | `src/lib/supabase/storage.ts` |
| DB/ドメイン型定義 | 実装済み | `src/types/database.ts`, `src/types/domain.ts` |
| Supabaseクライアント群 | 実装済み | `src/lib/supabase/{client,server,admin}.ts` |
| 認証ミドルウェア | 実装済み | `src/middleware.ts`（`/messages`保護済み） |
| JWT/セッション管理 | 実装済み | `src/lib/auth/{jwt,session}.ts` |
| メッセージ用インデックス | 実装済み | `idx_messages_chat_room_id` |
| Supabase Realtime | config有効 | `supabase/config.toml` |

### 技術的制約

- **カスタムJWT認証**: LINE OAuth経由のカスタムJWT（Supabase Authではない）。`requesting_user_id()`はSupabase Auth JWTの`request.jwt.claims`から読み取る
- **messages UPDATE RLSなし**: `read_by_user_ids`更新はadminクライアント（service_role）経由のみ
- **chat_rooms UPDATE RLSなし**: `participant_user_ids`管理もadminクライアント経由のみ
- **ストレージRLS**: `requesting_user_id()`依存のため、ブラウザからの直接アップロードは不可。サーバー経由で処理

---

## 設計方針

### 1. リアルタイム通信: Supabase Realtime Broadcast（採用）

#### 課題

Supabase Realtimeの`postgres_changes`はSupabase Auth JWTによるRLS評価が必要。本アプリはカスタムJWT（LINE OAuth）を使用しているため、ブラウザクライアントからの`postgres_changes`サブスクリプションではRLS認証が機能しない。

#### 検討した選択肢

| 選択肢 | 判定 | 理由 |
|--------|------|------|
| A. サーバーサイドポーリング（3-5秒） | 見送り | 遅延あり、帯域浪費 |
| **B. Supabase Realtime Broadcast** | **採用** | RLS不要、anon keyで動作、API層で認可制御 |
| C. カスタムJWT→Supabase JWT変換 | 見送り | JWT秘密鍵共有、セキュリティリスク、複雑性 |
| D. 独自WebSocketサーバー | 見送り | インフラ追加の複雑性 |

#### Broadcast方式の仕組み

1. メッセージ送信APIで認可チェック（参加者か確認）後にDB INSERT
2. サーバーがBroadcastチャンネル`chat:{chatRoomId}`にイベント送信
3. ブラウザはanon keyでBroadcastチャンネルを購読（RLS不要）
4. ブラウザがイベント受信 → API経由で完全なメッセージを取得

#### セキュリティ対策

- チャットルームIDはUUID（128bit エントロピー）→ チャンネル名の推測は不可能
- **Broadcastイベントにはメッセージ本文を含めない**。ペイロードは`messageId`, `chatRoomId`, `createdAt`のみに限定。本文・添付ファイル情報は必ず認証済みAPI経由で取得する（チャンネル盗聴時のデータ漏洩防止）
- 30秒ポーリングでフォールバック（Broadcast接続断時の補完）

### 2. ファイルアップロード: サーバー経由（採用）

ストレージRLSが`requesting_user_id()`に依存するため、ブラウザからの直接アップロードは不可。
メッセージ送信APIにFormDataでファイルを含めてサーバーサイドでアップロードする。

- adminクライアント（service_role）でストレージにアップロード
- パス: `{chatRoomId}/{messageId}/{sanitizedFilename}`
- **ファイル名サニタイズ**: パストラバーサル防止（`../`除去）、制御文字除去、ファイル名をUUID化してオリジナル名はメタデータとして保持。例: `{uuid}.{ext}`
- **許容MIME/拡張子**: `image/jpeg`(.jpg/.jpeg), `image/png`(.png), `application/pdf`(.pdf) — ストレージバケット設定と一致
- **サーバー側バリデーション**: Content-Typeヘッダとファイルマジックバイトの両方を検証
- 閲覧時: 署名付きURL（1時間有効）を生成して返却

### 3. 未読管理: read_by_user_ids配列 + タイムスタンプベース一括既読

`messages.read_by_user_ids` (UUID配列)に既読ユーザーIDを追加する方式。

- 未読数: `NOT (userId = ANY(read_by_user_ids))`のCOUNTで算出
- **未読カウント対象**: ユーザーが参加者として追加された時点以降のメッセージのみ。参加前のメッセージは未読にカウントしない。実装方法: チャットルーム参加時のタイムスタンプを記録し、`created_at >= joined_at`でフィルタ
- 一括既読: タイムスタンプベースで効率的にバッチ更新
- B2Bチャットは参加者2-10名程度 → 配列サイズは問題なし
- **並行更新の安全性**: PostgreSQLの`array_append`はトランザクション内で原子的。`NOT ($userId = ANY(read_by_user_ids))`の条件により冪等性を保証

### 4. 企業メンバーの参加方式（Requirement 8-2対応）

Requirement 8-2: 「同じ企業の関係ユーザーがチャットを閲覧・参加できる」

**採用方式: 明示的追加制（管理者 or 既存参加者による追加）**

- マッチング成立時に、応募時に指定されたユーザー（`assigned_user_ids`）を自動的に`participant_user_ids`に追加
- 同企業の他メンバーは、チャットルーム内の参加者管理UIから手動で追加
- **参加者追加の権限**: 同企業のadminロールのユーザー、または既にチャットに参加しているユーザーが追加可能
- 自動全員追加は採用しない（大企業の場合、不要なメンバーまで参加してしまうため）

**DBスキーマ変更: participant_joined_at の追加**

未読カウントで参加前メッセージを除外するため、参加時刻の記録が必要。
`participant_user_ids` (UUID配列) に加えて、参加時刻を記録する方法:

```sql
-- 新規テーブル: チャットルーム参加者のjoin時刻を記録
CREATE TABLE chat_room_participants (
  chat_room_id UUID NOT NULL REFERENCES chat_rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (chat_room_id, user_id)
);
CREATE INDEX idx_chat_room_participants_user ON chat_room_participants(user_id);
```

※ `chat_rooms.participant_user_ids` 配列は互換性のためそのまま維持（RLS参照）。
`chat_room_participants`テーブルはjoin時刻の記録と未読フィルタに使用。
参加者追加/削除時は両方を同期更新する。

---

## API設計

### チャットルーム系

| メソッド | パス | 用途 |
|---------|------|------|
| GET | `/api/chat-rooms` | ユーザーの参加チャットルーム一覧 |
| GET | `/api/chat-rooms/[id]` | チャットルーム詳細（参加者情報含む） |
| POST | `/api/chat-rooms/[id]/participants` | 企業メンバーをチャットに追加 |
| DELETE | `/api/chat-rooms/[id]/participants/[userId]` | チャットからメンバーを除外 |

### メッセージ系

| メソッド | パス | 用途 |
|---------|------|------|
| GET | `/api/chat-rooms/[id]/messages` | メッセージ一覧（カーソルページネーション） |
| POST | `/api/chat-rooms/[id]/messages` | メッセージ送信（ファイル添付可） |
| POST | `/api/chat-rooms/[id]/messages/read` | メッセージ既読処理 |

### 未読カウント

| メソッド | パス | 用途 |
|---------|------|------|
| GET | `/api/chat-rooms/unread-count` | 全チャットルーム合計の未読数 |

### API詳細

#### GET /api/chat-rooms

```typescript
// Response 200
{
  chatRooms: [{
    id: string
    projectId: string
    projectTitle: string         // JOIN projects
    companyIds: string[]
    companyNames: string[]       // JOIN companies
    participantUserIds: string[]
    lastMessage: {               // サブクエリ: 最新メッセージ
      content: string
      senderUserId: string
      senderDisplayName: string
      createdAt: string
      hasAttachment: boolean
    } | null
    unreadCount: number          // NOT IN read_by_user_ids のCOUNT
    createdAt: string
  }]
}
```

- ソート: lastMessage.createdAt DESC（最新メッセージのあるルームが上）

#### GET /api/chat-rooms/[id]

```typescript
// Response 200
{
  chatRoom: {
    id: string
    projectId: string
    projectTitle: string
    companyIds: string[]
    companies: [{ id: string, name: string, logoUrl: string | null }]
    participants: [{
      id: string, displayName: string, avatarUrl: string | null,
      companyId: string, companyName: string
    }]
    createdAt: string
  }
}
```

- 参加者チェック: `user_id = ANY(participant_user_ids)`、否なら403

#### GET /api/chat-rooms/[id]/messages

```typescript
// Query params: before?: ISO8601, limit?: number (default 30, max 100)
// Response 200
{
  messages: [{
    id: string
    chatRoomId: string
    senderUserId: string
    senderDisplayName: string
    senderAvatarUrl: string | null
    senderCompanyId: string
    senderCompanyName: string
    content: string
    attachmentUrls: string[]    // 署名付きURL（1時間有効）
    readByUserIds: string[]
    createdAt: string
  }],
  hasMore: boolean
}
```

- **カーソルベースページネーション（安定化）**: `(created_at, id) < (cursor_created_at, cursor_id) ORDER BY created_at DESC, id DESC LIMIT limit+1`
- 同一タイムスタンプのメッセージ重複/欠落を防ぐため、カーソルは`(created_at, id)`の複合キーを使用
- Query params: `before_timestamp` + `before_id` （または `cursor` としてエンコード）

#### POST /api/chat-rooms/[id]/messages

```typescript
// Request: multipart/form-data (ファイル添付時) または JSON (テキストのみ)
// content: string (添付ファイルありの場合は空文字列を許容、テキストのみの場合は1-5000文字必須)
// attachments?: File[] (最大5ファイル、各8MB以下、jpeg/png/pdf)

// Response 201
{
  message: {
    id: string
    chatRoomId: string
    senderUserId: string
    content: string
    attachmentUrls: string[]
    readByUserIds: string[]
    createdAt: string
  }
}
```

**バリデーションルール**:
- テキストのみ送信: `content`は1文字以上5000文字以下が必須
- ファイル添付あり送信: `content`は空文字列を許容（画像のみ送信のユースケース）
- `content`も`attachments`も両方空は不可（400エラー）

処理フロー:
1. 認証チェック（getCurrentUser, phone_verified, company_id）
2. 参加者チェック
3. コンテンツ・添付ファイルバリデーション（上記ルール）
4. ファイルがある場合:
   a. UUID生成（メッセージID）
   b. 各ファイルのサイズ・MIMEバリデーション（マジックバイト検証含む）
   c. ファイル名をUUID化してサニタイズ（例: `{uuid}.jpg`）
   d. ストレージアップロード（パス: `{chatRoomId}/{messageId}/{sanitizedFilename}`）
   e. パス収集
   f. **アップロード失敗時**: 既にアップロード済みのファイルをストレージから削除してからエラー返却
5. messages INSERT（read_by_user_ids に送信者自身を含む）
6. Supabase Realtime Broadcastでイベント送信（messageId, chatRoomId, createdAtのみ）
7. 他の参加者にnotificationレコード作成（type: 'new_message'）
8. 201レスポンス返却

#### POST /api/chat-rooms/[id]/messages/read

```typescript
// Request
{ beforeTimestamp: string }  // ISO 8601

// Response 200
{ updatedCount: number }
```

```sql
UPDATE messages
SET read_by_user_ids = array_append(read_by_user_ids, $userId)
WHERE chat_room_id = $chatRoomId
  AND created_at <= $beforeTimestamp
  AND NOT ($userId = ANY(read_by_user_ids))
```

#### POST /api/chat-rooms/[id]/participants

```typescript
// Request
{ userId: string }

// バリデーション:
// - 呼び出し者がチャットルーム参加者であること
// - 呼び出し者がadminロール、または対象ユーザーと同企業であること
// - 対象ユーザーがchat_room.company_idsのいずれかの企業に所属していること
// - 対象ユーザーがまだparticipant_user_idsに含まれていないこと

// Response 200
{ participantUserIds: string[] }
```

**同期処理**: `chat_rooms.participant_user_ids`へのarray_appendと`chat_room_participants`テーブルへのINSERTを同一トランザクションで実行

#### DELETE /api/chat-rooms/[id]/participants/[userId]

```typescript
// バリデーション:
// - 呼び出し者がチャットルーム参加者であること
// - 呼び出し者がadminロール、または対象ユーザーと同企業であること
// - 対象ユーザーがparticipant_user_idsに含まれていること
// - 企業の最後のメンバーを除外しないこと

// Response 200
{ participantUserIds: string[] }
```

**同期処理**: `chat_rooms.participant_user_ids`からのarray_removeと`chat_room_participants`テーブルからのDELETEを同一トランザクションで実行。除外されたユーザーはRLSにより以降のメッセージ閲覧不可（既存メッセージも閲覧不可）

---

## DBマイグレーション

### 新規追加1: メッセージページネーション用複合インデックス

```sql
-- ファイル: supabase/migrations/YYYYMMDD_add_messages_composite_index.sql
CREATE INDEX idx_messages_chat_room_created_at_id
ON messages(chat_room_id, created_at DESC, id DESC);
```

既存の`idx_messages_chat_room_id`はroom絞り込みのみ。
安定したカーソルページネーション（`(created_at, id)`複合キー）の最適化に`(chat_room_id, created_at DESC, id DESC)`の複合インデックスが必要。

### 新規追加2: チャットルーム参加者テーブル

```sql
-- ファイル: supabase/migrations/YYYYMMDD_create_chat_room_participants.sql
CREATE TABLE chat_room_participants (
  chat_room_id UUID NOT NULL REFERENCES chat_rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (chat_room_id, user_id)
);
CREATE INDEX idx_chat_room_participants_user ON chat_room_participants(user_id);

-- RLSは不要（adminクライアント経由でのみ操作）
ALTER TABLE chat_room_participants ENABLE ROW LEVEL SECURITY;
```

目的: 参加時刻を記録し、未読カウントで参加前メッセージを除外するため。
`chat_rooms.participant_user_ids`配列はRLS用にそのまま維持し、両方を同期更新する。

### UPDATE RLSについて

messages/chat_rooms/chat_room_participantsにUPDATE RLSポリシーは追加しない。
全DB操作はadminクライアント（service_role）経由でRLSをバイパスする。
アプリケーション層で認可チェックを行う（既存パターンと同一）。

---

## Supabase Realtime統合

### サーバーサイド: メッセージINSERT後のBroadcast

```typescript
// POST /api/chat-rooms/[id]/messages のINSERT後
const supabase = createAdminClient()
const channel = supabase.channel(`chat:${chatRoomId}`)
await channel.send({
  type: 'broadcast',
  event: 'new_message',
  payload: {
    messageId: message.id,
    chatRoomId,
    createdAt: message.created_at,
    // 注意: メッセージ本文(preview)は含めない（盗聴リスク対策）
  }
})
```

### クライアントサイド: チャットルームチャンネル購読

```typescript
// src/hooks/useRealtimeMessages.ts
const supabase = createClient()  // ブラウザクライアント（anon key）

function subscribeToChatRoom(chatRoomId: string, onNewMessage: (payload) => void) {
  const channel = supabase.channel(`chat:${chatRoomId}`)
  channel
    .on('broadcast', { event: 'new_message' }, (payload) => {
      onNewMessage(payload.payload)
    })
    .subscribe()
  return () => supabase.removeChannel(channel)
}
```

イベント受信時:
1. API経由で完全なメッセージを取得
2. ローカルメッセージリストに追加
3. チャットルームが開いている場合、即座に既読処理

### チャットルーム一覧ページ

チャットルーム一覧は30秒ポーリングで未読カウントをリフレッシュ。
アクティブなチャットルームページのみRealtimeを使用。

---

## ファイルアップロードフロー

```
[ユーザーがファイル選択 + メッセージ入力]
  → [クライアント: ファイルサイズ/タイプをクライアントサイドバリデーション]
  → [クライアント: FormData作成（content + files）]
  → [POST /api/chat-rooms/[id]/messages (multipart)]
  → [サーバー: 認証・参加者チェック]
  → [サーバー: ファイルバリデーション（サイズ≤8MB、MIME type）]
  → [サーバー: メッセージUUID生成]
  → [サーバー: 各ファイルをストレージバケット'messages'にアップロード]
  →   パス: {chatRoomId}/{messageId}/{filename}
  → [サーバー: message INSERT（attachment_urls = ストレージパス配列）]
  → [サーバー: Broadcastイベント送信]
  → [サーバー: 201レスポンス]
  → [クライアント: メッセージ表示（添付ファイルプレビュー付き）]
```

閲覧時の署名付きURL:
```typescript
const { data } = await supabase.storage
  .from('messages')
  .createSignedUrl(attachmentPath, 3600) // 1時間有効
```

---

## UIコンポーネント・ページ構成

### ページ構成

```
src/app/messages/
  page.tsx                           -- チャットルーム一覧ページ
  [chatRoomId]/
    page.tsx                         -- メッセージスレッドページ
```

### コンポーネント構成

```
src/components/messages/
  ChatRoomList.tsx                   -- チャットルーム一覧
  ChatRoomListItem.tsx               -- チャットルームカード（プレビュー、未読数）
  MessageThread.tsx                  -- メッセージスレッドコンテナ（スクロール可能）
  MessageBubble.tsx                  -- 個別メッセージバブル
  MessageInput.tsx                   -- テキスト入力 + ファイル添付ボタン + 送信
  FileAttachment.tsx                 -- ファイルプレビュー（画像サムネイル / PDFアイコン）
  FileUploadPreview.tsx              -- 送信前のファイルプレビュー
  ParticipantList.tsx                -- 参加者リスト（サイドバー/モーダル）
  AddParticipantModal.tsx            -- 企業メンバー追加モーダル
  UnreadBadge.tsx                    -- 未読カウントバッジ
```

### Hooks

```
src/hooks/
  useRealtimeMessages.ts             -- Supabase Broadcast購読フック
  useChatRoomPolling.ts              -- チャットルーム一覧ポーリングフック
```

### UI仕様

- **チャットルーム一覧**: プロジェクト名、企業名、最新メッセージプレビュー、未読バッジ、タイムスタンプ
- **メッセージスレッド**: 自分のメッセージは右寄せ、他人は左寄せ。送信者名・アバター表示。画像はインライン、PDFはダウンロードリンク
- **無限スクロール**: 上方向にスクロールで過去メッセージ読み込み
- **自動スクロール**: 新着メッセージで自動的に最下部へ
- **既読処理**: 表示時に自動的にmarkAsRead呼び出し

---

## 影響範囲

| ファイル/ディレクトリ | 変更種別 |
|---------------------|---------|
| `supabase/migrations/` | 新規追加（複合インデックス） |
| `src/app/api/chat-rooms/` | 新規作成（全APIルート） |
| `src/app/messages/` | 新規作成（ページ） |
| `src/components/messages/` | 新規作成（UIコンポーネント） |
| `src/hooks/` | 新規作成（Realtime/ポーリングフック） |
| `src/lib/messages/` | 新規作成（ヘルパー、バリデーション、型） |

既存ファイルの変更なし（新規追加のみ）。

---

## 実装ステップ

### Subtask A: バックエンドAPI + DB（Steps 1-9）

| # | ステップ | ファイル | コミットポイント |
|---|---------|---------|----------------|
| 1 | DBマイグレーション（複合インデックス + chat_room_participants） | `supabase/migrations/YYYYMMDD_*.sql` x2 | feat: add message index and chat_room_participants table |
| 2 | メッセージヘルパー・型・バリデーション（ファイル名サニタイズ、MIMEバリデーション含む） | `src/lib/messages/{helpers,validation,types}.ts` | feat: add message helpers and validation |
| 3 | チャットルーム一覧API | `src/app/api/chat-rooms/route.ts` | feat: implement chat room list API |
| 4 | チャットルーム詳細API | `src/app/api/chat-rooms/[id]/route.ts` | feat: implement chat room detail API |
| 5 | メッセージ一覧API（ページネーション） | `src/app/api/chat-rooms/[id]/messages/route.ts` GET | feat: implement message list API |
| 6 | メッセージ送信API（ファイル添付+Broadcast） | 同上 POST | feat: implement message send API |
| 7 | メッセージ既読API | `src/app/api/chat-rooms/[id]/messages/read/route.ts` | feat: implement mark messages as read API |
| 8 | 未読カウントAPI | `src/app/api/chat-rooms/unread-count/route.ts` | feat: implement global unread count API |
| 9 | 参加者管理API | `src/app/api/chat-rooms/[id]/participants/route.ts` 等 | feat: implement participant management APIs |

### Subtask B: フロントエンドUI + Hooks（Steps 10-14）

| # | ステップ | ファイル | コミットポイント |
|---|---------|---------|----------------|
| 10 | Realtimeフック | `src/hooks/useRealtimeMessages.ts` 等 | feat: add realtime messaging hooks |
| 11 | チャットルーム一覧UI | `src/app/messages/page.tsx` + コンポーネント群 | feat: implement chat room list UI |
| 12 | メッセージスレッドUI | `src/app/messages/[chatRoomId]/page.tsx` + コンポーネント群 | feat: implement chat message thread UI |
| 13 | 参加者管理UI | `ParticipantList.tsx`, `AddParticipantModal.tsx` | feat: implement participant management UI |
| 14 | 統合テスト・セルフレビュー | テスト全通過、lint、type-check | feat: complete messaging feature |

**タスクサイズ評価**: 約14新規ファイル + 1マイグレーション。コンテキスト50%超過の可能性あり。
Subtask A / B で分割して実装を推奨。

---

## リスクとロールバック

| リスク | 影響度 | 対策 |
|--------|--------|------|
| Supabase Realtime Broadcastの信頼性 | メッセージ表示遅延 | 30秒ポーリングフォールバック |
| `read_by_user_ids`配列の肥大化 | パフォーマンス劣化 | B2B: 2-10名程度で問題なし。監視して必要時にjunction table移行 |
| ファイルアップロード失敗 | 孤立ファイル or 添付なしメッセージ | 先にアップロード、全成功後にINSERT。失敗時はクリーンアップ |
| 署名付きURLの有効期限切れ | 画像表示不可 | 1時間有効。クライアントが403検知時にAPI再取得 |
| FormDataハンドリングの複雑性 | アップロードエッジケース | Next.js App Routerの`request.formData()` APIを使用 |
| Broadcastチャンネルのセキュリティ | 第三者がチャンネル購読 | UUIDの推測不可能性 + Broadcastは最小ペイロード + 実データはAPI認証経由 |

### ロールバック

- 各ステップが独立コミット → `git revert`で個別に戻せる
- DBマイグレーションはインデックス追加のみ（破壊的変更なし）
- 既存テーブルスキーマの変更なし

---

## テスト計画

### 単体テスト
- バリデーション関数（コンテンツ長、ファイルサイズ/MIME、UUID）
- ヘルパー関数（snake-to-camel変換、パスビルダー）

### 結合テスト
- 各APIエンドポイントの正常系・異常系
  - 認証なし → 401
  - 非参加者 → 403
  - 不正なchatRoomId → 404
  - メッセージ送信 → 201 + DBレコード確認
  - ページネーション → 正しいカーソル動作
  - ファイルアップロード → ストレージ保存確認
  - 既読処理 → read_by_user_ids更新確認
  - 参加者追加/除外 → participant_user_ids更新確認

### 動作確認
- ローカルSupabaseでチャットルーム作成 → メッセージ送受信 → ファイル添付 → 既読 → 未読カウント
- Realtime Broadcast接続・イベント受信の確認

---

## 未決事項

- チャットルーム一覧の並び順を「最新メッセージ順」以外にするニーズがあるか
- メッセージの最大添付ファイル数（暫定: 5ファイル）の妥当性

## codex-delegateレビュー結果への対応

| 指摘 | 対応 |
|------|------|
| Req 8-2: 同一企業ユーザー参加方式が不明確 | 明示的追加制を採用。マッチング時にassigned_usersを自動追加、他はUI手動追加。設計方針セクション4に明記 |
| Broadcastのpreview漏洩リスク | payloadからpreview除去。messageId, chatRoomId, createdAtのみに限定 |
| ファイル名サニタイズ未規定 | UUID化+マジックバイト検証を追加。ファイルアップロードセクションに明記 |
| ページネーション安定化 | カーソルを(created_at, id)複合キーに変更。インデックスも(chat_room_id, created_at DESC, id DESC)に変更 |
| 参加者管理権限が未決 | adminロールまたは同企業メンバーが追加/削除可能に決定 |
| 未読カウント対象範囲 | 参加時刻以降のメッセージのみカウント。chat_room_participantsテーブル追加 |
| アップロード失敗時のクリーンアップ | 処理フローにクリーンアップ手順を明記 |
| テキスト空+添付ありの許容 | 添付ファイルありなら空content許容、両方空は400エラー |

---

## 検証手順

1. `npx supabase db reset` でマイグレーション適用
2. seed.sqlにテスト用チャットルーム・メッセージデータ追加
3. `npm run dev` でサーバー起動
4. curl/httpieで各APIエンドポイントを叩いてレスポンス確認
5. ブラウザで `/messages` にアクセスし、チャットルーム一覧表示
6. チャットルームを開き、メッセージ送受信・ファイル添付・既読処理を確認
7. 2つのブラウザタブでリアルタイム通信を確認
8. `npm run lint && npm run type-check && npm test` で全テスト通過
