# Task 17-1: 案件導線整理（自社案件 / 案件を探す分離） Plan

**日付:** 2026-03-30
**タグ:** project, navigation, information-architecture, ux
**ステータス:** Draft（codex レビュー待ち）

---

## 背景 / 目的

現状の `/projects` は、ログイン状態によって意味が変わる。

- 会社ユーザーでログイン中: **自社案件一覧**
- 未ログイン / 企業未所属: **公開案件一覧**

このため、`/company` や認証済みヘッダーからは公開案件探索への導線がなく、
「案件を探す」と「自社案件を管理する」が混線している。

要件上は以下が別に存在する。

- Requirement 4: 自社案件の投稿・管理
- Requirement 5: 他社案件の検索・閲覧
- Requirement 17: 公開案件一覧ページ

この task では、まず **情報設計と導線を分離** し、会社ログイン時にも公開案件探索へ迷わず到達できる状態にする。

## 非ゴール

- `/projects` を常に公開一覧に変更する route migration
- `projects` / `job_postings` の DB スキーマ変更
- 案件検索 API のロジック変更
- 応募フローや案件詳細権限の再設計

## 関連する既存 plan

- [2026-03-13_task16-project-posting-management-ui.md](./2026-03-13_task16-project-posting-management-ui.md)
- [2026-03-13_task17-project-search-browse.md](./2026-03-13_task17-project-search-browse.md)
- [2026-03-14_public-seo-foundation.md](./2026-03-14_public-seo-foundation.md)

## 仕様方針

### 1. ヘッダー文言を分離する

認証済みヘッダーの案件導線は次の 5 項目に整理する。

- `自社案件` → `/projects`
- `求人` → `/job-postings`
- `受発注` → `/purchase-orders`
- `会社情報` → `/company`
- `案件を探す` → `/projects/search`

### 2. 会社ユーザーでも公開案件探索に到達できるようにする

- `/company` 配下から、上記ヘッダー経由で `/projects/search` に到達できること
- mobile drawer でも同じ導線を持つこと

### 3. 表示文言の混線を減らす

- 「案件」単独表記は、自社管理文脈では `自社案件` に寄せる
- ただし route 自体はこの task では変えない
- self detail の戻り文言や見出しで、必要な範囲だけ `案件一覧` → `自社案件一覧` へ寄せる

## 実装対象

- `AuthenticatedUserHeader`
  - desktop nav
  - mobile drawer nav
- 会社ログイン中の主要導線テスト
- self project detail の戻り文言確認
- 必要なら `CompanyProfile` の CTA 文言補強

## 実装ステップ

1. 認証済みヘッダーの `案件` を `自社案件` に変更する
2. `案件を探す` を追加し、`/projects/search` へ向ける
3. mobile drawer も同じ並びに揃える
4. self project detail の戻り文言を `自社案件一覧に戻る` へ寄せる
5. `/company` から公開案件探索に到達できることを unit / e2e で確認する

## テスト計画

- unit
  - 認証済みヘッダーに `自社案件` と `案件を探す` が出る
  - `自社案件` は `/projects`
  - `案件を探す` は `/projects/search`
  - mobile drawer でも同じ導線が出る
- UI / route
  - 会社ログイン状態で `/company` 表示時、ヘッダーから `/projects/search` に遷移できる
  - `/projects` は従来通り自社案件一覧を維持する
  - `/projects/search` は公開案件探索として利用できる

## 受け入れ条件

- 会社ログイン中でも、`/company` から 1 tap で公開案件探索へ行ける
- `案件` と `案件を探す` の文言衝突が解消される
- 自社案件管理の既存挙動は壊さない

## 将来の拡張候補

- `/projects` を常に公開一覧へ寄せる
- 自社案件管理を `/company/projects` または `/projects/manage` に移す
- `求人` 側も将来必要なら `自社求人` と `求人を探す` を分離する
