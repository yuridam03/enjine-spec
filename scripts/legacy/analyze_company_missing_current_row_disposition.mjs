#!/usr/bin/env node

import fs from 'node:fs/promises'
import path from 'node:path'
import { analyzeMissingCurrentRowDisposition } from './company_missing_current_row_disposition_helpers.mjs'
import { mapCompanyRows } from './core_migration_mapping.mjs'

function parseArgs(argv) {
  const args = {
    sourceDir: 'tmp/legacy-export-full',
    triageDir: 'tmp/task8-6-company-source-missing-triage',
    outDir: 'tmp/task8-7-company-missing-current-row-disposition',
  }

  for (let i = 0; i < argv.length; i += 1) {
    const current = argv[i]
    if (current === '--source-dir' && argv[i + 1]) {
      args.sourceDir = argv[++i]
    } else if (current === '--triage-dir' && argv[i + 1]) {
      args.triageDir = argv[++i]
    } else if (current === '--out-dir' && argv[i + 1]) {
      args.outDir = argv[++i]
    } else if (current === '--help' || current === '-h') {
      args.help = true
    }
  }

  return args
}

function usage() {
  console.log(`Usage:
  node scripts/legacy/analyze_company_missing_current_row_disposition.mjs [--source-dir <dir>] [--triage-dir <dir>] [--out-dir <dir>]

Behavior:
  - Reads legacy companies from <source-dir>/companies.json
  - Reads 8-6 triage artifacts from <triage-dir>
  - Writes disposition summary and option comparison under --out-dir`)
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, 'utf8'))
}

async function writeJson(filePath, payload) {
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  await fs.writeFile(filePath, JSON.stringify(payload, null, 2) + '\n')
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    usage()
    process.exit(0)
  }

  const sourceDir = path.resolve(args.sourceDir)
  const triageDir = path.resolve(args.triageDir)
  const outDir = path.resolve(args.outDir)

  const legacyCompanies = await readJson(path.join(sourceDir, 'companies.json'))
  const triageSummaryFile = await readJson(path.join(triageDir, 'summary.json'))
  const placeholderOnlySample = await readJson(path.join(triageDir, 'placeholder-only.sample.json'))

  const mapped = mapCompanyRows(legacyCompanies)
  const skippedCompanyReasons = mapped.skipped.reduce((acc, row) => {
    acc[row.reason] = (acc[row.reason] || 0) + 1
    return acc
  }, {})

  const report = analyzeMissingCurrentRowDisposition({
    triageSummary: triageSummaryFile.summary,
    skippedCompanyReasons,
    placeholderOnlySample,
  })

  const summary = {
    generatedAt: new Date().toISOString(),
    sourceDir,
    triageDir,
    summary: report.summary,
    recommendation: report.recommendation,
  }

  await writeJson(path.join(outDir, 'summary.json'), summary)
  await writeJson(path.join(outDir, 'option-comparison.json'), report.optionComparison)
  await writeJson(path.join(outDir, 'placeholder-only.sample.json'), report.placeholderOnlySample)

  console.log(JSON.stringify(summary, null, 2))
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
