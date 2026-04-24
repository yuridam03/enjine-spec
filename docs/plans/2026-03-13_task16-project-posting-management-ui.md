# Task 15+16: 案件CRUD API + 案件投稿・管理画面実装 Plan

**日付:** 2026-03-13
**タグ:** project, crud, api, ui, form, management
**ステータス:** Draft（codex レビュー指摘反映済み）

---

## 背景 / 目的

建設円陣アプリの案件（プロジェクト）投稿・管理機能を実装する。
企業が「人手が必要な現場の案件」を投稿し、ステータスを管理する画面とAPIを提供する。

Task 15（案件CRUD API）が未実装のため、Task 16（UI）の前提としてAPIも本Planに含める。

> **注**: task.md の `[x]` マークは計画テンプレートの形式であり、実装完了を意味しない。

## 非ゴール（今回やらないこと）

- 案件検索・閲覧機能（タスク 17 — Requirement 5、他社からの検索・閲覧）
- 応募・マッチング機能（タスク 19-20 — Requirement 7）
- 運営管理画面での案件審査・承認・差し戻し（タスク 26 — Requirement 15）
- 案件公開時の通知送信（タスク 22-23 — Requirement 9）
- 案件への画像添付（スキーマに含まれない）
- 他社向けの案件詳細公開ページ（タスク 17）
- ページネーション（初期リリースでは不要、企業あたりの案件数が少ないため）

## 関連する過去 plan

- [2026-03-13_task8-company-crud-api.md](./2026-03-13_task8-company-crud-api.md)
  - API Route パターン確立: `getCurrentUser()`、`createAdminClient()`、インラインバリデーション、snake→camel ヘルパー、ホワイトリスト方式
- [2026-03-12_line-login.md](./2026-03-12_line-login.md)
  - JWT セッション管理、`getCurrentUser()` / `requireAuth()` ヘルパー実装済み
- [2026-03-12_phase1-foundation.md](./2026-03-12_phase1-foundation.md)
  - DB スキーマ・RLS ポリシー・インデックス作成済み
  - projects テーブル・updated_at トリガー作成済み

## 前提条件・制約

- requirements.md / design.md からの逸脱禁止
- モバイルファーストレスポンシブデザイン（Requirement 11）
- Tailwind CSS のみ（UIライブラリ不使用）
- フォームライブラリ不使用（react-hook-form / zod 不使用、Task 8 パターンに準拠）
- DB 操作は `createAdminClient()`（service_role、RLS バイパス）— Server Component・API Route 共通
- 認証は `getCurrentUser()` + 明示的な `phone_verified` / `company_id` チェック
- ミドルウェアが `/projects` ページルートを保護済み（認証 + phone_verified + company_id 必須）
- projects テーブル・RLS ポリシー・インデックスはマイグレーション済み

### Requirement 4.7 との整合: 仮登録企業の案件作成

Requirement 4.7「『仮登録』状態の企業は案件を投稿できない」に厳密に従い、
**仮登録企業は下書き保存を含む全ての案件作成をブロックする。**

根拠:
- 「投稿できない」は案件データの作成自体を指し、下書き保存も含む
- 仮登録企業に下書き作成を許可すると、本登録前に大量の下書きが蓄積する懸念がある
- API・UI の両方で一貫してブロックする（API: 403、UI: フォームアクセス自体をブロック）

---

## 設計方針

### ステータス遷移

```
draft ──────────→ under_review ──→ published ──→ closed
                     │                              ↑
                     └──→ rejected ──→ draft ───────┘
                          (再編集)    (再提出)
```

**ユーザーが操作可能な遷移:**
- `draft` → `under_review`: 審査に提出
- `rejected` → `draft`: 編集により自動リセット
- `published` → `closed`: 案件締切

**運営のみ（タスク 26）:**
- `under_review` → `published`: 承認
- `under_review` → `rejected`: 差し戻し

### 下書き保存サポート

フォームは「下書き保存」と「審査に提出」の2つのアクションを提供する:
- **下書き保存**（status = `draft`）: タイトルのみ必須。不完全なデータを保存可能。企業は `active` であること必須（Requirement 4.7 準拠）。
- **審査に提出**（status = `under_review`）: 全必須フィールドのバリデーション適用。企業が `active`（本登録）であること必須。

### ロールによるアクセス制御

