# Plan: 郵便番号から住所自動入力機能の追加

## 結論

**実装済み。**

## 根拠

調査の結果、以下のファイルで既に実装されていた:

- `src/lib/companies/postal-code.ts` — zipcloud.ibsreg.com を使った郵便番号→住所変換ロジック
- `src/components/company/CompanyEditForm.tsx` — 郵便番号入力時の住所自動補完UI（`postalCodeLookup` ハンドラ、`postalCodeNotice` ステート）

企業情報編集画面（`/company/edit`）で郵便番号を7桁入力すると都道府県・市区町村が自動入力される機能は既に動作している。

## 対応

追加実装は不要。Notionタスクを実装済みにクローズする。
