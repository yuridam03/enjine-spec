# Task 8-5: 企業 structured fields 残存 low-confidence row cleanup Plan

**日付:** 2026-03-31
**タグ:** company, normalization, remediation, importer, audit
**ステータス:** Draft（codex レビュー待ち）

---

## 背景 / 目的

`8-4` 実施後の audit では、`low-confidence` row は `12 -> 8` まで減少した。

残件 8 件の内訳を見ると、原因は `structured_mismatch` ではなく、
**legacy source で正規化不能だった値が current structured field に raw のまま残っていること** だった。

代表例:

- `prefecture = Osaka0104`
- `prefecture = 埼玉県草加市瀬崎`
- `prefecture = Kyoto`
- `contact_phone = 090`
- `contact_email = 1isshin21@gmail`

つまり、ここで必要なのは新しい大きな schema 変更ではなく、

- structured field には malformed raw を入れない
- 既存 current row に残った malformed raw を null clear する
- 再 import しても同じ low-confidence row が戻らないようにする

ことです。

## 非ゴール

- source missing row の追加補完
- low-confidence row を人手で完全補正して prefecture / city / street をすべて確定すること
- fallback の `address` / `contact_info` を削除すること
- public / admin UI の仕様変更

## 関連する既存 plan

- [2026-03-13_task8-company-crud-api.md](./2026-03-13_task8-company-crud-api.md)
- [2026-03-31_task8-1_company-structured-address-contact-migration.md](./2026-03-31_task8-1_company-structured-address-contact-migration.md)
- [2026-03-31_task8-3_company-structured-fields-audit-normalization.md](./2026-03-31_task8-3_company-structured-fields-audit-normalization.md)
- [2026-03-31_task8-4_company-structured-fields-normalization-remediation.md](./2026-03-31_task8-4_company-structured-fields-normalization-remediation.md)

## 前提条件・制約

- truth source は `8-4` 後 artifact
  - `tmp/task8-4-company-structured-audit-after/summary.json`
  - `tmp/task8-4-company-structured-audit-after/low-confidence.json`
  - `tmp/task8-4-company-structured-audit-after/malformed.json`
- `structured` は normalized / valid value のみを保持する
- malformed source の生値は `fallback` 側で保持する
- 不確実な手修正は入れず、null clear を優先する

## 設計方針

### 1. importer は malformed raw を structured field に保存しない

`core_migration_mapping.mjs` で、

- `prefecture`
- `contact_phone`
- `contact_email`

のような source-backed field は、**正規化できた値のみ** structured field に書く。

raw 値は `address` / `contact_info` の fallback に残す。

### 2. remediation script は malformed current raw を null clear する

既存 DB row に対しては、

- source 側でも正規化不能
- current 側も raw のまま malformed

な structured field を `null` に落とす。

これにより、

- audit 上の `malformed_current_fields`
- 将来の表示系での誤用

を防ぐ。

### 3. 完了条件は low-confidence 8件を 0件にすること

今回の task では、`source_missing` や malformed source 自体は残ってよい。

評価対象は、

- `current structured` に malformed raw が残っていないこと
- `low-confidence` が 0 になること
- 再 import でも同じ malformed current が再発しないこと

に置く。

## 実装対象

- `scripts/legacy/core_migration_mapping.mjs`
- `scripts/legacy/repair_company_structured_fields.mjs`
- `scripts/legacy/core_migration_mapping.test.mjs`
- 必要なら `scripts/legacy/repair_company_structured_fields.test.mjs`

## 実装ステップ

1. `8-4` 後の low-confidence 8 件の原因 field を固定する
2. importer mapping から malformed raw fallback を除去する
3. remediation script に malformed current null-clear を追加する
4. unit test を追加 / 更新する
5. remediation を test DB に適用する
6. audit を再実行し、`low-confidence = 0` を確認する

## テスト計画

- `core_migration_mapping` unit test
  - malformed prefecture / phone / email が structured に残らないこと
- remediation regression
  - source invalid + current invalid の field が null clear されること
- audit rerun
  - `low-confidence: 8 -> 0`
  - `current malformed prefecture / phone / email` の残件が消えること

## 成果物

- updated importer mapping
- updated remediation script
- before / after audit summary
- 残 low-confidence row 0 件の artifact

## リスクとロールバック

- リスク: invalid raw を structured から外すことで、structured 値だけを見る consumer が空欄になる
  - 対策: fallback `address / contact_info` は維持する
- リスク: remediation が過剰に null clear する
  - 対策: source-backed field かつ `current malformed` のみ対象にする

## 完了条件

- `8-4` 後に残っていた low-confidence 8 件が解消される
- importer 再実行時にも malformed raw が structured field に戻らない
- audit artifact で `low-confidence = 0` を確認できる
