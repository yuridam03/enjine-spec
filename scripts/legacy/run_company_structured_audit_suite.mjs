#!/usr/bin/env node

import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { analyzeCompanyStructuredCoverage } from './company_structured_audit_helpers.mjs'
import { analyzeCompanySourceMissingTriage } from './company_source_missing_triage_helpers.mjs'
import { analyzeMissingCurrentRowDisposition } from './company_missing_current_row_disposition_helpers.mjs'
import { buildCompanyStructuredAuditSuiteSummary } from './company_structured_audit_suite_helpers.mjs'
import { transformLegacyCore } from './core_migration_mapping.mjs'

function parseArgs(argv) {
  const args = {
    sourceDir: 'tmp/legacy-export-full',
    outDir: 'tmp/task8-10-company-structured-audit-suite',
    sampleLimit: 100,
    currentCompaniesJson: null,
    noDb: false,
    envFile: null,
  }

  for (let i = 0; i < argv.length; i += 1) {
    const current = argv[i]
    if (current === '--source-dir' && argv[i + 1]) {
      args.sourceDir = argv[i + 1]
      i += 1
    } else if (current === '--out-dir' && argv[i + 1]) {
      args.outDir = argv[i + 1]
      i += 1
    } else if (current === '--sample-limit' && argv[i + 1]) {
      args.sampleLimit = Number(argv[i + 1]) || 100
      i += 1
    } else if (current === '--current-companies-json' && argv[i + 1]) {
      args.currentCompaniesJson = argv[i + 1]
      i += 1
    } else if (current === '--env-file' && argv[i + 1]) {
      args.envFile = argv[i + 1]
      i += 1
    } else if (current === '--no-db') {
      args.noDb = true
    } else if (current === '--help' || current === '-h') {
      args.help = true
    }
  }

  return args
}

function usage() {
  console.log(`Usage:
  node scripts/legacy/run_company_structured_audit_suite.mjs [--source-dir <dir>] [--out-dir <dir>] [--sample-limit <n>] [--current-companies-json <file>] [--env-file <file>] [--no-db]

Behavior:
  - Reads legacy companies from <source-dir>/companies.json
  - Loads current companies either from --current-companies-json or Supabase
  - Runs coverage audit + source-missing triage + disposition summary
  - Writes aggregate and child artifacts under --out-dir`)
}

function scriptDirname() {
  return path.dirname(fileURLToPath(import.meta.url))
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, 'utf8'))
}

async function writeJson(filePath, payload) {
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  await fs.writeFile(filePath, JSON.stringify(payload, null, 2) + '\n')
}

async function readEnvFile(filePath) {
  let content
  try {
    content = await fs.readFile(filePath, 'utf8')
  } catch (error) {
    if (error && typeof error === 'object' && error.code === 'ENOENT') {
      return
    }
    throw error
  }

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const index = line.indexOf('=')
    if (index <= 0) continue
    const key = line.slice(0, index).trim()
    let value = line.slice(index + 1).trim()
    if (!/^[A-Z0-9_]+$/.test(key)) continue
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1)
    }
    if (!process.env[key]) {
      process.env[key] = value
    }
  }
}

async function ensureRepoEnv(explicitEnvFile) {
  const repoRoot = path.resolve(scriptDirname(), '../..')
  if (explicitEnvFile) {
    await readEnvFile(path.resolve(repoRoot, explicitEnvFile))
    return
  }

  await readEnvFile(path.join(repoRoot, '.env.local'))
  await readEnvFile(path.join(repoRoot, '.env.production'))
}

async function fetchCurrentCompaniesFromDb(args) {
  await ensureRepoEnv(args.envFile)

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set')
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const rows = []
  const pageSize = 1000
  for (let from = 0; ; from += pageSize) {
    const to = from + pageSize - 1
    const { data, error } = await supabase
      .from('companies')
      .select(
        'id, name, address, contact_info, postal_code, prefecture, city, street_address, building, contact_phone, contact_email, contact_person, contact_notes',
      )
      .order('id', { ascending: true })
      .range(from, to)

    if (error) {
      throw new Error(`companies select failed: ${error.message}`)
    }

    const batch = data ?? []
    rows.push(...batch)
    if (batch.length < pageSize) break
  }

  return rows
}

async function loadCurrentCompanies(args) {
  if (args.currentCompaniesJson) {
    return readJson(path.resolve(args.currentCompaniesJson))
  }
  if (args.noDb) return []
  return fetchCurrentCompaniesFromDb(args)
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    usage()
    process.exit(0)
  }

  const sourceDir = path.resolve(args.sourceDir)
  const outDir = path.resolve(args.outDir)
  const legacyCompanies = await readJson(path.join(sourceDir, 'companies.json'))
  const currentCompanies = await loadCurrentCompanies(args)

  const auditReport = analyzeCompanyStructuredCoverage({
    legacyCompanies,
    currentCompanies,
    sampleLimit: args.sampleLimit,
  })
  const sourceMissingReport = analyzeCompanySourceMissingTriage({
    legacyCompanies,
    currentCompanies,
    sampleLimit: args.sampleLimit,
  })
  const importerSummary = transformLegacyCore({
    companies: legacyCompanies,
    users: [],
    collaborators: [],
    projects: [],
    jobs: [],
  }).summary
  const dispositionReport = analyzeMissingCurrentRowDisposition({
    triageSummary: sourceMissingReport.summary,
    skippedCompanyReasons: importerSummary?.skipped?.companyReasons ?? {},
    placeholderOnlySample: sourceMissingReport.placeholderOnlySample,
  })

  const summary = {
    generatedAt: new Date().toISOString(),
    sourceDir,
    currentSource:
      args.currentCompaniesJson ?? (args.noDb ? 'none' : 'supabase:companies'),
    summary: buildCompanyStructuredAuditSuiteSummary({
      auditSummary: auditReport.summary,
      sourceMissingSummary: sourceMissingReport.summary,
      dispositionSummary: dispositionReport.summary,
      importerSummary,
    }),
  }

  await writeJson(path.join(outDir, 'summary.json'), summary)
  await writeJson(path.join(outDir, 'audit.summary.json'), auditReport.summary)
  await writeJson(path.join(outDir, 'audit.low-confidence.json'), auditReport.lowConfidenceRows)
  await writeJson(path.join(outDir, 'audit.medium-confidence.json'), auditReport.mediumConfidenceRows)
  await writeJson(path.join(outDir, 'audit.malformed.json'), auditReport.malformedRows)
  await writeJson(path.join(outDir, 'audit.rule-candidates.json'), auditReport.ruleCandidates)
  await writeJson(path.join(outDir, 'source-missing.summary.json'), sourceMissingReport.summary)
  await writeJson(
    path.join(outDir, 'source-missing.current-missing.sample.json'),
    sourceMissingReport.currentMissingSample,
  )
  await writeJson(
    path.join(outDir, 'source-missing.placeholder-only.sample.json'),
    sourceMissingReport.placeholderOnlySample,
  )
  await writeJson(
    path.join(outDir, 'source-missing.review-required.sample.json'),
    sourceMissingReport.reviewRequiredSample,
  )
  await writeJson(path.join(outDir, 'disposition.summary.json'), dispositionReport.summary)
  await writeJson(path.join(outDir, 'disposition.option-comparison.json'), dispositionReport.optionComparison)
  await writeJson(path.join(outDir, 'coverage-baseline.json'), summary.summary.coverageBaseline)

  console.log(JSON.stringify(summary, null, 2))
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