Requirement 4.5「案件は投稿した企業に紐づき、同じ企業の全ユーザーが閲覧・管理できる」に従い、
`admin` / `member` 両ロールとも案件の作成・編集・削除・締切が可能。
（企業プロフィール編集が admin 限定なのとは異なる）

### 案件一覧の構成

ステータスフィルタータブ付き単一リスト:
- **すべて** | **下書き** | **審査中** | **公開** | **差し戻し** | **締切**
- デフォルト: すべて、`updated_at DESC` 順
- 各タブに件数バッジ表示

---

## API エンドポイント設計（Task 15）

### エンドポイント一覧

| メソッド | パス | 目的 | 認証要件 |
|---------|------|------|---------|
| POST | `/api/projects` | 案件作成（下書き or 提出） | 認証済み + phone_verified + company_id + company.status=active |
| GET | `/api/projects` | 自社案件一覧取得 | 認証済み + phone_verified + company_id |
| GET | `/api/projects/[id]` | 案件詳細取得 | 認証済み + phone_verified + company_id |
| PATCH | `/api/projects/[id]` | 案件更新 | 認証済み + phone_verified + 自社案件 |
| DELETE | `/api/projects/[id]` | 案件削除（下書きのみ） | 認証済み + phone_verified + 自社案件 |
| POST | `/api/projects/[id]/submit` | 下書きを審査に提出 | 認証済み + phone_verified + 自社案件 + company.status=active |
| POST | `/api/projects/[id]/close` | 公開案件を締切 | 認証済み + phone_verified + 自社案件 |

### 認証パターン（Task 8 準拠）

```typescript
const user = await getCurrentUser()
if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
if (!user.phone_verified) {
  return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
}
if (!user.company_id) {
  return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
}
```

### POST /api/projects — 案件作成

```
1. 認証チェック（上記パターン）
2. DB で company.status = 'active' を確認（Requirement 4.7: 仮登録企業は投稿不可）
   - provisional → 403「本登録企業のみ案件を投稿できます」
   - ※ 下書き・提出を問わず全ての案件作成でチェック
3. body.status が 'draft' or 'under_review' を判定
4. 入力バリデーション（下書きは title のみ必須、提出は全必須フィールド）
   - 配列フィールドは正規化済み（trim・空要素除去・重複排除）
   - 空文字列は「未入力」として扱う（下書き時は許可、提出時は拒否）
   - 数値フィールド（headcount, experienceYears）: NaN / 非数値は拒否
5. INSERT INTO projects
   - company_id = user.company_id
   - created_by_user_id = user.user_id
   - status = 'draft' or 'under_review'
   - 下書き時の未設定フィールドは空文字列 / 空配列 / デフォルト値
6. レスポンス: 201 Created + project データ
```

### GET /api/projects — 自社案件一覧

```
1. 認証チェック
2. クエリパラメータ: ?status=draft|under_review|published|rejected|closed（任意フィルタ）
3. SELECT * FROM projects WHERE company_id = user.company_id
   - ステータスフィルタ適用（指定時）
   - ORDER BY updated_at DESC
4. レスポンス: 200 OK + { projects: ProjectResponse[] }
```

### GET /api/projects/[id] — 案件詳細

```
1. 認証チェック
2. SELECT from projects WHERE id = params.id
3. アクセス制御:
   - 自社案件: 全フィールド返却（任意ステータス）
   - 他社案件: 404（本タスクのスコープでは自社案件のみ対応）
     ※ 他社の published 案件閲覧はタスク 17（案件検索・閲覧）で実装。
       Requirement 5 の範囲であり、本タスク（Requirement 4）の範囲外。
4. レスポンス: 200 OK + { project: ProjectResponse }
```

### PATCH /api/projects/[id] — 案件更新

```
1. 認証チェック
2. 案件が自社所属であることを確認
3. ステータス別の編集ルール:
   - draft: 全フィールド編集可
   - rejected: 全フィールド編集可、ステータスを自動的に 'draft' にリセット
   - under_review / published / closed: 編集拒否（400）
4. 更新フィールドをバリデーション
5. UPDATE projects SET ... WHERE id = params.id AND company_id = user.company_id
6. レスポンス: 200 OK + 更新後の project データ
```

### DELETE /api/projects/[id] — 案件削除

```
1. 認証チェック
2. 案件が自社所属であることを確認
3. status が 'draft' のみ削除可（それ以外 → 400）
4. DELETE FROM projects WHERE id = params.id
5. レスポンス: 200 OK + { success: true }
```

### POST /api/projects/[id]/submit — 審査に提出

