#!/usr/bin/env node

import fs from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { createClient } from '@supabase/supabase-js'
import { looksLikeEncodedLegacyGarbage } from './core_migration_mapping.mjs'

const execFileAsync = promisify(execFile)
const DEFAULT_APP_BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://enjine-test.yumeno-marketing.jp'
const DEFAULT_OUTPUT_DIR = 'tmp/task67-bulk-import-cutover'
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const PAGE_SIZE = 500

function parseArgs(argv) {
  const args = {
    apply: false,
    sourceDir: 'tmp/legacy-export-full',
    archiveInput: 'tmp/legacy-archive/entities.ndjson',
    outputDir: DEFAULT_OUTPUT_DIR,
    appBaseUrl: DEFAULT_APP_BASE_URL,
  }

  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index]
    switch (current) {
      case '--apply':
        args.apply = true
        break
      case '--source-dir':
        args.sourceDir = argv[++index]
        break
      case '--archive-input':
        args.archiveInput = argv[++index]
        break
      case '--output-dir':
        args.outputDir = argv[++index]
        break
      case '--app-base-url':
        args.appBaseUrl = argv[++index]
        break
      case '--help':
      case '-h':
        args.help = true
        break
      default:
        throw new Error(`unknown argument: ${current}`)
    }
  }

  return args
}

function printHelp() {
  console.log(`Usage:
  node scripts/legacy/bulk_import_cutover_rehearsal.mjs [--apply] [--source-dir <dir>] [--archive-input <file>] [--output-dir <dir>] [--app-base-url <url>]

Examples:
  node scripts/legacy/bulk_import_cutover_rehearsal.mjs
  node scripts/legacy/bulk_import_cutover_rehearsal.mjs --apply --output-dir tmp/task67-bulk-import-cutover`)
}

async function ensureDir(dirPath) {
  await fs.mkdir(dirPath, { recursive: true })
}

async function writeJson(filePath, value) {
  await ensureDir(path.dirname(filePath))
  await fs.writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, 'utf8'))
}

async function readNdjson(filePath) {
  try {
    const text = await fs.readFile(filePath, 'utf8')
    return text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => JSON.parse(line))
  } catch (error) {
    if (error && typeof error === 'object' && error.code === 'ENOENT') {
      return []
    }
    throw error
  }
}

async function writeNdjson(filePath, rows) {
  await ensureDir(path.dirname(filePath))
  const body = rows.map((row) => JSON.stringify(row)).join('\n')
  await fs.writeFile(filePath, rows.length > 0 ? `${body}\n` : '', 'utf8')
}

export function extractJsonDocuments(stdout) {
  const documents = []
  let start = -1
  let depth = 0
  let inString = false
  let escaped = false

  for (let index = 0; index < stdout.length; index += 1) {
    const current = stdout[index]

    if (start === -1) {
      if (current === '{') {
        start = index
        depth = 1
        inString = false
        escaped = false
      }
      continue
    }

    if (inString) {
      if (escaped) {
        escaped = false
      } else if (current === '\\') {
        escaped = true
      } else if (current === '"') {
        inString = false
      }
      continue
    }

    if (current === '"') {
      inString = true
      continue
    }

    if (current === '{') {
      depth += 1
      continue
    }

    if (current !== '}') {
      continue
    }

    depth -= 1
    if (depth !== 0) {
      continue
    }

    const raw = stdout.slice(start, index + 1)
    documents.push(JSON.parse(raw))
    start = -1
  }

  return documents
}

function getStepDocument(stepResult, index = 0) {
  return stepResult.documents?.[index] ?? null
}

function getLastStepDocument(stepResult) {
  const documents = stepResult.documents ?? []
  return documents.length > 0 ? documents.at(-1) : null
}

function mediaDecisionIsRemainingLegacy(row) {
  if (row.copyStatus === 'copied' || row.rescueStatus === 'rescued') {
    return false
  }

  if (row.copyStatus === 'planned' || row.rescueStatus === 'planned') {
    return false
  }

  return (
    row.action === 'missing' ||
    row.copyStatus === 'missing' ||
    row.copyStatus === 'failed' ||
    row.rescueStatus === 'failed' ||
    row.rescueStatus === 'skipped'
  )
}

