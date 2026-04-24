# Task 26: 案件審査機能実装 Plan

**日付:** 2026-03-13
**タグ:** admin, project, review, approval, notification
**ステータス:** Draft（codex レビュー指摘反映済み）

---

## 背景 / 目的

建設円陣アプリでは、企業が投稿した案件は即座に公開されず、運営スタッフによる審査を経て公開される（Req 4.8–4.9）。Task 15 で案件 CRUD API を実装し、案件作成時のステータスが `under_review` となる仕組みを構築した。本タスクでは運営側の審査フローを実装し、案件の「承認（公開）」と「差し戻し（理由コメント付き）」を可能にする。

**対応する要件:**
- Req 15 AC5: 審査中の案件一覧を確認し、案件内容を審査できる
- Req 15 AC6: 案件を「承認（公開）」または「差し戻し」できる
- Req 15 AC7: 差し戻し時に理由コメントを記載でき、投稿企業に通知される
- Req 15 AC8: 承認済み企業・公開済み案件の一覧を管理・検索できる
- Req 4.9: 運営による承認後、案件が「公開」され検索・閲覧可能になる
- Req 4.11: 差し戻し時には運営からの理由コメントが表示される

## 非ゴール（今回やらないこと）

- 案件 CRUD API 本体（Task 15 — 計画済み）
- 案件投稿・管理画面 UI（Task 16 — 計画済み）
- 案件検索・閲覧機能（Task 17 — 計画済み）
- 企業承認機能（Task 25 — 別タスク）
- 求人審査機能（Task 33 — 別タスク）
- 通知サービスの基盤実装（Task 22 — 計画済み、本タスクでは呼び出すのみ）
- LINE 通知送信（Task 23 — 計画済み）
- 管理者 CRUD（管理者の追加・削除）
- 案件の一括承認・一括差し戻し
- 審査履歴の監査ログ

## 関連する過去 plan

- [2026-03-13_task24-admin-dashboard.md](./2026-03-13_task24-admin-dashboard.md)
  - 管理画面レイアウト・サイドバー・管理者認証確立
  - `admin_users` テーブル、`getCurrentAdmin()`、独立 JWT（`enjine_admin_session`）
  - サイドバーに `/admin/projects` がプレースホルダーとして定義済み
- [2026-03-13_task15-project-crud-api.md](./2026-03-13_task15-project-crud-api.md)
  - 案件 CRUD API 設計パターン（認証・認可・ステータス遷移ルール）
  - `projectRowToResponse()` ヘルパー、入力バリデーション
  - projects テーブルの `status`/`rejection_reason` カラム
- [2026-03-13_task22-in-app-notification.md](./2026-03-13_task22-in-app-notification.md)
  - `createNotificationsForCompany()` サービス関数（企業の全ユーザーに通知）
  - `NotificationType`: `project_approved`, `project_rejected`
- [2026-03-12_phase1-foundation.md](./2026-03-12_phase1-foundation.md)
  - DB スキーマ・RLS ポリシー・Supabase admin client 設定済み

## 前提条件・制約

- requirements.md / design.md からの逸脱禁止
- Task 24（管理画面基盤）が先に実装済みであること
  - `getCurrentAdmin()` — `src/lib/auth/admin-session.ts`
  - 管理画面レイアウト — `src/app/admin/layout.tsx`
  - サイドバーナビゲーション — `src/components/admin/AdminSidebar.tsx`
- Task 22（通知サービス）が先に実装済みであること
  - `createNotificationsForCompany()` — `src/lib/notifications/service.ts`
- 全管理 API は `getCurrentAdmin()` で管理者認証を行う
- DB 操作は `createAdminClient()`（service_role）を使用
- ステータス遷移は `under_review` → `published`（承認）/ `rejected`（差し戻し）のみ
- design.md の AdminService メソッド: `approveProject(projectId)`, `rejectProject(projectId, reason)`
- Pure Tailwind CSS 4（コンポーネントライブラリ不使用）— Task 24 と統一

---

## 設計方針

### API エンドポイント一覧

