# Task 14: 対応可能日程管理実装 Plan

**日付:** 2026-03-13
**タグ:** user, availability, schedule, calendar, api, ui
**ステータス:** Draft（codex レビュー指摘反映済み）

---

## 背景 / 目的

建設円陣アプリのユーザープロフィール機能の一部として、対応可能日程の登録・管理機能を実装する。
ユーザーが自分の空き日程をカレンダー形式で設定でき、企業・ユーザー検索（タスク 18）で
「対応可能日程」による絞り込みに使われるデータ基盤となる。

本 Plan は task.md のタスク 14（対応可能日程管理実装）をカバーする。

> **注**: task.md の `[x]` マークは計画テンプレートの形式であり、実装完了を意味しない。

## 非ゴール（今回やらないこと）

- ユーザープロフィール CRUD API / 画面（タスク 12）
- 施工実績管理 API / 画面（タスク 13）
- 他ユーザーの対応可能日程取得 API（タスク 18 — 企業・ユーザー検索で実装）
- 案件の作業期間と対応可能日程のマッチングロジック（タスク 18-19 のスコープ）
- 日程の繰り返し設定（曜日指定で毎週自動登録など — 要件外）
- プッシュ通知・リマインダー（要件外）

## 関連する過去 plan

- [2026-03-12_phase1-foundation.md](./2026-03-12_phase1-foundation.md)
  - DB スキーマ作成済み: `user_availability` テーブル、UNIQUE(user_id, available_date) 制約
  - RLS ポリシー設定済み: SELECT 全ユーザー可、INSERT/UPDATE/DELETE 自分のみ
  - インデックス未作成（user_availability 用の明示的インデックスは定義なし — user_id FK インデックスのみ）
  - Supabase クライアント（admin / server / browser）設定済み
- [2026-03-12_line-login.md](./2026-03-12_line-login.md)
  - JWT セッション管理実装済み（jose ライブラリ）
  - `getCurrentUser()` / `requireAuth()` ヘルパー実装済み
  - ミドルウェア実装済み（`/profile` はPROTECTED_ROUTES に含まれる）
- [2026-03-13_task8-company-crud-api.md](./2026-03-13_task8-company-crud-api.md)
  - API Route の認証パターン確立: `getCurrentUser()` + phone_verified チェック
  - admin client（service_role）使用パターン確立
  - インラインバリデーション（zod 未導入）パターン確立

## 前提条件・制約

- requirements.md / design.md からの逸脱禁止
- DB スキーマは design.md 準拠で作成済み（`user_availability` テーブル）
- API Routes は `getCurrentUser()` で認証を行う（タスク 8 で確立したパターン）
- DB 操作は `createAdminClient()`（service_role）を使用（RLS バイパス、タスク 8 と統一）
- 外部ライブラリの追加はユーザーの合意なしに行わない（カレンダーは自作）
- ミドルウェアで `/profile` 配下はPROTECTED_ROUTES（認証済み + SMS認証済み + 企業所属が必須）

---

## 設計方針

### design.md との整合: `DateRange[]` vs `string[]`

design.md の `updateAvailability(userId: string, dates: DateRange[])` は
日付範囲の配列を受け取るシグネチャだが、DB スキーマ（`user_availability`）は
個別の `available_date DATE` を保存する設計である。

本 Plan では DB スキーマに合わせて `string[]`（YYYY-MM-DD 配列）を採用する。
理由:
- DB の UNIQUE(user_id, available_date) は個別日付前提
- カレンダー UI は日単位の選択が自然
- DateRange の展開（開始日〜終了日 → 個別日付）はクライアント側で行えば十分
- design.md の `DateRange[]` はインターフェース設計の方向性であり、
  API の具体的な実装は DB スキーマと UX に合わせて最適化してよい