function summarizeMediaDecisionRows(rows) {
  const remainingLegacyExceptions = {
    rows: 0,
    sourceHints: {},
    rescueClasses: {},
    sample: [],
  }

  for (const row of rows) {
    if (!mediaDecisionIsRemainingLegacy(row)) {
      continue
    }
    remainingLegacyExceptions.rows += 1
    const sourceHint = row.sourceHint ?? 'unknown'
    remainingLegacyExceptions.sourceHints[sourceHint] =
      (remainingLegacyExceptions.sourceHints[sourceHint] || 0) + 1
    const rescueClass = row.rescueClass ?? 'unknown'
    remainingLegacyExceptions.rescueClasses[rescueClass] =
      (remainingLegacyExceptions.rescueClasses[rescueClass] || 0) + 1
    if (remainingLegacyExceptions.sample.length < 10) {
      remainingLegacyExceptions.sample.push({
        id: row.id,
        currentEntityId: row.currentEntityId,
        sourceHint,
        rescueClass,
        sourceUrl: row.sourceUrl ?? null,
      })
    }
  }

  return remainingLegacyExceptions
}

export async function mergeMediaDecisionRows({ copyPath, rescuePath, outputPath }) {
  const copyRows = await readNdjson(copyPath)
  const rescueRows = await readNdjson(rescuePath)
  const rescueById = new Map(rescueRows.map((row) => [row.id, row]))
  const merged = []
  const seenIds = new Set()

  for (const row of copyRows) {
    merged.push(rescueById.get(row.id) ?? row)
    seenIds.add(row.id)
  }

  for (const row of rescueRows) {
    if (seenIds.has(row.id)) {
      continue
    }
    merged.push(row)
  }

  await writeNdjson(outputPath, merged)
  return merged
}

function buildMediaSummary({ manifestSummary, copySummary, rescueSummary, applySummary, mergedRows }) {
  return {
    manifest: manifestSummary,
    copy: copySummary,
    rescue: rescueSummary,
    apply: applySummary,
    remainingLegacyExceptions: summarizeMediaDecisionRows(mergedRows),
  }
}

function buildAbortConditions({ coreDry, jobsDry, archiveDry, mediaDry }) {
  const conditions = []

  if (coreDry) {
    const remainingIssues = Array.isArray(coreDry.issueSamples?.remaining)
      ? coreDry.issueSamples.remaining.length
      : coreDry.fixers?.remainingCount ?? 0
    const transformedIssues = Array.isArray(coreDry.issueSamples?.transformed)
      ? coreDry.issueSamples.transformed.length
      : 0
    conditions.push({
      id: 'core.remaining_known_issues',
      blocking: true,
      triggered: remainingIssues > 0,
      summary: `core dry-run remaining known issues=${remainingIssues}`,
    })
    conditions.push({
      id: 'core.transformed_contamination',
      blocking: true,
      triggered: transformedIssues > 0,
      summary: `core transformed contamination findings=${transformedIssues}`,
    })
  }

  if (jobsDry) {
    const unresolvedCompany = jobsDry.skipped?.unresolved_company ?? 0
    const missingTitle = jobsDry.skipped?.missing_title ?? 0
    conditions.push({
      id: 'jobs.unresolved_company_skips',
      blocking: false,
      triggered: unresolvedCompany > 0,
      summary: `jobs skipped unresolved_company=${unresolvedCompany}`,
    })
    conditions.push({
      id: 'jobs.missing_title_skips',
      blocking: false,
      triggered: missingTitle > 0,
      summary: `jobs skipped missing_title=${missingTitle}`,
    })
  }

  if (archiveDry) {
    const totalRecords = archiveDry.totalRecords ?? 0
    const uniqueRecords = archiveDry.uniqueRecords ?? 0
    const linkedCompanies = archiveDry.linkedCounts?.company ?? 0
    const linkedProjects = archiveDry.linkedCounts?.project ?? 0
    conditions.push({
      id: 'archive.empty_summary',
      blocking: true,
      triggered: totalRecords === 0 || uniqueRecords === 0,
      summary: `archive verify totalRecords=${totalRecords} uniqueRecords=${uniqueRecords}`,
    })
    conditions.push({
      id: 'archive.zero_company_links',
      blocking: true,
      triggered: totalRecords > 0 && linkedCompanies === 0,
      summary: `archive verify linked company count=${linkedCompanies}`,
    })
    conditions.push({
      id: 'archive.zero_project_links',
      blocking: true,
      triggered: totalRecords > 0 && linkedProjects === 0,
      summary: `archive verify linked project count=${linkedProjects}`,
    })
  }

  if (mediaDry) {
    const manifestRows = mediaDry.manifest?.manifestRows ?? 0
    const updates = mediaDry.apply?.updates ?? 0
    const remainingLegacyRows = mediaDry.remainingLegacyExceptions?.rows ?? 0
    conditions.push({
      id: 'media.empty_manifest',
      blocking: true,
      triggered: manifestRows === 0,
      summary: `media verify manifestRows=${manifestRows}`,
    })
    conditions.push({
      id: 'media.zero_updates',
      blocking: false,
      triggered: manifestRows > 0 && updates === 0,
      summary: `media verify updates=${updates}`,
    })
    conditions.push({
      id: 'media.remaining_legacy_exceptions',
      blocking: false,
      triggered: remainingLegacyRows > 0,
      summary: `media remaining legacy exceptions=${remainingLegacyRows}`,
    })
  }

  return conditions
}