| メソッド | パス | 目的 | 認証要件 |
|---------|------|------|---------|
| GET | `/api/admin/projects` | 案件一覧取得（ステータスフィルタ付き） | 管理者認証 |
| GET | `/api/admin/projects/[id]` | 案件詳細取得（投稿企業情報含む） | 管理者認証 |
| POST | `/api/admin/projects/[id]/approve` | 案件承認（`under_review` → `published`） | 管理者認証 |
| POST | `/api/admin/projects/[id]/reject` | 案件差し戻し（`under_review` → `rejected`、理由必須） | 管理者認証 |

### 認証パターン

管理者 API は Task 24 で確立した `getCurrentAdmin()` を使用する。ユーザー側の `getCurrentUser()` とは完全に分離。

```typescript
// 管理者 API Route 内の統一パターン
const admin = await getCurrentAdmin()
if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
```

### ステータス遷移ルール

```
under_review ──承認──→ published
under_review ──差し戻し──→ rejected（rejection_reason 設定）

※ rejected ──ユーザー編集──→ under_review（Task 15 PATCH で自動遷移）──再審査──→ ...
※ published / closed / draft からの承認・差し戻しは不可（400 Bad Request）
```

### 案件一覧取得（GET /api/admin/projects）

```
GET /api/admin/projects?status=under_review&query=渋谷&cursor=<created_at|id>&limit=20
  ↓
1. getCurrentAdmin() — 管理者JWT検証（null → 401）
2. admin client で projects を SELECT（JOIN companies で企業名を取得）
3. フィルタ:
   - status: under_review（デフォルト）/ published / rejected / all
     - 無効な値: 無視してデフォルト（under_review）を適用
   - query: 案件名 or 企業名の部分一致検索（任意）
     - `projects.title ILIKE %query%` OR `companies.name ILIKE %query%`
     - Req 15 AC8「公開済み案件の一覧を管理・検索できる」対応
4. ソート:
   - status=under_review: created_at ASC, id ASC（古い順 = FIFO）
   - それ以外: created_at DESC, id DESC（新しい順）
   - 安定ソート保証: created_at + id の複合で一意順序
5. ページネーション: カーソルベース（created_at|id 複合）
   - cursor: `"2026-03-13T10:00:00Z|uuid"` 形式
   - 昇順（ASC）: `(created_at > cursorDate) OR (created_at = cursorDate AND id > cursorId)`
   - 降順（DESC）: `(created_at < cursorDate) OR (created_at = cursorDate AND id < cursorId)`
   - limit: 1〜50、デフォルト 20
     - 不正値（数値以外、範囲外）: デフォルト 20 にフォールバック
   - cursor 不正値: 無視してカーソルなし（先頭から）
6. レスポンス: { projects: [...], counts: {...}, nextCursor: string | null }
```

**レスポンス形式（一覧）:**

```typescript
{
  projects: Array<{
    id: string
    title: string
    companyId: string
    companyName: string        // JOIN で取得
    createdByUserId: string
    location: string
    startDate: string
    endDate: string
    status: ProjectStatus
    rejectionReason: string | null
    createdAt: string
    updatedAt: string
  }>
  counts: {                    // ステータスタブの件数バッジ用
    underReview: number
    published: number
    rejected: number
    total: number
  }
  nextCursor: string | null
}
```

一覧では全フィールドを返さず、審査に必要な概要情報のみ返す。

**件数バッジ（counts）の取得方法:**
一覧 API のレスポンスに `counts` を同梱する。各ステータスの件数は `SELECT status, COUNT(*) FROM projects GROUP BY status` で取得する（1クエリ追加）。query フィルタの有無に関わらず、counts は常に全体の件数を返す（検索結果の件数ではなくタブ切り替え用）。

### 案件詳細取得（GET /api/admin/projects/[id]）

```
GET /api/admin/projects/[id]
  ↓
1. getCurrentAdmin() — 管理者JWT検証（null → 401）
2. UUID 形式の事前検証（不正 → 404）
3. admin client で projects を SELECT（全フィールド）
4. companies を SELECT して企業情報を JOIN
5. レスポンス: 200 OK + 全フィールド + 企業情報
```

**レスポンス形式（詳細）:**

