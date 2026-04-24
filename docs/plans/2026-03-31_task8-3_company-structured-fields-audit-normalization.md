# Task 8-3: 企業住所・連絡先 structured fields の source audit / normalization 強化 Plan

**日付:** 2026-03-31
**タグ:** company, data-quality, legacy-import, normalization, audit
**ステータス:** Draft（codex レビュー待ち）

---

## 背景 / 目的

`8-1` で `companies.address` / `companies.contact_info` を後方互換つきで structured fields へ段階移行し、
`8-2` で test 環境への migration / rollout まで完了した。

現時点でできていること:

- `companies` に structured address / contact fields が追加済み
- 新規 create / update は structured fields を正として保存できる
- 既存 row は legacy fallback で読める
- backfill migration で一部の既存 row は structured fields が埋まっている

一方で、まだ不明な点が残っている。

- どの field が何件 high-confidence で埋まっているか
- source 欠損 / low-confidence / malformed row がどれくらい残っているか
- どの normalization rule を足せば coverage が上がるか
- importer 再実行時に、今の mapping でどこまで structured quality を担保できるか

本 task では、「なるべく完全に近い structured data」を目指すために、
**legacy source / current structured / legacy fallback の 3 層を監査し、coverage と補正余地を数値化する**。
そのうえで、追加の normalization rule と手動 review 対象を切り分ける。

## 非ゴール

- `address` / `contact_info` の削除
- 全 3699 row の手動クレンジング
- 本番環境への rollout
- public search / matching の仕様変更
- 今回の task 単体で city / building を 100% 自動分解すること

## 関連する既存 plan

- [2026-03-13_task8-company-crud-api.md](./2026-03-13_task8-company-crud-api.md)
- [2026-03-31_task8-1_company-structured-address-contact-migration.md](./2026-03-31_task8-1_company-structured-address-contact-migration.md)
- [2026-03-31_task8-2_company-structured-fields-test-rollout.md](./2026-03-31_task8-2_company-structured-fields-test-rollout.md)
- [2026-03-26_core-migration-mapping.md](../reference/2026-03-26_core-migration-mapping.md)

## 前提条件・制約

- test 環境には `8-1` / `8-2` の schema と build が反映済み
- legacy company export は `tmp/legacy-export-full/companies.json` などで参照可能
- source 側は主要 field の nullish が約半数あるため、coverage 指標は「source がある row をどこまで高信頼に structured 化できているか」で見る
- current DB の structured fields は backfill と新規入力が混在している
- 自動補正は conservative を維持し、曖昧な row は warning / review に逃がす

## 設計方針

### 1. 監査対象を 3 層で分ける

1. **legacy source**
   - `prefectures`
   - `postalCode`
   - `address`
   - `phoneNumber`
   - `email`
   - `representativeLastName`
   - `representativeFirstName`
2. **current structured**
   - `postal_code`
   - `prefecture`
   - `city`
   - `street_address`
   - `building`
   - `contact_phone`
   - `contact_email`
   - `contact_person`
   - `contact_notes`
3. **legacy fallback**
   - `address`
   - `contact_info`

各 row について
`source -> structured -> fallback`
の整合を見て、missing / malformed / partial / high-confidence を判定する。

### 2. coverage は field 単位と row 単位の両方で出す

- field 単位
  - source present rate
  - structured filled rate
  - normalized valid rate
  - malformed rate
- row 単位
  - address fully structured
  - contact fully structured
  - partial only
  - fallback only
  - source missing

### 3. confidence を 3 段階で扱う

- `high`
  - 変換根拠が明確
  - 追加 review 不要
- `medium`
  - 一部補正あり
  - 互換 fallback と併用
- `low`
  - 曖昧 / source 不足 / 手入力汚染が強い
  - review 対象へ出す

### 4. normalization rule は「高信頼で効くもの」から追加する

優先候補:

- 電話番号
  - 全角 -> 半角
  - 記号除去
  - 国内電話番号形式の正規化
- メール
  - trim
  - 小文字化
  - 明らかな形式不正の検知
- 郵便番号
  - 7桁抽出
  - ハイフン整形
- 都道府県
  - 47都道府県への正規化
- 担当者名
  - 連続空白除去
  - 電話 / メール断片の混入除去

city / street / building の自動分解は、high-confidence のものだけ追加し、
曖昧な row は無理に確定しない。

### 5. 出力は artifact 化する

以下を再利用しやすいファイルとして出す。

- coverage summary JSON
- low-confidence row 一覧
- malformed row 一覧
- normalization rule candidate メモ

出力先候補:

- `tmp/task8-3-company-structured-audit/`
- 必要に応じて `docs/reference/` に要約版

## 実装対象

- audit script / query
- legacy source coverage 集計
- current DB structured coverage 集計
- malformed / low-confidence detector
- normalization helper の追加 or 改善
- audit artifact 出力
- docs / plan follow-up 更新

## 実装ステップ

1. legacy company export から source field ごとの present / missing / malformed を集計する
2. test DB の `companies` から structured / fallback coverage を集計する
3. source と current row を照合し、row 単位の confidence を算出する
4. 電話 / メール / 郵便番号 / 都道府県について、追加可能な高信頼 normalization rule を抽出する
5. low-confidence / malformed row のサンプルを出し、原因パターンを分類する
6. 追加の normalization helper が安全に入れられるものは実装候補として整理する
7. summary artifact を作成し、次の follow-up を分岐させる
   - rule 追加で改善できるもの
   - importer 再実行が必要なもの
   - 手動 review が必要なもの

## テスト計画

- audit script の unit test
  - present / missing / malformed 判定
  - confidence 判定
- normalization helper の unit test
  - phone / email / postal code / prefecture
- dry-run 実行
  - artifact が出る
  - 件数の整合が取れる

## 成果物

- coverage summary
- low-confidence review list
- malformed list
- normalization rule candidates
- `8-4` 相当の follow-up 要否判断

## リスクとロールバック

- リスク: audit が大きすぎて actionable でない
  - 対策: field 単位 / row 単位 / sample の 3 つに絞る
- リスク: 自動補正を入れすぎて誤補正が混ざる
  - 対策: high-confidence rule のみ候補化し、曖昧ケースは low-confidence に残す
- リスク: DB / source の join が取りづらい row がある
  - 対策: ID mapping できる範囲を先に監査し、 unmatched は別カテゴリで集計する

## 完了条件

- legacy source の coverage / malformed 率が数値で出ている
- current structured / fallback coverage が数値で出ている
- high / medium / low confidence の分類が出ている
- 次に追加すべき normalization rule が列挙されている
- 手動 review 対象 row の出力がある
