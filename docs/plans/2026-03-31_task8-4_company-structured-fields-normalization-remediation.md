# Task 8-4: 企業住所・連絡先 structured fields の正規化強化 / 低信頼row是正 Plan

**日付:** 2026-03-31
**タグ:** company, normalization, remediation, migration, data-quality
**ステータス:** Draft（codex レビュー待ち）

---

## 背景 / 目的

`8-3` で legacy source / current structured / fallback の監査を行い、coverage と補正余地を数値化した。

監査結果の要点:

- legacy companies: `3699`
- current matched rows: `1714`
- confidence:
  - `high: 16`
  - `medium: 1684`
  - `low: 12`
  - `source_missing: 1987`
- rule candidates:
  - `city/building` 分解ルール不足: `1707`
  - `postal_code` backfill 未反映: `1693`
  - email trim/lowercase 補正余地: `56`
  - prefecture malformed: `8`
  - phone malformed: `2`
  - email malformed: `2`

つまり、現状の structured 化は「連絡先」はかなり埋まっているが、
**postal_code と address 分解精度に改善余地が大きく、low-confidence row も 12 件残っている**。

本 task では、`8-3` の監査結果を受けて、

- 高信頼で入れられる正規化ルールを追加する
- `postal_code` の backfill 精度を上げる
- `city / building` 分解を conservative に改善する
- low-confidence row の代表パターンを潰す

ことを目的にする。

## 非ゴール

- source missing `1987` row の手動補完
- 全 row の 100% 自動分解
- `address` / `contact_info` の削除
- public search / matching の仕様変更
- legacy source 自体の人手クリーニング

## 関連する既存 plan

- [2026-03-13_task8-company-crud-api.md](./2026-03-13_task8-company-crud-api.md)
- [2026-03-31_task8-1_company-structured-address-contact-migration.md](./2026-03-31_task8-1_company-structured-address-contact-migration.md)
- [2026-03-31_task8-2_company-structured-fields-test-rollout.md](./2026-03-31_task8-2_company-structured-fields-test-rollout.md)
- [2026-03-31_task8-3_company-structured-fields-audit-normalization.md](./2026-03-31_task8-3_company-structured-fields-audit-normalization.md)

## 前提条件・制約

- `8-3` の artifact を truth source として使う
  - `tmp/task8-3-company-structured-audit/summary.json`
  - `tmp/task8-3-company-structured-audit/low-confidence.json`
  - `tmp/task8-3-company-structured-audit/malformed.json`
  - `tmp/task8-3-company-structured-audit/rule-candidates.json`
- 自動補正は high-confidence のみ
- ambiguous な row は fallback 維持 + review 前提
- schema 追加よりも helper / importer / backfill 改善が中心

## 設計方針

### 1. rule candidate 上位から順に潰す

優先順:

1. `postal_code`
2. `city / building`
3. email trim/lowercase
4. malformed sample の個別対処

### 2. postal code は first-class に戻す

監査では `source present 1707 / current present 1` だったため、
まず `postal_code` backfill と importer write を正に寄せる。

やること:

- backfill helper の修正
- importer write path の見直し
- current DB への再 backfill

### 3. city / building は conservative split にする

一気に完全分解は狙わず、

- 市区町村 prefix が明確なもの
- 建物 suffix / 部屋番号パターンが明確なもの

だけを抽出して structured に入れる。

曖昧な row は

- `street_address` に残す
- `building` は null

とする。

### 4. low-confidence 12件はパターン別に処理する

代表パターン:

- `prefecture` が英語や異常文字列
- fallback address に pref/state 相当のゴミが混ざる
- legacy contact_info の `メール` 表記ゆれ（`メ-ル` など）

ここは generic rule で潰せるものと、review 対象を分ける。

### 5. 完了条件は「high / medium を押し上げる」

`source_missing` は今回触らないので、評価対象は `sourceComparable` row に絞る。

目標:

- `postal_code current present` を大幅改善
- `low-confidence 12 -> できるだけ縮小`
- `city/building split` の high-confidence hit を増やす

## 実装対象

- `src/lib/companies/contact-address.ts`
- `src/lib/companies/helpers.ts`
- `src/lib/companies/validation.ts`
- backfill migration or repair script
- legacy importer mapping / normalization
- `8-3` audit helper の再実行

## 実装ステップ

1. `8-3` artifact の low-confidence 12件をパターン分類する
2. `postal_code` 未反映原因を特定し、helper / backfill / importer のどこで落ちているかを直す
3. email 表記ゆれ (`メ-ル` など) の fallback / formatting を見直す
4. city / building の conservative split helper を追加する
5. malformed source 12件（prefecture 8, phone 2, email 2）を review 分類する
6. backfill or repair script を追加して current companies に再反映する
7. `8-3` audit を再実行し、before / after を比較する

## テスト計画

- normalization helper unit test
  - postal code
  - city / building split
  - email label / formatting
- importer / backfill regression test
- `8-3` audit 再実行
  - summary comparison
  - low-confidence row count comparison

## 成果物

- updated normalization helper
- repair / backfill script
- before / after audit summary
- low-confidence row の再分類

## リスクとロールバック

- リスク: city/building を過剰分解して誤補正する
  - 対策: high-confidence pattern のみ採用
- リスク: postal code backfill の再適用で既存値を汚す
  - 対策: null only update or source-equal guard を入れる
- リスク: malformed row を generic rule で潰せない
  - 対策: review 対象として明示し、無理に自動化しない

## 完了条件

- postal code current coverage が改善している
- city / building split の high-confidence rule が導入されている
- low-confidence row 数が減少しているか、残件理由が明確になっている
- `8-3` audit の before / after 比較が出ている