> **注**: design.md からの逸脱ではなく、DB スキーマ（design.md 内で定義）と
> インターフェース設計の間の解釈の最適化。将来 DateRange 対応が必要な場合は
> クライアント側ヘルパーまたは追加エンドポイントで対応する。

### タイムゾーン方針

日付の「当日」判定は **JST（Asia/Tokyo, UTC+9）** を基準とする。

- サーバー側の過去日付チェックは JST で `new Date()` を評価
- DB の `available_date` は DATE 型（時刻なし）のため TZ の影響を受けない
- クライアント側は `Intl.DateTimeFormat('ja-JP')` で JST 表示

```typescript
function getTodayJST(): string {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' })
  // 'sv-SE' locale は YYYY-MM-DD 形式を返す
}
```

### API エンドポイント一覧

| メソッド | パス | 目的 | 認証要件 |
|---------|------|------|---------|
| GET | `/api/users/me/availability` | 自分の対応可能日程取得 | 認証済み + SMS認証済み + 企業所属 |
| POST | `/api/users/me/availability` | 日程登録（バッチ追加） | 認証済み + SMS認証済み + 企業所属 |
| DELETE | `/api/users/me/availability` | 日程削除（バッチ削除） | 認証済み + SMS認証済み + 企業所属 |

> **`/api/users/[id]/availability`（他ユーザーの日程取得）は非ゴール。**
> タスク 18（企業・ユーザー検索）で検索結果に含める形で実装する。

### 認証・認可パターン

タスク 8 で確立したパターンを踏襲する。

```typescript
// 全エンドポイント共通
const user = await getCurrentUser()
if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
if (!user.phone_verified) {
  return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
}
if (!user.company_id) {
  return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
}
```

**company_id チェックについて:**

requirements.md Requirement 3 の User Story は「企業に所属するユーザー」が前提である。
しかし、対応可能日程はユーザー個人の属性（`user_availability.user_id`）であり、
企業所属は日程データの意味的な前提ではなく、アプリ利用の前提である。

この前提はミドルウェアで担保されている:
- `/profile` はPROTECTED_ROUTES に含まれる
- PROTECTED_ROUTES は `company_id !== null` を要求する
- したがって UI 経由のアクセスは企業所属ユーザーのみ

API レベルでも明示的に `company_id` チェックを入れ、防御的に実装する:

```typescript
if (!user.company_id) {
  return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
}
```

これにより、ミドルウェアを経由しない直接 API 呼び出しでも
requirements.md の前提（企業所属ユーザー）が担保される。

### GET /api/users/me/availability

自分の対応可能日程を取得する。

```
GET /api/users/me/availability?from=2026-03-01&to=2026-03-31
→ 200 { dates: ["2026-03-05", "2026-03-10", "2026-03-15"] }
```

**クエリパラメータ:**
- `from` (任意): 取得開始日（YYYY-MM-DD）。省略時は当日（JST）
- `to` (任意): 取得終了日（YYYY-MM-DD）。省略時は `from` + 365 日

**from/to バリデーション:**
- YYYY-MM-DD 形式であること（不正形式は 400 エラー）
- `from <= to` であること（逆転は 400 エラー）
- `to - from` が最大 365 日以内であること（過大な範囲は 400 エラー）
- 片方のみ指定された場合: 省略側にデフォルト値を適用

**取得上限:** 最大 365 件。これはバリデーション（最大 365 日範囲）で自然に制約される。
ページングは現時点では不要（365 日 × 1 レコード = 軽量）。
将来的にデータ構造が変わった場合はタスク 18 で再検討。

**レスポンス:**
```typescript
{
  dates: string[]  // ISO 8601 日付文字列（YYYY-MM-DD）の配列、昇順ソート
}
```

### POST /api/users/me/availability

日程を追加登録する。既に登録済みの日付は無視する（冪等）。

```
POST /api/users/me/availability
Body: { dates: ["2026-03-05", "2026-03-10"] }
→ 201 { added: 2 }
```

