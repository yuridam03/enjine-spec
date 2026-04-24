# Plan: 対応業種フィールド追加（大カテゴリ・小カテゴリ選択式）

## 概要

企業プロフィール（`companies` テーブル）に「対応業種」フィールドを追加。大カテゴリ・小カテゴリの選択式。

## 業種マスタ

`docs/reference/business-categories-master.md` に38大カテゴリ・252小カテゴリが保存済み。

マスタデータをコード定数として管理:
- `src/lib/companies/business-categories.ts` に定数を定義
- 大カテゴリ配列 + 大カテゴリ→小カテゴリのマップ

## DBマイグレーション

```sql
ALTER TABLE companies
  ADD COLUMN business_categories_large text[] DEFAULT '{}',  -- 大カテゴリ名の配列
  ADD COLUMN business_categories_small text[] DEFAULT '{}';  -- 小カテゴリ名の配列
```

## フロント変更

### src/components/company/CompanyEditForm.tsx

対応業種セレクターコンポーネントを追加:
1. 大カテゴリのチェックボックスリスト（複数選択可）
2. 大カテゴリ選択後に対応する小カテゴリのチェックボックスリスト（複数選択可）
3. 保存時に `business_categories_large` と `business_categories_small` に格納

### src/components/company/CompanyProfile.tsx

対応業種の表示（大カテゴリ → 小カテゴリのリスト形式）

### src/app/(public)/companies/[id]/page.tsx

公開企業ページに対応業種を表示

### 応募一覧カード表示

`src/app/projects/[id]/applications/page.tsx` の応募カードに対応業種を追加表示（Naoki要件）

## API変更

- `src/app/api/companies/[id]/route.ts`: 新フィールドのバリデーション追加
  - マスタデータとの照合（不正な業種名の拒否）

## 型定義更新

- `src/types/database.ts`: companies テーブルに新フィールド追加
- `src/types/domain.ts`: `CompanyResponse` に追加
- `src/lib/companies/helpers.ts`: マッピング追加

## テスト

- 業種マスタのバリデーション（不正値拒否）
- CompanyEditForm のレンダリングテスト

## 注意

- 全フィールド任意（nullable / 空配列で初期値）
- 検索フィルターへの業種絞り込み追加は別タスクとする
