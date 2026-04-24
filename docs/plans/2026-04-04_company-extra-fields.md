# Plan: 会社情報にHP・SNS・資本金・設立年・従業員数・対応可能エリアを追加

## 概要

企業プロフィール（`companies` テーブル）に以下のフィールドを追加:
- HP URL
- SNS（Instagram / X / Facebook）
- 資本金
- 設立年
- 従業員数
- 対応可能エリア

## DBマイグレーション

```sql
ALTER TABLE companies
  ADD COLUMN hp_url text,
  ADD COLUMN sns_instagram text,
  ADD COLUMN sns_x text,
  ADD COLUMN sns_facebook text,
  ADD COLUMN capital_amount bigint,             -- 資本金（円）
  ADD COLUMN founded_year smallint,             -- 設立年（西暦）
  ADD COLUMN employee_count integer,            -- 従業員数
  ADD COLUMN service_areas text[] DEFAULT '{}'; -- 対応可能エリア（都道府県名の配列）
```

## フロント変更

### src/components/company/CompanyEditForm.tsx

追加フィールドのフォーム入力を追加:
- HP URL: テキスト入力（URL バリデーション）
- SNS Instagram/X/Facebook: テキスト入力（アカウント名 or URL）
- 資本金: 数値入力（円）
- 設立年: 数値入力（西暦4桁）
- 従業員数: 数値入力
- 対応可能エリア: チェックボックス（都道府県リスト）または テキスト入力

### src/components/company/CompanyProfile.tsx

追加フィールドの表示を追加（空の場合は非表示）

### src/app/(public)/companies/[id]/page.tsx

公開企業ページにも HP URL / SNS / 対応可能エリアを表示

## API変更

### src/app/api/companies/[id]/route.ts（更新系）

新フィールドのバリデーション追加:
- `hp_url`: URL形式チェック
- `founded_year`: 1800〜現在年の範囲チェック
- `employee_count`: 正の整数チェック
- `service_areas`: 都道府県名リストとの照合

## 型定義更新

- `src/types/database.ts`: companies テーブルの型に新フィールド追加
- `src/types/domain.ts`: `CompanyResponse` に新フィールド追加
- `src/lib/companies/helpers.ts`: `companyRowToResponse` に新フィールドのマッピング追加

## テスト

- `CompanyEditForm.test.tsx`: 新フィールドのバリデーションテスト
- API バリデーションテスト

## 注意

- `service_areas` は都道府県名の配列。初期実装ではテキスト入力でも可
- 全フィールド任意入力（nullable）