**リクエストボディ:**
```typescript
{
  dates: string[]  // YYYY-MM-DD 形式の日付文字列配列
}
```

**制約:**
- 1 リクエストあたり最大 93 日分（約 3 ヶ月分 — カレンダー UI の実用範囲）
- 過去の日付は登録不可（当日以降のみ）
- `dates` が空配列の場合は 400 エラー
- DB の UNIQUE(user_id, available_date) 制約により重複は `ON CONFLICT DO NOTHING` で無視

**SQL:**
```sql
INSERT INTO user_availability (user_id, available_date)
VALUES ($1, $2), ($1, $3), ...
ON CONFLICT (user_id, available_date) DO NOTHING
```

### DELETE /api/users/me/availability

指定した日程を削除する。

```
DELETE /api/users/me/availability
Body: { dates: ["2026-03-05"] }
→ 200 { deleted: 1 }
```

**リクエストボディ:**
```typescript
{
  dates: string[]  // YYYY-MM-DD 形式の日付文字列配列
}
```

**制約:**
- 1 リクエストあたり最大 93 日分
- `dates` が空配列の場合は 400 エラー
- 存在しない日付を指定してもエラーにならない（冪等）

### 入力バリデーション

```typescript
interface AvailabilityInput {
  dates: string[]  // YYYY-MM-DD 形式、1〜93 件
}

function validateAvailabilityInput(body: unknown): AvailabilityInput | { error: string }
```

バリデーション項目:
1. `body` がオブジェクトであること
2. `dates` が配列であること
3. `dates` が空でないこと（1 件以上）
4. `dates` が 93 件以下であること
5. 各要素が `YYYY-MM-DD` 形式の有効な日付文字列であること
6. 重複する日付がないこと（クライアントバグ防止）

POST 時の追加バリデーション:
7. 過去の日付が含まれていないこと（当日は許可、JST 基準で判定）

**共通ユーティリティ関数（同ファイルに定義）:**

```typescript
function getTodayJST(): string              // JST の今日を "YYYY-MM-DD" で返す
function isValidDateString(s: string): boolean  // YYYY-MM-DD 形式 + 実在日チェック
function daysBetween(from: string, to: string): number  // 日数差
function addDays(dateStr: string, days: number): string  // 日付加算
```

### レスポンス形式

**成功時（GET）:**
```typescript
{ dates: string[] }
```

**成功時（POST）:**
```typescript
{ added: number }  // 実際に追加された件数（重複分は除外）
```

**成功時（DELETE）:**
```typescript
{ deleted: number }  // 実際に削除された件数
```

**エラー時:**
```typescript
{ error: string }
```

### カレンダー UI コンポーネント

#### コンポーネント構成

```
src/components/
├── availability/
│   ├── AvailabilityCalendar.tsx     # メインカレンダーコンポーネント（月表示）
│   └── AvailabilityPage.tsx         # ページコンポーネント（API 連携 + 状態管理）

src/app/profile/availability/
└── page.tsx                         # Next.js ページ（AvailabilityPage をレンダリング）
```

#### AvailabilityCalendar コンポーネント

**Props:**
```typescript
interface AvailabilityCalendarProps {
  year: number
  month: number  // 1-12
  selectedDates: Set<string>  // "YYYY-MM-DD" 形式
  onDateToggle: (date: string) => void
  loading?: boolean
}
```

**UI 仕様:**
- **ヘッダー:** 「← 2026年3月 →」（前月/次月ナビゲーション）
- **曜日行:** 日 月 火 水 木 金 土
- **日付グリッド:** 7列 × 4-6行
- **セル状態:**
  - デフォルト（未選択）: 白背景
  - 選択済み（対応可能）: プライマリカラー背景 + 白テキスト
  - 今日: ボーダー付き
  - 過去の日付: グレーアウト、タップ不可
  - 他月の日付: 非表示（空セル）
