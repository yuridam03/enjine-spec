#!/usr/bin/env node

import fs from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { buildStructuredFieldsReimportSummary } from './full_firestore_reimport_rehearsal_helpers.mjs'

const execFileAsync = promisify(execFile)
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))

function parseArgs(argv) {
  const args = {
    sourceDir: 'tmp/legacy-export-full',
    archiveInput: 'tmp/legacy-archive/entities.ndjson',
    outputDir: 'tmp/task67-1-full-firestore-reimport-structured-fields-rehearsal',
    envFile: 'tmp/task67-remote.env',
    baselineReport:
      'tmp/task67-bulk-import-cutover-remote-rerun6/bulk-import-cutover-report.json',
    appBaseUrl: process.env.NEXT_PUBLIC_APP_URL || 'https://enjine-test.yumeno-marketing.jp',
  }

  for (let i = 0; i < argv.length; i += 1) {
    const current = argv[i]
    if (current === '--source-dir' && argv[i + 1]) {
      args.sourceDir = argv[++i]
    } else if (current === '--archive-input' && argv[i + 1]) {
      args.archiveInput = argv[++i]
    } else if (current === '--output-dir' && argv[i + 1]) {
      args.outputDir = argv[++i]
    } else if (current === '--env-file' && argv[i + 1]) {
      args.envFile = argv[++i]
    } else if (current === '--baseline-report' && argv[i + 1]) {
      args.baselineReport = argv[++i]
    } else if (current === '--app-base-url' && argv[i + 1]) {
      args.appBaseUrl = argv[++i]
    } else if (current === '--help' || current === '-h') {
      args.help = true
    } else {
      throw new Error(`unknown argument: ${current}`)
    }
  }

  return args
}

function usage() {
  console.log(`Usage:
  node scripts/legacy/rehearse_full_firestore_reimport_structured_fields.mjs [--source-dir <dir>] [--archive-input <file>] [--output-dir <dir>] [--env-file <file>] [--baseline-report <file>] [--app-base-url <url>]

Behavior:
  1. run company structured audit suite before import
  2. run bulk_import_cutover_rehearsal with --apply
  3. run company structured audit suite after import
  4. emit deterministic skip / structured coverage summary under --output-dir`)
}

async function ensureDir(dirPath) {
  await fs.mkdir(dirPath, { recursive: true })
}

async function writeJson(filePath, payload) {
  await ensureDir(path.dirname(filePath))
  await fs.writeFile(filePath, JSON.stringify(payload, null, 2) + '\n')
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, 'utf8'))
}

async function readJsonIfExists(filePath) {
  try {
    return await readJson(filePath)
  } catch (error) {
    if (error && typeof error === 'object' && error.code === 'ENOENT') {
      return null
    }
    throw error
  }
}

async function readEnvFile(filePath) {
  const content = await fs.readFile(filePath, 'utf8')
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

async function runNodeScript(scriptName, args) {
  const scriptPath = path.join(SCRIPT_DIR, scriptName)
  const { stdout, stderr } = await execFileAsync(process.execPath, [scriptPath, ...args], {
    cwd: path.resolve(SCRIPT_DIR, '../..'),
    env: process.env,
    maxBuffer: 1024 * 1024 * 32,
  })
  return { stdout, stderr }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    usage()
    process.exit(0)
  }

  const repoRoot = path.resolve(SCRIPT_DIR, '../..')
  const outputDir = path.resolve(repoRoot, args.outputDir)
  const beforeAuditDir = path.join(outputDir, 'before-audit')
  const bulkDir = path.join(outputDir, 'bulk-import-cutover')
  const afterAuditDir = path.join(outputDir, 'after-audit')
  const envFile = path.resolve(repoRoot, args.envFile)
  const baselineReportPath = path.resolve(repoRoot, args.baselineReport)

  await ensureDir(outputDir)
  await readEnvFile(envFile)

  await runNodeScript('run_company_structured_audit_suite.mjs', [
    '--source-dir',
    args.sourceDir,
    '--out-dir',
    path.relative(repoRoot, beforeAuditDir),
    '--env-file',
    path.relative(repoRoot, envFile),
  ])

  await runNodeScript('bulk_import_cutover_rehearsal.mjs', [
    '--apply',
    '--source-dir',
    args.sourceDir,
    '--archive-input',
    args.archiveInput,
    '--output-dir',
    path.relative(repoRoot, bulkDir),
    '--app-base-url',
    args.appBaseUrl,
  ])

  await runNodeScript('run_company_structured_audit_suite.mjs', [
    '--source-dir',
    args.sourceDir,
    '--out-dir',
    path.relative(repoRoot, afterAuditDir),
    '--env-file',
    path.relative(repoRoot, envFile),
  ])

  const beforeAuditSummary = await readJson(path.join(beforeAuditDir, 'summary.json'))
  const bulkReport = await readJson(path.join(bulkDir, 'bulk-import-cutover-report.json'))
  const afterAuditSummary = await readJson(path.join(afterAuditDir, 'summary.json'))
  const baselineReport = await readJsonIfExists(baselineReportPath)

  const summary = buildStructuredFieldsReimportSummary({
    currentReport: bulkReport,
    beforeAuditSummary,
    afterAuditSummary,
    baselineReport,
  })

  await writeJson(path.join(outputDir, 'summary.json'), summary)
  await writeJson(path.join(outputDir, 'skip-determinism.json'), summary.skipDeterminism)
  await writeJson(path.join(outputDir, 'structured-fields.json'), summary.structuredFields)
  await writeJson(path.join(outputDir, 'go-no-go.json'), summary.goNoGo)

  console.log(JSON.stringify(summary, null, 2))

  if (!summary.goNoGo.ok) {
    process.exitCode = 1
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
