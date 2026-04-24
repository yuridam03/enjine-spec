# Task 32-3: 自社求人導線の文言整理 Plan

**日付:** 2026-03-30
**タグ:** job-postings, navigation, wording, ux
**ステータス:** Draft（codex レビュー待ち）

---

## 背景 / 目的

現状、認証済みヘッダーには `求人` というラベルがあるが、実際の `/job-postings` は公開求人一覧ではなく **自社求人の管理画面** である。

- 閲覧対象: `phone_verified = true` かつ `company_id != null` の会社ユーザー
- 表示内容: 自社 `job_postings` のみ
- 公開求人一覧 UI: 未実装

このため、`案件` と同様に、「公開探索」と「自社管理」の意味が混線している。  
この task では、**自社管理文脈であることが UI 文言から明確に伝わるようにする。**

## 非ゴール

- 公開求人一覧 / 公開求人詳細の新規実装
- `job-postings` route の大移動
- 求人検索機能の追加
- admin 側の `求人管理` 文言変更

## 関連する既存 plan

- [2026-03-14_job-posting-2_ui-frontend.md](./2026-03-14_job-posting-2_ui-frontend.md)
- [2026-03-30_task17-1_project-navigation-separation.md](./2026-03-30_task17-1_project-navigation-separation.md)

## 仕様方針

### 1. 認証済みヘッダーの `求人` は `自社求人` にする

- `/job-postings` への導線ラベルを `自社求人` に変更する
- mobile drawer でも同じ文言に揃える

### 2. 自社求人管理画面の主要文言も寄せる

- `/company` の CTA は `自社求人を管理`
- `/job-postings` の見出しは `自社求人管理`
- `/job-postings/[id]` の戻り導線は `← 自社求人一覧に戻る`

## 実装対象

- `AuthenticatedUserHeader`
- `CompanyProfile`
- `JobPostingList`
- `JobPostingDetail`
- 関連 unit test

## 実装ステップ

1. 認証済みヘッダーの `求人` を `自社求人` に変更する
2. `/company` の求人管理 CTA を `自社求人を管理` に変更する
3. 自社求人一覧と詳細の主要文言を `自社求人` ベースへ揃える
4. ヘッダーと求人一覧の既存 unit test を更新する

## テスト計画

- unit
  - 認証済みヘッダーに `自社求人` が表示される
  - `/job-postings` への href は維持される
  - `JobPostingList` の見出しが `自社求人管理` になる
- manual
  - `/company` から `自社求人を管理` が見える
  - `/job-postings/[id]` の戻り文言が `自社求人一覧に戻る` になる

## 受け入れ条件

- 認証済みユーザーが `求人` を公開探索導線と誤解しにくくなる
- 自社求人管理の route / 権限挙動は変えない
- 将来、公開求人一覧を作る余地は残す

## 将来の拡張候補

- 公開求人一覧 / 公開求人詳細の追加
- 公開導線と自社管理導線の完全分離
- 必要なら `自社求人` / `求人を探す` の二系統ナビ化