```typescript
{
  project: {
    id: string
    companyId: string
    createdByUserId: string
    title: string
    description: string
    requiredJobCategories: string[]
    requiredHeadcount: number
    location: string
    startDate: string
    endDate: string
    compensation: string
    requiredQualifications: string[]
    requiredExperienceYears: number | null
    status: ProjectStatus
    rejectionReason: string | null
    createdAt: string
    updatedAt: string
    company: {                // 投稿企業情報
      id: string
      name: string
      address: string
      status: CompanyStatus
      strengths: string | null
      specialties: string | null
    }
  }
}
```

管理者は全ステータスの案件を閲覧できる（ユーザー API とは異なりアクセス制限なし）。

### 案件承認（POST /api/admin/projects/[id]/approve）

```
POST /api/admin/projects/[id]/approve
  ↓
1. getCurrentAdmin() — 管理者JWT検証（null → 401）
2. UUID 形式の事前検証（不正 → 404）
3. admin client で projects を SELECT
4. 案件の存在確認（null → 404）
5. ステータス確認（under_review でなければ → 400）
6. DB UPDATE: status='published'
   - 楽観的ロック: eq('status', 'under_review')
7. 通知送信: createNotificationsForCompany({
     companyId: project.company_id,
     type: 'project_approved',
     title: '案件が承認されました',
     body: `「${project.title}」が承認され、公開されました。`,
     referenceId: project.id
   })
8. レスポンス: 200 OK + 更新後の案件データ
```

### 案件差し戻し（POST /api/admin/projects/[id]/reject）

```
POST /api/admin/projects/[id]/reject
  Body: { reason: string }  // 必須、1〜1000文字（マルチバイト対応: `[...reason].length`）
  ↓
1. getCurrentAdmin() — 管理者JWT検証（null → 401）
2. UUID 形式の事前検証（不正 → 404）
3. リクエストボディのバリデーション（reason 必須、文字数制限）
4. admin client で projects を SELECT
5. 案件の存在確認（null → 404）
6. ステータス確認（under_review でなければ → 400）
7. DB UPDATE: status='rejected', rejection_reason=reason
   - 楽観的ロック: eq('status', 'under_review')
8. 通知送信: createNotificationsForCompany({
     companyId: project.company_id,
     type: 'project_rejected',
     title: '案件が差し戻されました',
     body: `「${project.title}」が差し戻されました。理由: ${reason}`,
     referenceId: project.id
   })
9. レスポンス: 200 OK + 更新後の案件データ
```

### 管理画面 UI

#### ページ構成

| ルート | 目的 | コンポーネント種別 |
|--------|------|-------------------|
| `/admin/projects` | 案件一覧（ステータスタブ） | Server Component + Client islands |
| `/admin/projects/[id]` | 案件詳細 + 審査アクション | Server Component + Client islands |

#### 案件一覧画面（`/admin/projects`）

- ステータスタブ: 「審査中」（デフォルト）/「公開中」/「差し戻し」/「全て」
- 各タブの件数バッジ表示
- テーブル列: 案件名 / 投稿企業名 / 所在地 / 作業期間 / ステータス / 投稿日時
- 案件名クリックで詳細画面へ遷移
- カーソルベースページネーション（「さらに読み込む」ボタン）
- 審査中タブのデフォルトソート: 投稿日時の古い順（先入れ先出し）

#### 案件詳細画面（`/admin/projects/[id]`）

- パンくずナビ: 案件管理 > 案件詳細
- 案件情報表示:
  - 基本情報: 案件名、作業内容、現場所在地、作業期間、報酬条件
  - 要件: 必要職種、必要人数、必要資格、必要経験年数
  - ステータス表示（バッジ）
  - 差し戻し理由表示（rejected の場合）
  - 投稿企業情報: 企業名、所在地、企業ステータス、得意分野
  - 投稿日時、更新日時
- 審査アクションボタン（`under_review` の場合のみ表示）:
  - 「承認する」ボタン（確認ダイアログ付き）
  - 「差し戻す」ボタン → 理由入力モーダル表示
- 差し戻しモーダル:
  - テキストエリア: 差し戻し理由（必須、1〜1000文字）
    - 文字数カウンタ表示（マルチバイト対応: `[...value].length`、サーバー側と一致）
  - 「差し戻す」ボタン / 「キャンセル」ボタン

---