- **タップ操作:** 日付セルをタップで選択/解除をトグル
- **レスポンシブ:** モバイルファースト。セルサイズはタップしやすい最小 44px × 44px

**実装方針:**
- 外部ライブラリ不使用。ネイティブ `Date` API + Tailwind CSS で構築
- `use client` コンポーネント（ユーザー操作を伴うため）
- 月の日数計算・曜日計算はユーティリティ関数に分離

#### AvailabilityPage コンポーネント

**状態管理:**
```typescript
const [currentYear, setCurrentYear] = useState(now.getFullYear())
const [currentMonth, setCurrentMonth] = useState(now.getMonth() + 1)
const [selectedDates, setSelectedDates] = useState<Set<string>>(new Set())
const [loading, setLoading] = useState(true)
const [saving, setSaving] = useState(false)
```

**API 連携フロー:**
1. 月変更時: GET で当月の日程を取得 → `selectedDates` を更新
2. 日付タップ時:
   - 未選択 → 選択: POST で追加 → 成功したら `selectedDates` に追加
   - 選択済み → 解除: DELETE で削除 → 成功したら `selectedDates` から削除
3. API エラー時: トースト通知でエラー表示、`selectedDates` を元に戻す（楽観的更新の巻き戻し）

**楽観的更新の実装パターン:**

```typescript
async function handleDateToggle(dateStr: string) {
  const wasSelected = selectedDates.has(dateStr)
  // 1. 即座に UI を更新（楽観的）
  const prevDates = new Set(selectedDates)
  if (wasSelected) {
    selectedDates.delete(dateStr)
  } else {
    selectedDates.add(dateStr)
  }
  setSelectedDates(new Set(selectedDates))

  // 2. API 呼び出し
  try {
    if (wasSelected) {
      await fetch('/api/users/me/availability', { method: 'DELETE', body: JSON.stringify({ dates: [dateStr] }) })
    } else {
      await fetch('/api/users/me/availability', { method: 'POST', body: JSON.stringify({ dates: [dateStr] }) })
    }
  } catch {
    // 3. 失敗時は保存しておいた prevDates に巻き戻す
    setSelectedDates(prevDates)
    // TODO: エラー通知（トースト等）
  }
}
```

- `prevDates` を API 呼び出し前にキャプチャし、失敗時に復元する
- 並行トグル（同じ日付を連打）は `saving` フラグで制御し、二重送信を防止

#### ページ配置

`/profile/availability` に配置。ミドルウェアの `/profile` ルート保護により、
認証済み + SMS認証済み + 企業所属ユーザーのみアクセス可能。

---

## 影響範囲

### 新規作成ファイル

| ファイル | 目的 |
|---------|------|
| `src/app/api/users/me/availability/route.ts` | GET / POST / DELETE API エンドポイント |
| `src/lib/availability/validation.ts` | 入力バリデーション + 日付ユーティリティ（isValidDateString, daysBetween, addDays, getTodayJST） |
| `src/lib/availability/calendar-utils.ts` | カレンダー表示用ユーティリティ（getDaysInMonth, getFirstDayOfWeek, formatDate, isToday, isPastDate） |
| `src/components/availability/AvailabilityCalendar.tsx` | カレンダー UI コンポーネント |
| `src/components/availability/AvailabilityPage.tsx` | ページコンポーネント（API 連携 + 状態管理） |
| `src/app/profile/availability/page.tsx` | Next.js ページ |

### 変更ファイル

なし。既存ファイルの変更は不要。

### テストファイル（新規作成）

| ファイル | 内容 |
|---------|------|
| `src/__tests__/unit/availability/validation.test.ts` | バリデーション関数の単体テスト |
| `src/__tests__/unit/availability/calendar.test.ts` | カレンダーユーティリティの単体テスト |
| `src/__tests__/integration/availability/crud.test.ts` | 対応可能日程 API の統合テスト |

---

## 実装ステップ

### Step 1: バリデーション関数