```
1. 認証チェック + 自社案件確認
2. status が 'draft' であることを確認
3. company.status が 'active' であることを確認
4. 現在の案件データで全必須フィールドのバリデーション
5. UPDATE status = 'under_review'
6. レスポンス: 200 OK + 更新後の project データ
```

### POST /api/projects/[id]/close — 案件締切

```
1. 認証チェック + 自社案件確認
2. status が 'published' であることを確認
3. UPDATE status = 'closed'
4. レスポンス: 200 OK + 更新後の project データ
```

### 入力バリデーション

```typescript
interface CreateProjectInput {
  title: string                       // 必須、1〜200文字
  description: string                 // 提出時必須、1〜5000文字
  requiredJobCategories: string[]     // 提出時必須、最大20件、各最大100文字
  requiredHeadcount: number           // 提出時必須、1〜999
  location: string                    // 提出時必須、1〜500文字
  startDate: string                   // 提出時必須、ISO日付（YYYY-MM-DD）
  endDate: string                     // 提出時必須、ISO日付、startDate以降
  compensation: string                // 提出時必須、1〜1000文字
  requiredQualifications: string[]    // 任意、最大20件、各最大100文字
  requiredExperienceYears: number | null  // 任意、0〜99
  status: 'draft' | 'under_review'   // 必須、バリデーション厳密さを決定
}

interface UpdateProjectInput {
  title?: string
  description?: string
  requiredJobCategories?: string[]
  requiredHeadcount?: number
  location?: string
  startDate?: string
  endDate?: string
  compensation?: string
  requiredQualifications?: string[]
  requiredExperienceYears?: number | null
}
```

**下書き保存時**: `title` のみ必須。他フィールドは任意。
**審査提出時**: 上記「提出時必須」フィールドすべて必須。

**更新不可フィールド（ホワイトリスト方式で除去）:**
- `status` — ステータス遷移は専用エンドポイント経由
- `company_id` — 企業紐付けは変更不可
- `created_by_user_id` — 作成者は変更不可
- `rejection_reason` — 運営のみ設定可能

### ヘルパー関数

`src/lib/projects/helpers.ts`:
- `projectRowToResponse(row)` — DB の snake_case 行を camelCase レスポンスに変換
- 型 `ProjectResponse` — camelCase のレスポンス形状（日付は ISO 文字列）
- `PROJECT_STATUS_LABELS` — ステータスの日本語ラベルマッピング

`src/lib/projects/validation.ts`:
- `normalizeArrayInput(value: unknown): string[]` — 配列フィールドの正規化（trim・空要素除去・重複排除・最大件数適用）。API・フォーム双方で使用。
- `validateCreateProjectInput(body: unknown, isDraft: boolean)` — 作成時バリデーション。空文字列は「未入力」として扱い、提出時は拒否する。数値フィールドの NaN / 非数値チェックを含む。
- `validateUpdateProjectInput(body: unknown)` — 更新時バリデーション（部分更新、最低1フィールド必須）

### レスポンス形式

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
    startDate: string          // ISO日付
    endDate: string            // ISO日付
    compensation: string
    requiredQualifications: string[]
    requiredExperienceYears: number | null
    status: ProjectStatus
    rejectionReason: string | null
    createdAt: string          // ISO日時
    updatedAt: string          // ISO日時
  }
}
```

---

## UI 設計（Task 16）

### ページ構成

| ルート | 目的 | コンポーネント構成 |
|--------|------|-------------------|
| `/projects` | 自社案件一覧 | Server Component（データ取得）+ Client Component（リスト + フィルタ） |
| `/projects/new` | 案件投稿フォーム | Server Component（企業ステータス確認）+ Client Component（フォーム） |
| `/projects/[id]` | 案件詳細 / 編集 | Server Component（データ取得）+ Client Component（詳細表示 or 編集フォーム） |

### コンポーネント構成

```
src/components/projects/
  ProjectList.tsx          — フィルタ付き案件一覧（Client Component）
  ProjectCard.tsx          — 案件カード（Client Component）
  ProjectForm.tsx          — 作成/編集フォーム（Client Component）
  ProjectDetail.tsx        — 案件詳細表示（Client Component）
  ProjectStatusBadge.tsx   — ステータスバッジ
```

### /projects（案件一覧ページ）

```
[ページヘッダー: 案件管理]
[新規投稿ボタン → /projects/new]
  ※ 仮登録企業: ボタン無効化 + "本登録後に案件を投稿できます"