## 影響範囲

### 新規作成ファイル

| ファイル | 目的 |
|---------|------|
| `src/app/api/admin/projects/route.ts` | GET /api/admin/projects（一覧取得） |
| `src/app/api/admin/projects/[id]/route.ts` | GET /api/admin/projects/[id]（詳細取得） |
| `src/app/api/admin/projects/[id]/approve/route.ts` | POST（案件承認） |
| `src/app/api/admin/projects/[id]/reject/route.ts` | POST（案件差し戻し） |
| `src/lib/admin/projects/helpers.ts` | レスポンス変換ヘルパー |
| `src/app/admin/projects/page.tsx` | 案件一覧画面 |
| `src/app/admin/projects/[id]/page.tsx` | 案件詳細・審査画面 |
| `src/components/admin/projects/ProjectsTable.tsx` | 案件一覧テーブル（Client Component） |
| `src/components/admin/projects/ProjectStatusBadge.tsx` | ステータスバッジ |
| `src/components/admin/projects/RejectModal.tsx` | 差し戻し理由入力モーダル（Client Component） |
| `src/components/admin/projects/ReviewActions.tsx` | 承認・差し戻しボタン群（Client Component） |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/components/admin/AdminSidebar.tsx` | 「案件管理」リンクのプレースホルダー解除 |

### 再利用する既存コード

| ファイル | 再利用内容 |
|---------|-----------|
| `src/lib/auth/admin-session.ts` | `getCurrentAdmin()` — 管理者認証 |
| `src/lib/supabase/admin.ts` | `createAdminClient()` — RLS バイパス DB 操作 |
| `src/lib/projects/helpers.ts` | `isValidUUID()` — UUID 形式検証（Task 15 で作成予定） |
| `src/lib/notifications/service.ts` | `createNotificationsForCompany()` — 企業全ユーザー通知（Task 22 で作成予定） |
| `src/types/domain.ts` | `ProjectStatus`, `NotificationType` 型定義 |

### テストファイル（新規作成）

| ファイル | 内容 |
|---------|------|
| `src/__tests__/integration/admin/projects/review.test.ts` | 承認・差し戻し API 統合テスト |
| `src/__tests__/integration/admin/projects/list.test.ts` | 一覧・詳細取得 API 統合テスト |

---

## 実装ステップ

### Step 1: 管理者案件ヘルパー関数

**ファイル**: `src/lib/admin/projects/helpers.ts`

- `adminProjectListItemToResponse(row)` — 一覧用の snake→camel 変換（企業名含む）
- `adminProjectDetailToResponse(row, company)` — 詳細用の変換（企業情報含む）
- 型定義: `AdminProjectListItem`, `AdminProjectDetail`

**検証**: 型チェック通過

**コミット可能ポイント**: Step 1 完了後

### Step 2: GET /api/admin/projects（一覧取得）

**ファイル**: `src/app/api/admin/projects/route.ts`

- `getCurrentAdmin()` で管理者認証
- クエリパラメータ解析:
  - `status`: `under_review`（デフォルト）/ `published` / `rejected` / `all`
    - 有効値以外: デフォルト（`under_review`）にフォールバック
  - `query`: 検索文字列（任意）。案件名 or 企業名の ILIKE 部分一致
  - `limit`: 1〜50 の整数（デフォルト 20）。不正値はデフォルトにフォールバック
  - `cursor`: `"created_at|id"` 複合形式。不正値は無視（カーソルなし = 先頭から）
- Supabase クエリ構築:
  - `projects` テーブル SELECT + `companies!inner(name)` で JOIN
  - `query` パラメータがある場合: `.or('title.ilike.%query%,companies.name.ilike.%query%')`
  - `status` フィルタ: `all` 以外は `.eq('status', statusFilter)`
- ソート:
  - `under_review`: `created_at ASC, id ASC`（FIFO）
  - それ以外: `created_at DESC, id DESC`
- カーソルページネーション:
  - ASC: `(created_at, id) > (cursorDate, cursorId)`
  - DESC: `(created_at, id) < (cursorDate, cursorId)`
- 件数集計: `SELECT status, COUNT(*) FROM projects GROUP BY status`（query フィルタ非適用）
- レスポンス: `{ projects: [...], counts: {...}, nextCursor: string | null }`

**検証**: curl で以下のパターンを確認
  - デフォルト（status 省略 → under_review）
  - status=all + query=渋谷
  - 不正 status 値 → under_review にフォールバック
  - limit=0 → 20 にフォールバック
  - 不正 cursor → 先頭から返却

### Step 3: GET /api/admin/projects/[id]（詳細取得）

**ファイル**: `src/app/api/admin/projects/[id]/route.ts`

- `getCurrentAdmin()` で管理者認証
- `isValidUUID(id)` で UUID 検証
- projects テーブルから全フィールド取得
- companies テーブルから企業情報を取得（id, name, address, status, strengths, specialties）
- 管理者は全ステータスの案件を閲覧可能

**検証**: 存在する/しない案件、各ステータスでの閲覧確認

### Step 4: POST /api/admin/projects/[id]/approve（承認）

**ファイル**: `src/app/api/admin/projects/[id]/approve/route.ts`

- `getCurrentAdmin()` で管理者認証
- `isValidUUID(id)` で UUID 検証
- 案件取得・ステータス確認（`under_review` のみ受付）
- DB UPDATE: `status='published'`（楽観的ロック: `eq('status', 'under_review')`）
- 通知送信: `createNotificationsForCompany()` で `project_approved` 通知
- レスポンス: 200 + 更新後の案件データ

**検証**: under_review → published 遷移確認、他ステータスからの拒否確認

**コミット可能ポイント**: Step 2–4 完了後 `feat: implement admin project review APIs`

### Step 5: POST /api/admin/projects/[id]/reject（差し戻し）

**ファイル**: `src/app/api/admin/projects/[id]/reject/route.ts`

- `getCurrentAdmin()` で管理者認証
- `isValidUUID(id)` で UUID 検証
- リクエストボディバリデーション: `{ reason: string }`（必須、1〜1000文字、`[...reason].length` でマルチバイト対応）
- 案件取得・ステータス確認（`under_review` のみ受付）
- DB UPDATE: `status='rejected'`, `rejection_reason=reason`（楽観的ロック）
- 通知送信: `createNotificationsForCompany()` で `project_rejected` 通知
- レスポンス: 200 + 更新後の案件データ

**検証**: 差し戻し理由の保存確認、通知送信確認

### Step 6: 案件一覧画面 UI

**ファイル**: `src/app/admin/projects/page.tsx`, `src/components/admin/projects/ProjectsTable.tsx`, `src/components/admin/projects/ProjectStatusBadge.tsx`

- Server Component でデフォルトの `under_review` 案件を取得（SSR）
- Client Component `ProjectsTable` でテーブル表示:
  - **ステータスタブ**: タブクリック → `fetch('/api/admin/projects?status=<tab>')` で再取得
    - 各タブに件数バッジ表示（`counts` レスポンスを使用）
    - 切り替え中のローディング: テーブル本体にスケルトン or スピナー表示
    - タブ切り替え時にカーソルをリセット（先頭から再取得）
  - **検索**: テキスト入力欄 + 検索ボタン
    - 入力値を `query` パラメータとして API に送信
    - 300ms デバウンスで自動検索 or Enter/ボタンでトリガー
  - **ページネーション**: 「さらに読み込む」ボタン
    - `nextCursor` が null なら非表示
    - クリック → 追加データを既存一覧に追記
  - **エラー表示**: fetch 失敗時にインラインエラーメッセージ
- `ProjectStatusBadge`: ステータスに応じた色分けバッジ
  - under_review: 黄色
  - published: 緑
  - rejected: 赤
  - closed: グレー
  - draft: 青
- サイドバーの「案件管理」リンク有効化

### Step 7: 案件詳細・審査画面 UI

**ファイル**: `src/app/admin/projects/[id]/page.tsx`, `src/components/admin/projects/ReviewActions.tsx`, `src/components/admin/projects/RejectModal.tsx`

- Server Component で案件詳細 + 企業情報を取得
- 案件情報の全フィールド表示
- 投稿企業情報セクション
- `ReviewActions`（Client Component）:
  - `under_review` の場合のみ表示
  - 「承認する」ボタン → `window.confirm()` 確認ダイアログ → POST /approve
  - 「差し戻す」ボタン → `RejectModal` を開く
  - 処理中のローディング表示
  - 成功時: router.refresh() + 成功メッセージ
  - エラー時: エラーメッセージ表示
- `RejectModal`（Client Component）:
  - テキストエリア（理由入力、必須、1〜1000文字）
  - 「差し戻す」ボタン → POST /reject
  - 「キャンセル」ボタン

**コミット可能ポイント**: Step 6–7 完了後 `feat: implement admin project review UI`

### Step 8: サイドバーリンク更新

**ファイル**: `src/components/admin/AdminSidebar.tsx`

- 「案件管理」のナビゲーションリンクを `/admin/projects` に設定
- プレースホルダーテキスト解除

### Step 9: 統合テスト

**ファイル**: `src/__tests__/integration/admin/projects/review.test.ts`, `src/__tests__/integration/admin/projects/list.test.ts`

**承認 API テスト:**

| テスト | 検証内容 |
|--------|---------|
| 承認: 正常系 | under_review → published、通知作成確認 |
| 承認: 管理者未認証 | 401 Unauthorized |
| 承認: 案件なし | 404 Not Found |
| 承認: UUID 不正 | 404 Not Found |
| 承認: published 案件 | 400（承認済み案件は再承認不可） |
| 承認: rejected 案件 | 400（差し戻し済み案件は直接承認不可 = ユーザー再提出が必要） |
| 承認: draft 案件 | 400（未提出案件は承認不可） |
| 承認: closed 案件 | 400 |
| 承認: 楽観的ロック競合 | 409 Conflict（同時にステータスが変更された場合） |

**差し戻し API テスト:**

| テスト | 検証内容 |
|--------|---------|
| 差し戻し: 正常系 | under_review → rejected + rejection_reason 保存 + 通知作成 |
| 差し戻し: 管理者未認証 | 401 |
| 差し戻し: 理由なし | 400（reason 必須） |
| 差し戻し: 理由が空文字 | 400 |
| 差し戻し: 理由が1001文字以上 | 400 |
| 差し戻し: published 案件 | 400 |
| 差し戻し: draft 案件 | 400 |
| 差し戻し: 楽観的ロック競合 | 409 Conflict |
| 差し戻し: マルチバイト文字1000文字 | 200 OK（正常受付） |

**一覧取得 API テスト:**

| テスト | 検証内容 |
|--------|---------|
| 一覧: デフォルト（under_review） | under_review 案件のみ返却 |
| 一覧: status=published | published 案件のみ返却 |
| 一覧: status=all | 全案件返却 |
| 一覧: ページネーション | cursor/limit による分割取得 |
| 一覧: 管理者未認証 | 401 |
| 一覧: 企業名の取得 | companyName が正しく返却 |
| 一覧: query 検索 | 案件名部分一致で絞り込み |
| 一覧: query 検索（企業名） | 企業名部分一致で絞り込み |
| 一覧: counts 返却 | 各ステータスの件数が正しく返却 |
| 一覧: 不正 status 値 | デフォルト（under_review）にフォールバック |
| 一覧: 不正 limit 値 | デフォルト（20）にフォールバック |

**詳細取得 API テスト:**

| テスト | 検証内容 |
|--------|---------|
| 詳細: 正常系 | 全フィールド + 企業情報が返却 |
| 詳細: 全ステータス閲覧可 | 管理者は published 以外も閲覧可 |
| 詳細: 管理者未認証 | 401 |
| 詳細: 存在しない ID | 404 |

**検証**: 全テスト通過

**コミット可能ポイント**: `test: add admin project review integration tests`

### Step 10: 最終検証

```bash
npm run lint         # lint エラーなし
npm run type-check   # 型エラーなし
npm test             # 全テスト通過
npm run build        # ビルド成功
```

---

## エラーハンドリング

| エラーケース | HTTP ステータス | 対応 |
|-------------|----------------|------|
| 管理者未認証 | 401 Unauthorized | `getCurrentAdmin()` が null |
| 案件が見つからない | 404 Not Found | DB に存在しない |
| UUID 形式不正 | 404 Not Found | `isValidUUID()` で事前検証 |
| ステータス不正（承認・差し戻し） | 400 Bad Request | `under_review` 以外からの遷移を拒否 |
| 差し戻し理由なし | 400 Bad Request | `reason` 必須バリデーション |
| 差し戻し理由文字数超過 | 400 Bad Request | 1000文字以内 |
| 更新競合（楽観的ロック失敗） | 409 Conflict | `eq('status', 'under_review')` で 0 行更新 → 「案件のステータスが変更されています。再読み込みしてください。」 |
| DB エラー | 500 Internal Server Error | ログ出力 |
| 通知送信失敗 | — | ログ出力するが承認/差し戻し自体は成功とする（通知は best-effort） |

**通知送信の失敗ポリシー:**
通知送信（`createNotificationsForCompany()`）が失敗しても、承認/差し戻しのステータス変更は完了済みのためロールバックしない。エラーをログに記録し、200 レスポンスを返す。通知は後続の手動対応で再送可能。

---

## セキュリティ考慮事項

1. **管理者認証分離**: ユーザー JWT（`enjine_session`）とは完全に独立した管理者 JWT（`enjine_admin_session`）で認証
2. **UUID 事前検証**: `isValidUUID()` で DB クエリ前に不正形式を排除
3. **楽観的ロック**: `eq('status', 'under_review')` で同時操作による二重承認を防止
4. **差し戻し理由のバリデーション**: 文字数制限で DoS 防止
5. **ステータス遷移の厳格化**: `under_review` 以外からの承認・差し戻しを拒否
6. **ログ出力**: 管理者 ID + 操作内容をサーバーログ（`console.log`）に記録
   - フォーマット: `[ADMIN_ACTION] admin_id=<id> action=approve|reject project_id=<id> timestamp=<ISO>`
   - DB テーブルでの監査ログは「非ゴール」として将来タスクに委ねる（現時点ではサーバーログで代替）

---

## リスクとロールバック

| リスク | 軽減策 |
|--------|--------|
| Task 24/15/22 が未実装の場合 | 依存関数をスタブ化して単体テスト可能にする。統合テストは依存タスク完了後に実行 |
| 通知送信の遅延・失敗 | best-effort 方針で承認/差し戻し処理と通知を分離 |
| 楽観的ロック失敗（同時操作） | 409 Conflict を返し「再読み込みしてください」と案内。管理者は少人数の想定で低リスク |
| 差し戻し理由に不適切な内容 | 運営スタッフの責任範囲。システム側はバリデーションのみ |

**ロールバック**: 全て新規ファイルのため `git revert` で安全に戻せる。DB マイグレーション変更なし。

---

## テスト計画

### 統合テスト（Vitest + Supabase ローカル）

Step 9 の表を参照。

### 手動検証（開発環境）

1. `/admin/login` でログイン → `/admin/projects` へ遷移
2. 「審査中」タブに案件が表示されること
3. 案件名をクリックして詳細画面へ遷移
4. 「承認する」ボタン → 確認ダイアログ → 承認
   - ステータスが `published` に変更されること
   - 一覧の「審査中」タブから消え、「公開中」タブに表示されること
   - 投稿企業のユーザーに `project_approved` 通知が作成されること
5. 別の審査中案件で「差し戻す」ボタン → 理由入力 → 差し戻し
   - ステータスが `rejected` に変更されること
   - `rejection_reason` が保存されること
   - 一覧の「差し戻し」タブに表示されること
   - 投稿企業のユーザーに `project_rejected` 通知が作成されること
6. published / rejected / closed 案件で承認・差し戻しボタンが表示されないこと
7. ページネーション: 20件以上の案件で「さらに読み込む」動作確認

---

## 未決事項

1. **再審査フロー**: ユーザーが rejected 案件を編集すると `under_review` に自動遷移（Task 15 PATCH で実装済み）。運営側で再提出案件を識別する UI は本タスクでは提供しない（将来の改善候補）。
2. **published 案件の差し戻し**: 公開後に問題が見つかった場合の対応は Req 15.9「企業停止」でカバー。案件単体の公開取り消しは requirements に定義なし。必要であれば別タスクで対応。

---

## 実装PR

_（実装後に記載）_