`src/lib/availability/validation.ts`:
- `validateAvailabilityInput(body: unknown, options?: { allowPastDates?: boolean }): AvailabilityInput | { error: string }`

テスト: `src/__tests__/unit/availability/validation.test.ts`
- 正常な入力の通過
- `dates` が配列でない場合にエラー
- 空配列でエラー
- 93 件超過でエラー
- 不正な日付形式（YYYY/MM/DD, 2026-13-01, 2026-02-30 等）でエラー
- 重複日付でエラー
- 過去日付でエラー（`allowPastDates: false` 時、JST 基準）
- 過去日付を許可（`allowPastDates: true` 時 — DELETE 用）
- `isValidDateString`: 正常/不正パターン
- `daysBetween`: 日数差計算
- `getTodayJST`: JST 基準で今日の日付を返すこと

**検証**: テスト全通過。

**コミット可能ポイント**: `feat: add availability date validation`

### Step 2: GET /api/users/me/availability

`src/app/api/users/me/availability/route.ts`:

```typescript
export async function GET(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  const { searchParams } = new URL(request.url)
  const fromParam = searchParams.get('from')
  const toParam = searchParams.get('to')

  // from/to バリデーション + デフォルト値
  const today = getTodayJST()
  const from = fromParam ?? today
  const to = toParam ?? addDays(from, 365)

  if (!isValidDateString(from) || !isValidDateString(to)) {
    return NextResponse.json({ error: 'Invalid date format (YYYY-MM-DD)' }, { status: 400 })
  }
  if (from > to) {
    return NextResponse.json({ error: 'from must be <= to' }, { status: 400 })
  }
  if (daysBetween(from, to) > 365) {
    return NextResponse.json({ error: 'Date range must not exceed 365 days' }, { status: 400 })
  }

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('user_availability')
    .select('available_date')
    .eq('user_id', user.user_id)
    .gte('available_date', from)
    .lte('available_date', to)
    .order('available_date', { ascending: true })

  if (error) {
    console.error('Failed to fetch availability:', error)
    return NextResponse.json({ error: 'Failed to fetch availability' }, { status: 500 })
  }

  return NextResponse.json({
    dates: (data ?? []).map((row) => row.available_date),
  })
}
```

`isValidDateString`, `daysBetween`, `addDays` はバリデーション関数と共に
`src/lib/availability/validation.ts` に定義する。

**検証**: from/to パラメータあり/なし/不正形式/逆転/365日超過の各パターンを確認。

### Step 3: POST /api/users/me/availability

同ファイルに追加:

```typescript
export async function POST(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }
  const validated = validateAvailabilityInput(body, { allowPastDates: false })
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  const supabase = createAdminClient()
  const rows = validated.dates.map((date) => ({
    user_id: user.user_id,
    available_date: date,
  }))

  const { data, error } = await supabase
    .from('user_availability')
    .upsert(rows, { onConflict: 'user_id,available_date', ignoreDuplicates: true })
    .select('id')

  if (error) {
    console.error('Failed to add availability:', error)
    return NextResponse.json({ error: 'Failed to add availability' }, { status: 500 })
  }

  return NextResponse.json({ added: data?.length ?? 0 }, { status: 201 })
}
```

**検証**: 新規登録・重複登録（冪等性）の確認。

### Step 4: DELETE /api/users/me/availability

同ファイルに追加:

```typescript
export async function DELETE(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }
  const validated = validateAvailabilityInput(body, { allowPastDates: true })
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('user_availability')
    .delete()
    .eq('user_id', user.user_id)
    .in('available_date', validated.dates)
    .select('id')

  if (error) {
    console.error('Failed to delete availability:', error)
    return NextResponse.json({ error: 'Failed to delete availability' }, { status: 500 })
  }

  return NextResponse.json({ deleted: data?.length ?? 0 })
}
```

**検証**: 存在する日付の削除・存在しない日付の削除（冪等性）の確認。

