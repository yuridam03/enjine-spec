# Task 32-4: 公開求人一覧 / 詳細 UI 整備 Plan

**日付:** 2026-03-31
**タグ:** job-postings, public-ui, navigation, ux
**ステータス:** Draft（codex レビュー待ち）

---

## 背景 / 目的

現状の求人導線は、

- `/job-postings` = 自社求人管理
- `kyujinbox.xml` feed = 公開求人データあり
- 公開求人一覧 / 詳細 UI = 未実装

となっており、外部 feed では公開しているのに、自前 UI では一般ユーザーが求人を閲覧できない。

`32-3` で `求人` を `自社求人` に整理したことで、
**公開求人を見せる導線を別に作る前提**
は整った。

本 task では、一般ユーザー・未所属ユーザーが閲覧できる

- 公開求人一覧
- 公開求人詳細

の UI を追加し、公開導線を最低限成立させる。

## 非ゴール

- 自社求人管理 route `/job-postings` の権限制御変更
- admin 側の求人管理 UI 改修
- 高度な検索 / フィルタ / ソート機能
- 応募機能の新設

## 関連する既存 plan

- [2026-03-14_job-posting-1_api-backend.md](./2026-03-14_job-posting-1_api-backend.md)
- [2026-03-14_job-posting-2_ui-frontend.md](./2026-03-14_job-posting-2_ui-frontend.md)
- [2026-03-30_task32-3_self-job-labeling.md](./2026-03-30_task32-3_self-job-labeling.md)

## 前提条件・制約

- 既存 `/job-postings` は自社求人管理のまま維持する
- 公開対象は `published` の求人に限定する
- 既存 feed URL と detail URL の整合を取る

## 仕様方針

### 1. 公開求人一覧 route を新設する

- 一般ユーザー向けの一覧 route を追加する
- 認証状態に依存せず閲覧できるようにする
- `案件を探す` と同じく「公開探索」の文脈で扱う

### 2. 公開求人詳細を一般公開する

- `published` 求人は一般ユーザーが詳細を見られるようにする
- feed が返す URL とブラウザ導線を一致させる

### 3. 自社管理導線と混線させない

- 自社求人管理と公開求人閲覧はラベル・route・戻り導線を分ける
- `自社求人` は `/job-postings` のまま
- 公開求人は別 route / 別 UI にする

## 実装対象

- 公開求人一覧 page / components
- 公開求人詳細 page / components
- 公開取得 API / query helper
- ナビゲーション導線
- 回帰 test

## 実装ステップ

1. 公開求人一覧 / 詳細の route と取得 helper を設計する
2. `published` 求人だけを返す public query を追加する
3. 一覧 UI と詳細 UI を実装する
4. 公開導線を header / company 周辺に追加する
5. 自社求人管理導線との文言・遷移の競合を確認する

## テスト計画

- unit / integration
  - `published` のみ公開一覧に出る
  - `draft` / `closed` は公開詳細で見えない
  - 認証状態に関係なく公開一覧 / 詳細が表示できる
- manual
  - 一般ユーザーが公開求人一覧から詳細へ遷移できる
  - 会社ユーザーでも `自社求人` と `公開求人` の導線が混線しない

## 受け入れ条件

- 公開求人一覧 / 詳細が自前 UI で閲覧できる
- feed と detail URL の整合が取れる
- `/job-postings` の自社管理挙動は壊さない

## 将来の拡張候補

- 公開求人検索 / フィルタ
- 案件検索と求人検索のハブ化
- 求人応募導線の追加
