# Company Data Review Runbook

## 目的

company structured fields の監査・補完・cleanup を、同じ順序と同じ artifact で再実行できるようにする。

対象は `8-3`〜`8-12` で整備した legacy import / audit / remediation 一式。

## 前提

- legacy source export は `tmp/legacy-export-full/companies.json`
- current companies は test DB または `--current-companies-json`
- source of truth は raw legacy source。structured fields は conservative normalize を正とする

## 標準実行順

1. coverage audit

```bash
scripts/acp/acpctl company-audit coverage \
  --env-file tmp/task67-remote.env \
  --out-dir tmp/task8-3-company-structured-audit
```

見るもの:

- `summary.json`
- `coverage-baseline.json`
- `low-confidence.json`
- `malformed.json`
- `rule-candidates.json`

2. source-missing triage

```bash
scripts/acp/acpctl company-audit triage \
  --env-file tmp/task67-remote.env \
  --out-dir tmp/task8-6-company-source-missing-triage
```

見るもの:

- `summary.json`
- `current-missing.sample.json`
- `placeholder-only.sample.json`
- `review-required.sample.json`

3. 一括 summary

```bash
scripts/acp/acpctl company-audit suite \
  --env-file tmp/task67-remote.env \
  --out-dir tmp/task8-10-company-structured-audit-suite
```

まず見るもの:

- `summary.json`
- `coverage-baseline.json`
- `disposition.summary.json`

## 何を自動補正してよいか

### safe auto-fix

- 郵便番号の `1234567 -> 123-4567`
- 電話番号の全角 / ダッシュ揺れ補正
- メールの trim / lowercase
- 都道府県 alias の正規化

### conservative auto-fix

- `city / building` の保守的 split
- malformed structured value の null clear
- placeholder current の detach / delete

### manual review required

- source 自体が blank
- business 的に意味があるか不明な fallback only current
- raw 値が malformed で safe な補正規則をまだ持たないケース

## coverage の読み方

- `rawSourceTotal`: legacy source 全件
- `excludedFromEffectiveCoverage`: current coverage の母数から除外する件数
- `effectiveCoveragePopulation`: 実際に structured 化品質を評価する母数

現状では `source_blank_missing_current_row` は `effective coverage` の母数から除外して読む。

## importer guardrail

Importer は以下を守る。

- `missing_name` row は current company を作らない
- malformed raw は structured field に入れない
- generated fallback display name は `companies.contact_person` に入れない

確認箇所:

- `transformLegacyCore(...).summary.coverageGuards`
- `transformLegacyCore(...).summary.skipped.companyReasons`

## review / cleanup の判断基準

- `low-confidence > 0`: remediation 候補
- `placeholder_only_current > 0`: cleanup 候補
- `review_required_current > 0`: 手動 review 候補
- `source_blank_missing_current_row` のみ: data repair 対象ではなく coverage 除外候補

## 完了条件

- `low-confidence = 0`
- `placeholder_only_current = 0`
- malformed structured current が 0
- coverage baseline が artifact 上で読める

## 関連ファイル

- ACP entrypoint: [company_audit.py](/Users/uenoyama/claude_projects/enjine_app/scripts/acp/company_audit.py)

- [audit_company_structured_fields.mjs](/Users/uenoyama/claude_projects/enjine_app/scripts/legacy/audit_company_structured_fields.mjs)
- [triage_company_source_missing.mjs](/Users/uenoyama/claude_projects/enjine_app/scripts/legacy/triage_company_source_missing.mjs)
- [run_company_structured_audit_suite.mjs](/Users/uenoyama/claude_projects/enjine_app/scripts/legacy/run_company_structured_audit_suite.mjs)
- [core_migration_mapping.mjs](/Users/uenoyama/claude_projects/enjine_app/scripts/legacy/core_migration_mapping.mjs)