**コミット可能ポイント**: `feat: implement availability CRUD API`

### Step 5: カレンダーユーティリティ関数

`src/lib/availability/calendar-utils.ts` に分離して定義する（テスト対象のため分離必須）。

```typescript
function getDaysInMonth(year: number, month: number): number
function getFirstDayOfWeek(year: number, month: number): number  // 0=日, 6=土
function formatDate(year: number, month: number, day: number): string  // "YYYY-MM-DD"
function isToday(dateStr: string): boolean
function isPastDate(dateStr: string): boolean
```

全関数は JST 基準で判定する（`getTodayJST()` を内部使用）。

テスト: `src/__tests__/unit/availability/calendar.test.ts`
- 各月の日数が正しいこと（うるう年含む）
- 曜日計算が正しいこと
- 日付フォーマットが YYYY-MM-DD であること
- isToday / isPastDate が JST 基準で正しいこと

**検証**: テスト全通過。

### Step 6: カレンダー UI コンポーネント

`src/components/availability/AvailabilityCalendar.tsx`:
- 月表示のカレンダーグリッド（7 列）
- 日付セルのタップでトグル
- 過去日付のグレーアウト
- 選択状態のビジュアルフィードバック
- Tailwind CSS でモバイルファーストのスタイリング

**検証**: 開発サーバーで表示確認。

### Step 7: ページコンポーネント

`src/components/availability/AvailabilityPage.tsx`:
- 月ナビゲーション（前月/次月）
- API 連携（GET / POST / DELETE）
- 楽観的更新
- ローディング状態
- エラーハンドリング

`src/app/profile/availability/page.tsx`:
- AvailabilityPage をレンダリング
- メタデータ設定

**検証**: 開発サーバーで月切替・日付選択・API 連携を動作確認。

**コミット可能ポイント**: `feat: add availability calendar UI`

### Step 8: 統合テスト

`src/__tests__/integration/availability/crud.test.ts`:

| テスト | 検証内容 |
|--------|---------|
| GET: 正常系（日程あり） | 200 OK + dates 配列が昇順で返却 |
| GET: 正常系（日程なし） | 200 OK + 空配列 |
| GET: from/to フィルタ | 指定範囲内の日程のみ返却 |
| GET: from/to 不正形式 | 400 Bad Request |
| GET: from > to（逆転） | 400 Bad Request |
| GET: 365 日超過範囲 | 400 Bad Request |
| GET: from のみ指定 | to がデフォルト（from+365日）で動作 |
| GET: 未認証 | 401 Unauthorized |
| GET: SMS 未認証 | 403 Forbidden |
| GET: 企業未所属 | 403 Forbidden |
| POST: 正常系 | 201 Created + added カウント |
| POST: 重複日付（冪等） | 201 Created + added: 0（既存を無視） |
| POST: 過去日付を拒否 | 400 Bad Request |
| POST: 空配列を拒否 | 400 Bad Request |
| POST: 93 件超過を拒否 | 400 Bad Request |
| POST: 不正日付形式を拒否 | 400 Bad Request |
| POST: 不正 JSON ボディ | 400 Bad Request |
| POST: 未認証 | 401 Unauthorized |
| POST: 企業未所属 | 403 Forbidden |
| DELETE: 正常系 | 200 OK + deleted カウント |
| DELETE: 存在しない日付（冪等） | 200 OK + deleted: 0 |
| DELETE: 空配列を拒否 | 400 Bad Request |
| DELETE: 不正 JSON ボディ | 400 Bad Request |
| DELETE: 未認証 | 401 Unauthorized |
| DELETE: 企業未所属 | 403 Forbidden |
| 複合: POST → GET → DELETE → GET | データの一貫性を確認 |

**検証**: 全テスト通過。

**コミット可能ポイント**: `test: add availability API integration tests`

### Step 9: 最終検証