[ステータスフィルタータブ]
  すべて(N) | 下書き(N) | 審査中(N) | 公開(N) | 差し戻し(N) | 締切(N)

[案件カードリスト]
  各カード表示:
  - 案件名
  - ステータスバッジ
  - 所在地
  - 作業期間（startDate 〜 endDate）
  - 報酬条件（切り詰め）
  - 必要人数
  - 更新日
  - [クリック → /projects/[id]]

[空状態: "案件はまだありません"]
```

### /projects/new（案件投稿ページ）

Server Component で `getCurrentUser()` + company.status チェック。
仮登録企業は `/projects` に redirect（Requirement 4.7）。

```
[ページヘッダー: 案件投稿]

[フォームフィールド]
  案件名 *             [input text, maxLength: 200]
  作業内容 *           [textarea, maxLength: 5000]
  必要な職種 *         [カンマ区切りテキスト入力, max 20件]
  必要人数 *           [number input, min: 1, max: 999]
  所在地 *             [input text, maxLength: 500]
  作業開始日 *         [date input]
  作業終了日 *         [date input, >= startDate]
  報酬条件 *           [textarea, maxLength: 1000]
  必要な資格           [カンマ区切りテキスト入力, max 20件]
  経験年数             [number input, min: 0, max: 99]

  * = 審査提出時に必須（下書き保存時は任意）

[アクションボタン]
  [下書き保存]  → POST /api/projects { status: 'draft' }
  [審査に提出]  → POST /api/projects { status: 'under_review' }
    ※ 仮登録企業: 提出ボタン無効化
```

配列フィールド（職種、資格）はカンマ区切りテキスト入力で実装する。
UIライブラリなしで複雑なタグ入力を避け、usable なレベルを維持する。

### /projects/[id]（案件詳細・編集ページ）

**閲覧モード（デフォルト）:**

```
[ページヘッダー: 案件詳細]
[ステータスバッジ]
[差し戻し理由バナー]  ← status=rejected のみ
  "差し戻し理由: {rejectionReason}"
  背景: red-50, ボーダー: red-200

[案件情報]
  案件名 / 作業内容 / 職種 / 人数 / 所在地 / 期間 / 報酬 / 資格 / 経験年数 / 投稿日 / 更新日

[アクションボタン]  ← ステータスに応じて表示
  draft:        [編集] [審査に提出] [削除]
  rejected:     [再編集] [削除]
  published:    [締切にする]
  under_review: アクションなし（"審査中です"メッセージ）
  closed:       アクションなし
```

**編集モード:**

```
[/projects/new と同じフォーム、現在値でプリフィル]
[アクションボタン]
  [保存]    → PATCH /api/projects/[id]
  [審査に提出] → PATCH + POST /api/projects/[id]/submit
  [キャンセル] → 閲覧モードに戻る