function hasBlockingAbortConditions(conditions) {
  return conditions.some((condition) => condition.blocking && condition.triggered)
}

function buildResidualIssues({ jobsDry, mediaSummary, reconciliationReport, contaminationScan }) {
  const dataOrigin = []
  const pureUi = []

  const unresolvedCompany = jobsDry?.skipped?.unresolved_company ?? 0
  const missingTitle = jobsDry?.skipped?.missing_title ?? 0
  if (unresolvedCompany > 0 || missingTitle > 0) {
    dataOrigin.push({
      kind: 'legacy_jobs_skipped',
      summary: `legacy jobs still skipped by importer (unresolved_company=${unresolvedCompany}, missing_title=${missingTitle})`,
    })
  }

  const remainingLegacyRows = mediaSummary?.remainingLegacyExceptions?.rows ?? 0
  if (remainingLegacyRows > 0) {
    const rescueClasses = mediaSummary.remainingLegacyExceptions.rescueClasses ?? {}
    const dominantReason =
      Object.entries(rescueClasses)
        .sort((left, right) => right[1] - left[1])[0]
        ?.at(0) ?? 'unknown'
    dataOrigin.push({
      kind: 'legacy_media_exceptions',
      summary: `remaining legacy company media includes ${dominantReason.replaceAll('_', '-')} historical exceptions (${remainingLegacyRows} rows)`,
    })
  }

  if ((contaminationScan?.totalHits ?? 0) > 0) {
    dataOrigin.push({
      kind: 'encoded_contamination',
      summary: `encoded long-hex contamination still exists in current tables (${contaminationScan.totalHits} rows)`,
    })
  }

  for (const routeCheck of reconciliationReport?.routeChecks ?? []) {
    if (routeCheck.status === 200) {
      continue
    }
    pureUi.push({
      kind: 'route_check_failed',
      summary: `route check failed: ${routeCheck.route} returned ${routeCheck.status}`,
    })
  }

  return { dataOrigin, pureUi }
}

function collectEncodedFieldHits(value, fieldPath, hits) {
  if (typeof value === 'string') {
    if (looksLikeEncodedLegacyGarbage(value)) {
      hits.push({ field: fieldPath, value: value.slice(0, 64) })
    }
    return
  }

  if (Array.isArray(value)) {
    value.forEach((entry, index) => collectEncodedFieldHits(entry, `${fieldPath}[${index}]`, hits))
    return
  }

  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      collectEncodedFieldHits(child, fieldPath ? `${fieldPath}.${key}` : key, hits)
    }
  }
}

