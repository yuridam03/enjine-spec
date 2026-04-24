#!/usr/bin/env node

import fs from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'

import { buildCleanCutoverSummary } from './full_firestore_clean_rehearsal_helpers.mjs'

const execFileAsync = promisify(execFile)
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))

function parseArgs(argv) {
  const args = {
    sourceDir: 'tmp/legacy-export-full',
    archiveInput: 'tmp/legacy-archive/entities.ndjson',
    outputDir: 'tmp/task67-2-full-firestore-clean-rehearsal',
    envFile: 'tmp/task67-remote.env',
    appBaseUrl: process.env.NEXT_PUBLIC_APP_URL || 'https://enjine-test.yumeno-marketing.jp',
  }

  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index]
    if (current === '--source-dir' && argv[index + 1]) {
      args.sourceDir = argv[++index]
    } else if (current === '--archive-input' && argv[index + 1]) {
      args.archiveInput = argv[++index]
    } else if (current === '--output-dir' && argv[index + 1]) {
      args.outputDir = argv[++index]
    } else if (current === '--env-file' && argv[index + 1]) {
      args.envFile = argv[++index]
    } else if (current === '--app-base-url' && argv[index + 1]) {
      args.appBaseUrl = argv[++index]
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
  node scripts/legacy/rehearse_full_firestore_clean_cutover.mjs [--source-dir <dir>] [--archive-input <file>] [--output-dir <dir>] [--env-file <file>] [--app-base-url <url>]

Behavior:
  1. reset imported legacy subset from the rehearsal env while preserving non-imported current rows
  2. run bulk_import_cutover_rehearsal with --apply
  3. restore preserved current rows
  4. run company structured audit suite
  5. emit go/no-go summary under --output-dir`)
}

async function ensureDir(dirPath) {
  await fs.mkdir(dirPath, { recursive: true })
}

async function writeJson(filePath, payload) {
  await ensureDir(path.dirname(filePath))
  await fs.writeFile(filePath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, 'utf8'))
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
    maxBuffer: 1024 * 1024 * 64,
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
  const resetDir = path.join(outputDir, 'reset')
  const bulkDir = path.join(outputDir, 'bulk-import-cutover')
  const restoreDir = path.join(outputDir, 'restore')
  const afterAuditDir = path.join(outputDir, 'after-audit')
  const envFile = path.resolve(repoRoot, args.envFile)

  await ensureDir(outputDir)
  await readEnvFile(envFile)

  await runNodeScript('reset_full_firestore_clean_rehearsal_env.mjs', [
    '--apply',
    '--source-dir',
    args.sourceDir,
    '--output-dir',
    path.relative(repoRoot, resetDir),
  ])

  let bulkError = null
  try {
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
  } catch (error) {
    bulkError = error
  }

  let restoreError = null
  try {
    await runNodeScript('restore_preserved_full_firestore_clean_rehearsal_current.mjs', [
      '--apply',
      '--input',
      path.relative(repoRoot, path.join(resetDir, 'preserve-snapshot.json')),
      '--output-dir',
      path.relative(repoRoot, restoreDir),
    ])
  } catch (error) {
    restoreError = error
  }

  if (bulkError) {
    if (restoreError) {
      throw new Error(
        `bulk cutover failed: ${bulkError instanceof Error ? bulkError.message : String(bulkError)}; restore also failed: ${
          restoreError instanceof Error ? restoreError.message : String(restoreError)
        }`,
      )
    }
    throw bulkError
  }
  if (restoreError) {
    throw restoreError
  }

  await runNodeScript('run_company_structured_audit_suite.mjs', [
    '--source-dir',
    args.sourceDir,
    '--out-dir',
    path.relative(repoRoot, afterAuditDir),
    '--env-file',
    path.relative(repoRoot, envFile),
  ])

  const resetSummary = await readJson(path.join(resetDir, 'summary.json'))
  const resetApplySummary = await readJson(path.join(resetDir, 'applied.json'))
  const bulkReport = await readJson(path.join(bulkDir, 'bulk-import-cutover-report.json'))
  const restoreSummary = await readJson(path.join(restoreDir, 'applied.json'))
  const afterAuditSummary = await readJson(path.join(afterAuditDir, 'summary.json'))

  const summary = buildCleanCutoverSummary({
    resetSummary,
    resetApplySummary,
    bulkReport,
    afterAuditSummary,
    restoreSummary,
  })

  await writeJson(path.join(outputDir, 'summary.json'), summary)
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