```bash
npm run lint          # lint エラーなし
npm run type-check    # 型エラーなし
npm test              # 全テスト通過
npm run build         # ビルド成功
```

**最終コミット**: `feat: implement availability schedule management (task 14)`

---

## エラーハンドリング

| エラーケース | HTTP ステータス | 対応 |
|-------------|----------------|------|
| 未認証 | 401 Unauthorized | `getCurrentUser()` が null |
| SMS 未認証 | 403 Forbidden | `phone_verified = false` |
| 企業未所属 | 403 Forbidden | `company_id` が null |
| バリデーションエラー（POST/DELETE body） | 400 Bad Request | 具体的なエラーメッセージを返す |
| バリデーションエラー（GET from/to） | 400 Bad Request | 不正形式・逆転・365日超過 |
| request.json() パースエラー | 400 Bad Request | try-catch で `Invalid JSON body` を返す |
| DB エラー（読み取り） | 500 Internal Server Error | ログ出力（user_id + 操作種別） |
| DB エラー（書き込み） | 500 Internal Server Error | ログ出力（user_id + 操作種別） |

**ログ方針**: エラーログには user_id と操作種別を含める。
日付データ自体は個人情報ではないためログに含めて可。

---

## セキュリティ考慮事項

1. **認証・認可**: 全エンドポイントで JWT 検証 + phone_verified チェック
2. **自分のデータのみ操作**: `user_id` は JWT から取得（リクエストボディで受け取らない）
3. **入力バリデーション**: 日付形式・件数制限・重複チェック
4. **過去日付の制限**: POST では過去の日付を拒否（データ整合性）
5. **バッチサイズ制限**: 1 リクエスト 93 件まで（DoS 防止）
6. **SQL インジェクション防止**: Supabase クライアントのパラメータバインディングを使用
7. **admin client 使用**: service_role で RLS バイパスするが、アプリ層で user_id を JWT から取得し自分のデータのみ操作

---

## テスト計画

### 単体テスト（Vitest）

| テスト | 検証内容 |
|--------|---------|
| バリデーション: 正常入力 | 1〜93 件の有効な日付配列が通過 |
| バリデーション: 不正入力 | 空配列、93 件超過、不正形式、重複、過去日付 |
| カレンダーユーティリティ | 月日数計算、曜日計算、日付フォーマット |

### 統合テスト（Vitest + Supabase ローカル）

Step 8 の表を参照。

### 手動検証（開発環境）

1. `/profile/availability` にアクセス → カレンダー表示
2. 日付をタップ → 選択状態に変わる + API 呼び出し成功
3. 選択済み日付をタップ → 選択解除 + API 呼び出し成功
4. 月ナビゲーション → 前月/次月のデータが正しく取得・表示
5. 過去の日付 → タップ不可（グレーアウト）
6. ページリロード → 選択状態が保持されている
7. モバイルサイズで表示 → レスポンシブ対応確認

---

## リスクとロールバック

| リスク | 軽減策 |
|--------|--------|
| カレンダー UI のブラウザ互換性 | ネイティブ Date API + Tailwind のみ使用、外部依存なし |
| 大量日付の一括登録によるパフォーマンス | 93 件制限でバッチサイズを制御 |
| 楽観的更新の巻き戻し失敗 | API 呼び出し前に `prevDates` をキャプチャし、失敗時に復元 |
| タイムゾーンの不整合 | JST 固定で統一。サーバー・クライアント共に JST で「当日」を判定 |
| 同一日付の連打（並行トグル） | `saving` フラグで二重送信を防止。DB の UNIQUE 制約でデータ整合性を担保 |
| 未来日の無制限登録 | 現時点では制限なし。登録総数が性能に影響する場合はタスク 18 で上限検討 |

**ロールバック**: 個別コミットのため `git revert` で戻せる。DB データは `user_availability` テーブルの行を削除するだけで原状回復可能。

---

## 見送った案

### 案 A: PUT（月単位の全置換）方式