async function fetchAllRows(supabase, table) {
  const rows = []
  let from = 0

  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1)

    if (error) {
      throw new Error(`${table} contamination scan failed: ${error.message}`)
    }

    const page = data ?? []
    rows.push(...page)
    if (page.length < PAGE_SIZE) {
      break
    }

    from += PAGE_SIZE
  }

  return rows
}

async function defaultContaminationScanner() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    return {
      skipped: true,
      reason: 'supabase_env_missing',
      totalHits: 0,
      tables: {},
    }
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const tables = {}
  let totalHits = 0

  for (const table of ['companies', 'projects', 'job_postings', 'users']) {
    const rows = await fetchAllRows(supabase, table)
    const sample = []
    let rowsWithHits = 0

    for (const row of rows) {
      const hits = []
      collectEncodedFieldHits(row, '', hits)
      if (hits.length === 0) {
        continue
      }
      rowsWithHits += 1
      totalHits += 1
      if (sample.length < 10) {
        sample.push({
          id: row.id ?? null,
          fields: hits.slice(0, 5),
        })
      }
    }

    tables[table] = {
      scannedRows: rows.length,
      rowsWithHits,
      sample,
    }
  }

  return {
    skipped: false,
    totalHits,
    tables,
  }
}

async function defaultCommandRunner({ args, cwd }) {
  const { stdout, stderr } = await execFileAsync(process.execPath, args, {
    cwd,
    env: process.env,
    maxBuffer: 1024 * 1024 * 16,
  })

  return {
    stdout,
    stderr,
    documents: extractJsonDocuments(stdout),
  }
}

function resolveScript(scriptName) {
  return path.join(SCRIPT_DIR, scriptName)
}

function phasePaths(rootDir, phaseName) {
  return {
    root: path.join(rootDir, phaseName),
    summary: (fileName) => path.join(rootDir, phaseName, fileName),
  }
}

async function runJsonStep(commandRunner, label, scriptName, args) {
  return commandRunner({
    label,
    scriptName,
    args: [resolveScript(scriptName), ...args],
    cwd: process.cwd(),
  })
}