```

### ステータスバッジの色分け

| ステータス | 日本語ラベル | カラー | Tailwind クラス |
|-----------|------------|--------|----------------|
| draft | 下書き | グレー | `bg-gray-100 text-gray-700` |
| under_review | 審査中 | イエロー | `bg-yellow-100 text-yellow-700` |
| published | 公開 | グリーン | `bg-green-100 text-green-700` |
| rejected | 差し戻し | レッド | `bg-red-100 text-red-700` |
| closed | 締切 | スレートグレー | `bg-slate-100 text-slate-700` |

---

## 影響範囲

### 新規作成ファイル

| ファイル | 目的 |
|---------|------|
| **API レイヤー（Task 15）** | |
| `src/app/api/projects/route.ts` | POST（作成）+ GET（一覧） |
| `src/app/api/projects/[id]/route.ts` | GET（詳細）+ PATCH（更新）+ DELETE（削除） |
| `src/app/api/projects/[id]/submit/route.ts` | POST（審査に提出） |
| `src/app/api/projects/[id]/close/route.ts` | POST（案件締切） |
| `src/lib/projects/helpers.ts` | `projectRowToResponse()`、型定義、ステータスラベル |
| `src/lib/projects/validation.ts` | 入力バリデーション関数 |
| **UI レイヤー（Task 16）** | |
| `src/app/projects/page.tsx` | 案件一覧ページ（Server Component） |
| `src/app/projects/layout.tsx` | projects セクションレイアウト |
| `src/app/projects/new/page.tsx` | 案件投稿ページ（Server Component シェル） |
| `src/app/projects/[id]/page.tsx` | 案件詳細・編集ページ（Server Component シェル） |
| `src/components/projects/ProjectList.tsx` | フィルタ付き案件一覧（Client Component） |
| `src/components/projects/ProjectCard.tsx` | 案件カード（Client Component） |
| `src/components/projects/ProjectForm.tsx` | 作成/編集フォーム（Client Component） |
| `src/components/projects/ProjectDetail.tsx` | 案件詳細表示（Client Component） |
| `src/components/projects/ProjectStatusBadge.tsx` | ステータスバッジ |
| **テスト** | |
| `src/__tests__/unit/projects/validation.test.ts` | バリデーション関数テスト |
| `src/__tests__/unit/projects/helpers.test.ts` | ヘルパー関数テスト |
| `src/__tests__/integration/projects/crud.test.ts` | API 統合テスト |

### 変更ファイル

なし。既存ファイルの変更は不要。ミドルウェアは既に `/projects` を保護済み。

---

## 実装ステップ

### Step 1: プロジェクトヘルパー関数

**ファイル:** `src/lib/projects/helpers.ts`

- `projectRowToResponse(row)` — DB snake_case → camelCase レスポンス変換
- 型 `ProjectResponse` — camelCase レスポンス形状
- `PROJECT_STATUS_LABELS` — ステータスの日本語ラベル定数

**検証:** 型チェック通過。

**コミットポイント:** `feat: add project helper functions`

### Step 2: プロジェクトバリデーション・正規化関数

**ファイル:** `src/lib/projects/validation.ts`

- `normalizeArrayInput(value: unknown): string[]` — 配列正規化（trim・空要素除去・重複排除）
- `validateCreateProjectInput(body, isDraft)` — 作成バリデーション
- `validateUpdateProjectInput(body)` — 更新バリデーション

**テスト:** `src/__tests__/unit/projects/validation.test.ts`
- 正常入力通過（下書き / 提出モード）
- 提出モードで必須フィールド欠如 → エラー
- 下書きモードで title のみ → 通過
- 文字数制限超過 → エラー
- 日付バリデーション（endDate >= startDate）
- 配列制限（最大20件）
- 配列正規化: `["  大工 ", "", " 電気工事 ", "大工"]` → `["大工", "電気工事"]`
- 空更新拒否
- ホワイトリスト外フィールド除去
- 空文字列は「未入力」: 提出時に description="" → エラー
- 数値フィールド: `""`, `NaN`, `"abc"` → エラー
- `requiredHeadcount: 0` → エラー（最小 1）
- `requiredExperienceYears: -1` → エラー（最小 0）

**検証:** 単体テスト全通過。

**コミットポイント:** `feat: add project input validation and normalization functions`

### Step 3: POST /api/projects + GET /api/projects

**ファイル:** `src/app/api/projects/route.ts`

POST:
1. 認証チェック（getCurrentUser + phone_verified + company_id）
2. DB で company.status = 'active' 確認（Req 4.7: 下書き含む全作成をブロック）
3. バリデーション（isDraft フラグで厳密さ切替）+ 配列正規化
4. INSERT + レスポンス 201

GET:
1. 認証チェック
2. ?status クエリパラメータでフィルタ
3. company_id = user.company_id で絞り込み
4. updated_at DESC ソート

**検証:** curl テスト（下書き作成、提出作成、一覧取得、フィルタ）。

**コミットポイント:** `feat: implement project creation and list API`

### Step 4: GET/PATCH/DELETE /api/projects/[id]

**ファイル:** `src/app/api/projects/[id]/route.ts`

GET: 案件取得（自社 = 全フィールド、他社 = 404。他社 published はタスク 17 で対応）
PATCH: draft / rejected のみ編集可。rejected は draft にリセット。ホワイトリスト方式。
DELETE: draft のみ削除可。

**検証:** curl テスト。

**コミットポイント:** `feat: implement project detail, update, and delete API`

### Step 5: POST /api/projects/[id]/submit + /close

**ファイル:**
- `src/app/api/projects/[id]/submit/route.ts`
- `src/app/api/projects/[id]/close/route.ts`

submit: draft → under_review（company.status=active 必須、全フィールドバリデーション）
close: published → closed

**検証:** curl テスト。

**コミットポイント:** `feat: add project submit and close action endpoints`

### Step 6: API 統合テスト

**ファイル:** `src/__tests__/integration/projects/crud.test.ts`

| テスト | 検証内容 |
|--------|---------|
| 下書き作成 | 201、status=draft、company_id 設定 |
| 提出作成 | 201、status=under_review |
| 仮登録企業で下書き作成ブロック | 403（Req 4.7） |
| 仮登録企業で提出ブロック | 403 |
| バリデーションエラー | 400 |
| 未認証 | 401 |
| 企業未所属 | 403 |
| 自社案件一覧 | 200、自社案件のみ |
| ステータスフィルタ | フィルタ結果 |
| 自社案件取得 | 200、全フィールド |
| 存在しない ID | 404 |
| 下書き更新 | 200、フィールド更新 |
| 差し戻し案件更新 | 200、status が draft にリセット |
| 公開案件更新ブロック | 400 |
| 他社案件更新ブロック | 404 |
| 下書き削除 | 200 |
| 非下書き削除ブロック | 400 |
| 下書き提出 | 200、status=under_review |
| 仮登録企業で提出ブロック | 403 |
| 必須フィールド不足で提出 | 400 |
| 公開案件締切 | 200、status=closed |
| 非公開案件締切ブロック | 400 |

**検証:** 全テスト通過。

**コミットポイント:** `test: add project CRUD API integration tests`

ここでコミット＆セッション区切り可能。

---

### Step 7: ProjectStatusBadge コンポーネント

**ファイル:** `src/components/projects/ProjectStatusBadge.tsx`

ステータスに基づく色分けバッジ。

**検証:** 型チェック通過。

### Step 8: 案件一覧ページ

**ファイル:**
- `src/app/projects/layout.tsx` — レイアウトラッパー
- `src/app/projects/page.tsx` — Server Component（DB 直接取得）
- `src/components/projects/ProjectList.tsx` — Client Component（タブフィルタ + カードリスト）
- `src/components/projects/ProjectCard.tsx` — Client Component（個別カード）

**Server Component の認可ガード:**
```typescript
// page.tsx 冒頭で認可チェック（ミドルウェアと二重だが安全側に倒す）
const user = await getCurrentUser()
if (!user || !user.phone_verified || !user.company_id) {
  redirect('/auth/login')
}
```

**DB アクセス:** `createAdminClient()` を使用（service_role、RLS バイパス）。
`cookies()` を参照するため Next.js は自動的に dynamic rendering を適用（キャッシュなし）。

Server Component で DB から直接案件一覧と企業ステータスを取得し、Client Component に渡す。
ProjectList はステータスタブ、件数バッジ、「新規投稿」ボタン、空状態表示を含む。
仮登録企業の場合、「新規投稿」ボタンを非表示 or 無効化し、メッセージを表示。

**検証:** ページ表示確認。レスポンシブ確認。

**コミットポイント:** `feat: add project list page with status filter tabs`

### Step 9: 案件投稿フォーム

**ファイル:**
- `src/app/projects/new/page.tsx` — Server Component シェル
- `src/components/projects/ProjectForm.tsx` — Client Component

フォーム仕様:
- `mode: 'create' | 'edit'` プロパティ
- `initialData?: ProjectResponse` プロパティ（編集モード用）
- 「下書き保存」「審査に提出」2つのサブミットボタン
- 仮登録企業: フォームページ自体にアクセスブロック（Server Component で redirect）
- フィールドごとのエラー表示
- 送信中のローディング / 無効化状態
- 成功時: `router.push('/projects')` or `router.push('/projects/[id]')`
- 日付入力: `<input type="date">`（モバイルネイティブピッカー活用）
- 配列フィールド: カンマ区切りテキスト入力。送信前に `normalizeArrayInput()` で正規化
- 二重送信防止: fetch 中はボタン無効化

**クライアントサイドバリデーションの具体ルール（サーバーと完全一致）:**
- 文字数制限: title(200), description(5000), location(500), compensation(1000), 配列要素(100)
- 必須チェック: 空文字列・空白のみは「未入力」扱い（`.trim().length === 0`）
- 数値変換: `parseInt(value, 10)` → `isNaN()` なら「数値を入力してください」エラー
- 数値範囲: headcount(1-999), experienceYears(0-99)
- 日付: endDate >= startDate（文字列比較 `'2026-03-01' >= '2026-02-28'`）
- 配列: `normalizeArrayInput()` 適用後に max 20 件チェック
- 下書き時: title のみチェック。他フィールドのエラーは表示しない
- 提出時: 全必須フィールドをチェック。エラーがあればフォーム送信をブロック

**検証:** フォーム表示・バリデーション・送信確認。

**コミットポイント:** `feat: add project creation form with draft and submit modes`

### Step 10: 案件詳細・編集ページ

**ファイル:**
- `src/app/projects/[id]/page.tsx` — Server Component シェル
- `src/components/projects/ProjectDetail.tsx` — Client Component

仕様:
- 全フィールド表示
- 差し戻し理由バナー（rejected 時、赤背景で強調）
- ステータスに応じたアクションボタン
- 編集ボタン: ProjectForm を `mode='edit'` + `initialData` で表示
- 削除: 確認ダイアログ（`confirm()`）
- 締切: 確認ダイアログ
- 提出: 確認ダイアログ + API 呼び出し
- 全アクションにローディング状態

**検証:** 詳細ページ表示確認。全アクション動作確認。

**コミットポイント:** `feat: add project detail page with edit, delete, submit, close actions`

### Step 11: 最終検証（セルフレビューループ）

```bash
npm run lint
npm run type-check
npm run test
npm run build
```

- diff レビュー（デバッグコード、ハードコード値、スコープ確認）
- レスポンシブ確認（モバイル / タブレット / デスクトップ）
- codex-delegate --role code-reviewer --full-auto

---

## エラーハンドリング

| エラーケース | HTTP ステータス | メッセージ |
|-------------|----------------|-----------|
| 未認証 | 401 | Unauthorized |
| SMS 未認証 | 403 | Phone verification required |
| 企業未所属 | 403 | Company membership required |
| 仮登録企業で提出 | 403 | 本登録企業のみ案件を投稿できます |
| バリデーションエラー | 400 | 具体的フィールドエラー |
| 編集不可ステータス | 400 | この案件は編集できません |
| 削除不可（非下書き） | 400 | 下書きの案件のみ削除できます |
| 締切不可（非公開） | 400 | 公開中の案件のみ締切にできます |
| 案件不存在 | 404 | Project not found |
| UUID 形式不正 | 404 | Project not found（DB エラーを catch） |
| DB エラー | 500 | Failed to create/update project |

---

## セキュリティ考慮事項

1. **認証・認可**: 全エンドポイントで JWT 検証、phone_verified、company 所属チェック
2. **企業所有権**: `company_id = user.company_id` で絞り込み。他社の非公開案件にアクセス不可
3. **企業ステータス確認**: 仮登録企業の投稿ブロックは DB クエリ（JWT に company status は含まれない）
4. **ホワイトリスト更新**: PATCH はホワイトリスト方式。status, company_id, rejection_reason はユーザー変更不可
5. **ステータス遷移の強制**: 有効な遷移のみ許可。ユーザーは published / rejected を直接設定不可
6. **入力バリデーション**: サーバーサイドで全フィールド検証。クライアントサイドは UX のみ
7. **削除制限**: 下書きのみ削除可。提出済み / 公開済みのデータ損失を防止

---

## テスト計画

### 単体テスト（Vitest）

| テストスイート | 検証内容 |
|--------------|---------|
| `validation.test.ts` | 作成バリデーション（下書き / 提出）、更新バリデーション、日付ロジック、配列制限、ホワイトリスト |
| `helpers.test.ts` | snake→camel 変換、null 処理、配列処理、日付変換 |

### 統合テスト（Vitest + Supabase ローカル）

Step 6 の表を参照（20+ テストケース）。

### 手動検証（開発環境）

1. `/projects` — 空状態表示
2. 「新規投稿」クリック → フォーム表示
3. 下書き保存 → 一覧に「下書き」バッジで表示
4. 下書き開く → 編集 → 保存 → 変更反映
5. 下書きを審査に提出 → 「審査中」に変更
6. 審査中案件の編集 → ブロック確認
7. DB 直接更新で差し戻しシミュレーション → 「差し戻し」バッジ + 理由表示
8. 差し戻し案件を再編集 → 「下書き」にリセット
9. DB 直接更新で公開シミュレーション → 「公開」バッジ + 「締切にする」ボタン
10. 公開案件を締切 → 「締切」に変更
11. 仮登録企業: 「新規投稿」ボタン無効化 / 提出ブロック
12. モバイルレスポンシブ確認

---

## リスクとロールバック

| リスク | 軽減策 |
|--------|--------|
| Task 8 Company CRUD API 未実装 | API テストは DB 直接セットアップ。UI の Server Component は DB 直接読み取り。`/api/companies/[id]` に依存しない |
| 下書きで不完全データが DB に入る | NOT NULL カラムには空文字列 / デフォルト値を使用。下書きデータは自社のみ表示のため安全。仮登録企業は作成自体をブロック（Req 4.7） |
| ステータス遷移のレースコンディション | UPDATE WHERE 句でステータスチェック。同時操作は一方のみ成功（安全） |
| DATE 型のタイムゾーン問題 | DATE は時間成分なし。ISO 日付文字列（YYYY-MM-DD）をそのまま保存。タイムゾーン問題なし |
| `src/components/` ディレクトリ不存在 | 最初のコンポーネント作成時に自動作成 |

**ロールバック:** 各ステップで個別コミットのため `git revert` で段階的に除去可能。DB マイグレーション不要（projects テーブルは既存）。

---

## 見送った案

### 案 A: RLS 経由でアクセス制御（anon client 使用）

RLS ポリシーが既に設定されているため、anon client でアクセス制御を完結させる案。

**見送り理由:**
- Task 8 で確立されたパターンと一貫性を保つ
- 企業ステータスチェック（provisional ブロック）はアプリケーション層で行う必要がある
- エラーレスポンスの細かい制御（403 vs 404）が必要

### 案 B: フォームライブラリ（react-hook-form / zod）導入

**見送り理由:**
- Task 8 でインラインバリデーションパターンが確立済み
- CLAUDE.md「ユーザーとの合意なしにライブラリを変更するな」に準拠
- 現時点のフォーム数で外部ライブラリは過剰

### 案 C: タグ入力の専用コンポーネント

職種・資格の入力に専用タグ入力コンポーネント（autocomplete + chip）を実装する案。

**見送り理由:**
- UIライブラリなしでの複雑なコンポーネント実装はコスト大
- カンマ区切りテキスト入力で最低限の usability を確保
- 将来的に UIライブラリ導入時にアップグレード可能

---

## 未決事項

1. **職種のプリセットリスト**: `required_job_categories` に定義済みの建設業職種リストを使うか、自由入力か。本 Plan では自由入力（`TEXT[]`）。プリセットリストはドロップダウン / セレクトで将来追加可能。
2. **報酬フォーマットの構造化**: DB の `compensation` は `TEXT`。「日当○○円」「月給○○円」等の構造化フォーマットは将来の拡張。
3. **審査中の編集可否**: 本 Plan では審査中の編集をブロック。代替案として「編集すると draft にリセット」があるが、運営がレビュー中のバージョンが変わる混乱を避けるため現方式を採用。
4. **ページネーション**: 初期リリースでは全件取得。企業あたり100件超の案件が出た段階でカーソルベースのページネーションを追加。

---

## Codex レビュー結果（2026-03-13）

### 初回レビュー: NEEDS WORK

**指摘事項と対応:**

| # | 指摘 | 対応 |
|---|------|------|
| 1 | Requirement 4.7 との整合: 仮登録企業の下書き作成を許可するか未明確 | 「前提条件・制約」に明文化。仮登録企業は下書き含む全ての案件作成をブロック。API（POST 全体で company.status チェック）とUI（/projects/new を redirect）で一致 |
| 2 | Server Component 側の認可ガード未具体化 | Step 8 に Server Component の認可チェックコードを追加。`getCurrentUser()` + `phone_verified` + `company_id` チェック。`cookies()` 参照で dynamic rendering 自動適用。/projects/new では company.status も確認 |
| 3 | 入力正規化（配列の trim・空要素除去・重複排除）未明示 | `normalizeArrayInput()` を validation.ts に追加。Step 2 に正規化テストケース追加。POST の手順にも正規化を明記 |
| 4 | Step 8 の DB クライアントとキャッシュ挙動が不明確 | `createAdminClient()` 使用を明記。`cookies()` 参照による dynamic rendering 自動適用を明記 |
| 5 | クライアントサイドバリデーションの具体ルールが曖昧 | Step 9 にバリデーションルール詳細を追加（文字数・空文字・数値変換・配列正規化・下書き/提出の差分） |
| 6 | 空文字・NaN の扱い未記載 | バリデーションに空文字列=未入力、NaN/非数値=エラーを明記。テストケースにも追加 |
| 7 | GET /api/projects/[id] の他社 published アクセスが Task 16 スコープ外で不整理 | 本タスクでは自社案件のみ。他社 published はタスク 17 で対応と明記 |

---

## 実装 PR

_（実装後に記載）_
