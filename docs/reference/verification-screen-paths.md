# 画面パス検証チェックリスト（再開用）

会話で整理した「一覧本数」とパス。明日ここから再開する際はこのファイルを参照。

**検証の進め方（1パス1セッション: まとめ → 1問1答 → 要望 → MD 保存）** は `path-verification-procedure.md`。

## 数え方メモ

- **一覧に載せた本数: 27**  
  → 下記「ブロック A（1〜15）」+「ブロック B（1〜8）」+「ブロック C（16〜19）」= 15 + 8 + 4 = **27**
- **job-postings / jobs の 5 本**は任意（ログイン前提で載せるかは要判断）
- **請求（invoices）4 本・発注（purchase-orders）4 本**は「1 本ずつ数える」と +8、「まとめて 1 回」にするなら本数は要相談

## ブロック A（1〜15）

| # | パス |
|---|------|
| 1 | `/auth/login` |
| 2 | `/auth/register` |
| 3 | `/auth/reverify` |
| 4 | `/`（ルート） |
| 5 | `/dashboard` |
| 6 | `/settings/notifications` |
| 7 | `/profile` |
| 8 | `/profile/availability` |
| 9 | `/search` |
| 10 | `/search/users/[id]`（動的） |
| 11 | `/messages` |
| 12 | `/messages/[chatRoomId]`（動的） |
| 13 | `/notifications` |
| 14 | `/company` |
| 15 | `/company/edit` |

## ブロック B（案件＋管理の案件）

| # | パス |
|---|------|
| 1 | `/projects` |
| 2 | `/projects/search` |
| 3 | `/projects/new` |
| 4 | `/projects/[id]` |
| 5 | `/projects/[id]/applications` |
| 6 | `/admin/projects` |
| 7 | `/admin/projects/new` |
| 8 | `/admin/projects/[id]` |

## ブロック C（16〜19）

| # | パス |
|---|------|
| 16 | `/company/members` |
| 17 | `/company/referrals` |
| 18 | `/company/badges` |
| 19 | `/company/badges/[badgeType]/apply`（動的） |

## 20 — 請求（4 本）

| # | パス |
|---|------|
| 20a | `/company/invoices` |
| 20b | `/company/invoices/new` |
| 20c | `/company/invoices/[id]` |
| 20d | `/company/invoices/[id]/edit` |

## 21 — 発注書（4 本）

| # | パス |
|---|------|
| 21a | `/purchase-orders` |
| 21b | `/purchase-orders/new` |
| 21c | `/purchase-orders/[id]` |
| 21d | `/purchase-orders/[id]/edit` |

## 22 — 任意（求人）

- **job-postings（3 本）:** `/job-postings`, `/job-postings/new`, `/job-postings/[id]`
- **jobs（2 本）:** `/jobs`, `/jobs/[id]`

不要ならスキップ。

## 進捗ラベル（会話メモ）

- **案件＋管理（ブロック B #1〜#8）** は確認完了（要望・メモは `screen-path-verification-notes.md` の `### 案件表 #1`〜`#8` を正本）。
- **ブロック C（#16〜#19）** は確認完了。メモは `screen-path-verification-notes.md` の `### 16`〜`### 19`。
- **着手次パス:** **`/auth/register`**（ブロック A **#2**）。続けて #3〜#11 をマスタ表の順で埋めてよい。

## 関連実装メモ（トーク・通報・終了）

別スレッドで進めた機能の主なパス:

- `/messages/[chatRoomId]` — 通報・ルーム終了・閲覧のみ等
- `POST /api/chat-rooms/[id]/reports`
- `POST /api/chat-rooms/[id]/closure/request` / `POST .../closure/respond`
- `/admin/chat-room-reports`

DB: `supabase/migrations/20260422160000_chat_room_reports_and_closure.sql`