export async function runBulkImportCutover(options, deps = {}) {
  const commandRunner = deps.commandRunner ?? defaultCommandRunner
  const contaminationScanner = deps.contaminationScanner ?? defaultContaminationScanner
  const outputDir = path.resolve(options.outputDir ?? DEFAULT_OUTPUT_DIR)
  const dryRunPaths = phasePaths(outputDir, 'dry-run')
  const applyPaths = phasePaths(outputDir, 'apply')
  const reportPath = path.join(outputDir, 'bulk-import-cutover-report.json')
  const reconciliationPath = path.join(outputDir, 'reconciliation-report.json')
  const mediaSummaryPath = path.join(outputDir, 'media-summary.json')

  await ensureDir(dryRunPaths.root)
  await ensureDir(applyPaths.root)

  const report = {
    status: 'ok',
    startedAt: new Date().toISOString(),
    sourceDir: path.resolve(options.sourceDir),
    archiveInput: path.resolve(options.archiveInput),
    outputDir,
    dryRun: {},
    applyRun: null,
    abortConditions: [],
    contaminationScan: null,
    residualIssues: {
      dataOrigin: [],
      pureUi: [],
    },
  }

  report.dryRun.core = getStepDocument(
    await runJsonStep(commandRunner, 'core.dry', 'import_legacy_export.mjs', [
      '--source-dir',
      options.sourceDir,
      '--chunk-size',
      '50',
      '--summary-out',
      dryRunPaths.summary('core-summary.json'),
    ]),
  )

  report.abortConditions.push(...buildAbortConditions({ coreDry: report.dryRun.core }))

  if (hasBlockingAbortConditions(report.abortConditions)) {
    report.status = 'aborted'
    await writeJson(reportPath, report)
    return report
  }

  if (options.apply) {
    const coreApply = await runJsonStep(commandRunner, 'core.apply', 'import_legacy_export.mjs', [
      '--source-dir',
      options.sourceDir,
      '--apply',
      '--chunk-size',
      '50',
      '--summary-out',
      applyPaths.summary('core-summary.json'),
    ])
    report.applyRun = {
      core: {
        summary: getStepDocument(coreApply),
        result: getLastStepDocument(coreApply),
      },
    }
  }

  report.dryRun.jobs = getStepDocument(
    await runJsonStep(commandRunner, 'jobs.dry', 'import_legacy_jobs.mjs', [
      '--source-dir',
      options.sourceDir,
      '--chunk-size',
      '50',
      '--fetch-page-size',
      '200',
      '--summary-out',
      dryRunPaths.summary('jobs-summary.json'),
      '--route-base-url',
      options.appBaseUrl,
      '--skip-legacy-link-update',
    ]),
  )

  if (options.apply) {
    const jobsApply = await runJsonStep(commandRunner, 'jobs.apply', 'import_legacy_jobs.mjs', [
      '--apply',
      '--source-dir',
      options.sourceDir,
      '--chunk-size',
      '50',
      '--fetch-page-size',
      '200',
      '--summary-out',
      applyPaths.summary('jobs-summary.json'),
      '--route-base-url',
      options.appBaseUrl,
      '--skip-legacy-link-update',
    ])
    report.applyRun.jobs = {
      summary: getStepDocument(jobsApply),
      result: getLastStepDocument(jobsApply),
    }
  }

  report.dryRun.archive = getStepDocument(
    await runJsonStep(commandRunner, 'archive.dry', 'import_legacy_archive.mjs', [
      '--input',
      options.archiveInput,
      '--chunk-size',
      '100',
      '--summary-out',
      dryRunPaths.summary('archive-summary.json'),
    ]),
  )

  report.abortConditions.push(...buildAbortConditions({ archiveDry: report.dryRun.archive }))

  if (hasBlockingAbortConditions(report.abortConditions)) {
    report.status = 'aborted'
    await writeJson(reportPath, report)
    return report
  }

  if (options.apply) {
    const archiveApply = await runJsonStep(commandRunner, 'archive.apply', 'import_legacy_archive.mjs', [
      '--input',
      options.archiveInput,
      '--apply',
      '--chunk-size',
      '100',
      '--summary-out',
      applyPaths.summary('archive-summary.json'),
    ])
    report.applyRun.archive = {
      summary: getStepDocument(archiveApply),
      result: getLastStepDocument(archiveApply),
    }
  }

  const dryManifestPath = dryRunPaths.summary('company-media-manifest.ndjson')
  const dryCopyPath = dryRunPaths.summary('company-media-copy.ndjson')
  const dryRescuePath = dryRunPaths.summary('company-media-rescue.ndjson')
  const dryDecisionPath = dryRunPaths.summary('company-media-decisions.ndjson')

  const dryManifest = getStepDocument(
    await runJsonStep(commandRunner, 'media.manifest.dry', 'build_company_media_copy_manifest.mjs', [
      '--output',
      dryManifestPath,
      '--summary-out',
      dryRunPaths.summary('company-media-manifest-summary.json'),
    ]),
  )
  const dryCopy = getStepDocument(
    await runJsonStep(commandRunner, 'media.copy.dry', 'copy_company_media_to_storage.mjs', [
      '--input',
      dryManifestPath,
      '--output',
      dryCopyPath,
      '--summary-out',
      dryRunPaths.summary('company-media-copy-summary.json'),
    ]),
  )
  const dryRescue = getStepDocument(
    await runJsonStep(commandRunner, 'media.rescue.dry', 'rescue_company_media_failures.mjs', [
      '--input',
      dryCopyPath,
      '--output',
      dryRescuePath,
      '--summary-out',
      dryRunPaths.summary('company-media-rescue-summary.json'),
    ]),
  )
  const dryMergedRows = await mergeMediaDecisionRows({
    copyPath: dryCopyPath,
    rescuePath: dryRescuePath,
    outputPath: dryDecisionPath,
  })
  const dryApply = getStepDocument(
    await runJsonStep(commandRunner, 'media.apply.dry', 'apply_company_media_manifest.mjs', [
      '--input',
      dryDecisionPath,
      '--summary-out',
      dryRunPaths.summary('company-media-apply-summary.json'),
    ]),
  )
  report.dryRun.media = buildMediaSummary({
    manifestSummary: dryManifest,
    copySummary: dryCopy,
    rescueSummary: dryRescue,
    applySummary: dryApply,
    mergedRows: dryMergedRows,
  })

  report.abortConditions.push(
    ...buildAbortConditions({
      jobsDry: report.dryRun.jobs,
      mediaDry: report.dryRun.media,
    }),
  )

  if (hasBlockingAbortConditions(report.abortConditions)) {
    report.status = 'aborted'
    await writeJson(reportPath, report)
    return report
  }

  if (options.apply) {
    const applyManifestPath = applyPaths.summary('company-media-manifest.ndjson')
    const applyCopyPath = applyPaths.summary('company-media-copy.ndjson')
    const applyRescuePath = applyPaths.summary('company-media-rescue.ndjson')
    const applyDecisionPath = applyPaths.summary('company-media-decisions.ndjson')

    const applyManifest = getStepDocument(
      await runJsonStep(commandRunner, 'media.manifest.apply', 'build_company_media_copy_manifest.mjs', [
        '--output',
        applyManifestPath,
        '--summary-out',
        applyPaths.summary('company-media-manifest-summary.json'),
      ]),
    )
    const applyCopy = getStepDocument(
      await runJsonStep(commandRunner, 'media.copy.apply', 'copy_company_media_to_storage.mjs', [
        '--input',
        applyManifestPath,
        '--output',
        applyCopyPath,
        '--summary-out',
        applyPaths.summary('company-media-copy-summary.json'),
        '--apply',
      ]),
    )
    const applyRescue = getStepDocument(
      await runJsonStep(commandRunner, 'media.rescue.apply', 'rescue_company_media_failures.mjs', [
        '--input',
        applyCopyPath,
        '--output',
        applyRescuePath,
        '--summary-out',
        applyPaths.summary('company-media-rescue-summary.json'),
        '--apply',
      ]),
    )
    const applyMergedRows = await mergeMediaDecisionRows({
      copyPath: applyCopyPath,
      rescuePath: applyRescuePath,
      outputPath: applyDecisionPath,
    })
    const applyManifestResult = getStepDocument(
      await runJsonStep(commandRunner, 'media.apply.apply', 'apply_company_media_manifest.mjs', [
        '--input',
        applyDecisionPath,
        '--summary-out',
        applyPaths.summary('company-media-apply-summary.json'),
        '--apply',
      ]),
    )

    report.applyRun.media = buildMediaSummary({
      manifestSummary: applyManifest,
      copySummary: applyCopy,
      rescueSummary: applyRescue,
      applySummary: applyManifestResult,
      mergedRows: applyMergedRows,
    })
  }

  const finalMediaSummary = report.applyRun?.media ?? report.dryRun.media
  await writeJson(mediaSummaryPath, finalMediaSummary)

  const reconciliationStep = await runJsonStep(
    commandRunner,
    'reconciliation',
    'reconcile_migration_state.mjs',
    [
      '--output',
      reconciliationPath,
      '--app-base-url',
      options.appBaseUrl,
      '--media-summary',
      mediaSummaryPath,
    ],
  )

  report.reconciliation =
    getStepDocument(reconciliationStep) ?? (await readJson(reconciliationPath))
  report.contaminationScan = await contaminationScanner({
    outputDir,
    sourceDir: options.sourceDir,
    archiveInput: options.archiveInput,
  })
  report.residualIssues = buildResidualIssues({
    jobsDry: report.dryRun.jobs,
    mediaSummary: finalMediaSummary,
    reconciliationReport: report.reconciliation,
    contaminationScan: report.contaminationScan,
  })
  report.reconciliation.contaminationScan = report.contaminationScan
  report.reconciliation.residualIssues = report.residualIssues

  await writeJson(reconciliationPath, report.reconciliation)
  await writeJson(reportPath, report)

  return report
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    printHelp()
    process.exit(0)
  }

  const report = await runBulkImportCutover(args)
  console.log(JSON.stringify(report, null, 2))

  if (report.status === 'aborted') {
    process.exit(2)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  })
}
