# Plan: 求人の給与形態を選択式に変更

## 概要

求人作成画面の給与欄を、給与形態（時給/日給/月給/年収/出来高等）をプルダウン選択 + 金額入力の形式に変更する。

## 現状

- `job_postings.salary` は `string` 型のフリーテキスト
- `JobPostingForm.tsx` で自由入力

## 変更内容

### 1. DBマイグレーション

```sql
ALTER TABLE job_postings
  ADD COLUMN salary_type text,
  ADD COLUMN salary_amount integer,
  ADD COLUMN salary_max_amount integer;
-- salary カラムは後方互換のため残す（表示用に自動生成）
```

### 2. 給与形態の選択肢

```ts
const SALARY_TYPES = [
  { value: 'hourly',     label: '時給' },
  { value: 'daily',      label: '日給' },
  { value: 'monthly',    label: '月給' },
  { value: 'annual',     label: '年収' },
  { value: 'result',     label: '出来高' },
  { value: 'negotiable', label: '応相談' },
] as const
```

### 3. フロント変更

- `src/components/job-postings/JobPostingForm.tsx`:
  - salary テキスト入力 → `salary_type` セレクト + `salary_amount` 数値入力 + `salary_max_amount` 任意上限
  - `result` / `negotiable` 選択時は金額入力を非表示
- `src/components/job-postings/JobPostingDetail.tsx`: 表示フォーマット更新
- `src/app/(public)/jobs/[id]/page.tsx` 等の公開ページ: 同上

### 4. API変更

- `src/app/api/job-postings/route.ts`: `salary_type`, `salary_amount`, `salary_max_amount` のバリデーション追加
- `src/app/api/admin/job-postings/[id]/approve/route.ts`: 影響なし

### 5. 表示用フォーマット関数

```ts
function formatSalary(type: string, amount: number | null, maxAmount: number | null): string {
  if (type === 'negotiable') return '応相談'
  if (type === 'result') return '出来高'
  const label = SALARY_TYPES.find(t => t.value === type)?.label ?? ''
  const base = amount ? `${label} ${amount.toLocaleString()}円` : ''
  const max = maxAmount ? `〜${maxAmount.toLocaleString()}円` : ''
  return [base, max].filter(Boolean).join('')
}
```

### 6. XMLフィード更新

- `src/app/feed/kyujinbox.xml/route.ts`: salary フィールドを新フォーマットで出力
- `src/app/feed/stanby.xml/route.ts`: 同上（stanby の salary フォーマット仕様に合わせる）

## テスト

- `JobPostingForm.test.tsx`: 給与形態選択のバリデーションテスト
- 既存の求人データ（salary=string）との後方互換テスト

## 注意

既存データは `salary_type=null`, `salary_amount=null` のまま残る。表示時は `salary` 文字列にフォールバックする。
