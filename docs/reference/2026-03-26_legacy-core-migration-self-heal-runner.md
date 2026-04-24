# legacy core migration self-heal runner

## 概要
- legacy core migration に `known issue registry` を追加した。
- known issue は source bundle に対して `detect -> fix -> revalidate` を行い、transform 後にも contamination check を実施する。
- unresolved issue が残る場合、`--apply` は abort する。

## 現在対応している known issue
- `encoded_company_specialties`
  - 対象: legacy `companies` の `constructionType` / `constructionWorkDistinction` / `mainConstruction`
  - 症状: hex 断片のような encoded garbage が `specialties` に混入する
  - 対応: source field 単位で sanitizer を適用して transform 前に除去
- `encoded_project_categories`
  - 対象: legacy `collaborators` / `projects` の category / qualification 系 field
  - 症状: hex 断片のような encoded garbage が `required_job_categories` / `required_qualifications` に混入する
  - 対応: source field 単位で sanitizer を適用して transform 前に除去

## 反映箇所
- `scripts/legacy/core_migration_issue_registry.mjs`
- `scripts/legacy/import_legacy_export.mjs`
- `scripts/legacy/validate_core_migration.mjs`
- `scripts/acp/acpctl`

## 検証結果
- `node --test scripts/legacy/core_migration_mapping.test.mjs scripts/legacy/core_migration_issue_registry.test.mjs`
  - pass: 7
- `node scripts/legacy/validate_core_migration.mjs --source-dir tmp/legacy-export-subset --json`
  - transformed: `companies=1714`, `users=1714`, `projects=701`
  - detected issue ids: `["encoded_company_specialties", "encoded_project_categories"]`
  - applied fixer ids: `["encoded_company_specialties", "encoded_project_categories"]`
  - remaining issue ids: `[]`
  - transformed issue count: `0`
- `scripts/acp/acpctl legacy-validate-core --source-dir tmp/legacy-export-subset --json`
  - ACP wrapper 経由でも同じ fixer summary を確認
- `node scripts/legacy/import_legacy_export.mjs --source-dir tmp/legacy-export-subset --apply`
  - test env DB に再適用し、`companies / projects / job_postings / users` の公開系 text field scan で long hex fragment hit `0`

## 運用メモ
- default は auto-fix enabled
- `--no-auto-fix-known` を付けると、known issue を修復せず report-only で確認できる
- fixer が収束しない場合、import apply は停止する

## 今後の拡張候補
- `jobs -> job_postings` 側の known issue registry
- `legacy users` 正規化時の classifier/fixer
- media migration の incompatible payload classifier