月単位で全日程を送信し、サーバー側で delete + insert する方式。

```
PUT /api/users/me/availability
Body: { from: "2026-03-01", to: "2026-03-31", dates: ["2026-03-05", "2026-03-10"] }
```

**見送り理由:**
- delete + insert をアトミックに行うには RPC 関数が必要（複雑さの追加）
- カレンダー UI は日付ごとのトグル操作が基本で、月全体の一括操作は UX 上不自然
- POST / DELETE 方式のほうが RESTful で、個別操作の冪等性が明確
- 部分的なネットワークエラー時のリカバリが POST / DELETE のほうが容易

### 案 B: 外部カレンダーライブラリ（react-day-picker 等）の導入

**見送り理由:**
- CLAUDE.md「ユーザーとの合意なしにライブラリを変更するな」
- カレンダーの要件がシンプル（月表示 + 日付トグル）で、自作で十分
- 外部依存の追加はバンドルサイズ・メンテナンスコストを増やす
- 将来的に複雑な要件が出た場合に導入を検討する

### 案 C: RLS 経由でアクセス制御（anon/server client 使用）

**見送り理由:**
- タスク 8 で admin client パターンが確立されている
- RLS の `requesting_user_id()` はカスタム JWT のクレームに依存しており、
  Supabase Auth を使っていない本プロジェクトでは server client 経由での
  JWT クレーム設定が確実でない
- admin client + アプリ層で user_id を制御する方が一貫性がある

---

## 未決事項

1. **日程の上限数**: ユーザーが登録できる総日程数に上限を設けるか。
   現時点では制限なし（1 リクエスト 93 件の制限のみ）。
   検索パフォーマンスに影響が出る場合はタスク 18 で検討。

2. **過去日程の自動削除**: 過去の日付を定期的にクリーンアップするジョブを設けるか。
   現時点では不要（SELECT 時に from パラメータで過去を除外可能）。
   データ量が問題になった場合に検討。

3. **カレンダーの月表示範囲**: 何ヶ月先まで選択可能にするか。
   現時点では制限なし（POST の過去日付制限のみ）。UI 上の制限は必要に応じて追加。

---

## Codex レビュー結果（2026-03-13）

### 初回レビュー: NEEDS WORK

**指摘事項と対応:**

| # | 指摘 | 対応 |
|---|------|------|
| 1 | API 層で `company_id` チェックがない（requirements.md「企業に所属するユーザー」が前提） | 全 API エンドポイントに `company_id` チェックを追加。ミドルウェア依存だけでなく API 層でも防御 |
| 2 | `design.md` の `DateRange[]` と POST/DELETE の `string[]` が乖離 | 「design.md との整合」セクションを追加。DB スキーマとの整合を根拠に `string[]` 採用を明文化 |
| 3 | GET の `from/to` バリデーション（形式・逆転・最大範囲）が欠如 | from/to バリデーション（YYYY-MM-DD 形式、from<=to、最大 365 日）を追加。デフォルト値も定義 |
| 4 | GET の取得上限・ページング方針が未記載 | 最大 365 日範囲で自然に制約。ページング不要の根拠を明記 |
| 5 | `request.json()` の try/catch が実装ステップにない | POST/DELETE の実装コードに try-catch を追加 |
| 6 | Step 5 のユーティリティ分離が「実装時判断」で曖昧 | `calendar-utils.ts` に分離必須と明記 |
| 7 | 楽観的更新の巻き戻しロジックが具体化されていない | `prevDates` キャプチャ + 復元のコードパターンを明示 |
| 8 | タイムゾーン（JST vs UTC）の当日判定が未定義 | JST 固定方針を追加。`getTodayJST()` 関数を定義 |
| 9 | 同一日付の並行トグル（連打）の扱いが未定義 | `saving` フラグで二重送信防止。リスク表にも追記 |

---

## 実装 PR

_（実装後に記載）_
