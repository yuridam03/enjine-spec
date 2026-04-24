#!/usr/bin/env node

import fs from 'node:fs/promises'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'

import { chunk, transformLegacyCore } from './core_migration_mapping.mjs'
import { transformLegacyJobs } from './job_posting_mapping.mjs'
import { runCoreMigrationKnownFixers } from './core_migration_issue_registry.mjs'
import {
  buildImportedTargetSets,
  classifyPreservedCurrentRows,
  buildResetSummary,
} from './full_firestore_clean_rehearsal_helpers.mjs'

const PAGE_SIZE = 500

function parseArgs(argv) {
  const args = {
    sourceDir: 'tmp/legacy-export-full',
    outputDir: 'tmp/task67-2-full-firestore-clean-rehearsal/reset',
    chunkSize: 200,
    apply: false,
  }

  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index]
    if (current === '--source-dir' && argv[index + 1]) {
      args.sourceDir = argv[++index]
    } else if (current === '--output-dir' && argv[index + 1]) {
      args.outputDir = argv[++index]
    } else if (current === '--chunk-size' && argv[index + 1]) {
      args.chunkSize = Number(argv[++index]) || 200
    } else if (current === '--apply') {
      args.apply = true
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
  node scripts/legacy/reset_full_firestore_clean_rehearsal_env.mjs [--source-dir <dir>] [--output-dir <dir>] [--chunk-size <n>] [--apply]

Behavior:
  - derives deterministic importer target ids from the full Firestore export
  - snapshots non-imported current rows that depend on imported companies/users
  - deletes only the importer-managed subset so clean rehearsal can rerun safely
  - when --apply is omitted, writes the reset plan and preserve snapshot only`)
}

function getSupabase() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set')
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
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

async function readJsonIfExists(filePath) {
  try {
    return await readJson(filePath)
  } catch (error) {
    if (error && typeof error === 'object' && error.code === 'ENOENT') {
      return []
    }
    throw error
  }
}

function countPreservedRows(preservedRows) {
  return (
    (preservedRows?.users?.length ?? 0) +
    (preservedRows?.projects?.length ?? 0) +
    (preservedRows?.jobPostings?.length ?? 0)
  )
}

async function fetchAllRows(queryFactory, pageSize = PAGE_SIZE) {
  const rows = []
  let from = 0

  while (true) {
    const { data, error } = await queryFactory(from, from + pageSize - 1)
    if (error) {
      throw new Error(error.message)
    }

    const page = data ?? []
    rows.push(...page)
    if (page.length < pageSize) {
      break
    }
    from += pageSize
  }

  return rows
}

async function countRows(queryFactory) {
  const { count, error } = await queryFactory()
  if (error) {
    throw new Error(error.message)
  }
  return count ?? 0
}

async function deleteByIds(supabase, table, ids, chunkSize) {
  if (!Array.isArray(ids) || ids.length === 0) {
    return 0
  }

  let deleted = 0
  for (const part of chunk(ids, chunkSize)) {
    const { error } = await supabase.from(table).delete().in('id', part)
    if (error) {
      throw new Error(`${table} delete failed: ${error.message}`)
    }
    deleted += part.length
  }

  return deleted
}

async function deleteWhereIn(supabase, table, column, ids, chunkSize) {
  if (!Array.isArray(ids) || ids.length === 0) {
    return 0
  }

  let deleted = 0
  for (const part of chunk(ids, chunkSize)) {
    const { error } = await supabase.from(table).delete().in(column, part)
    if (error) {
      throw new Error(`${table} delete failed on ${column}: ${error.message}`)
    }
    deleted += part.length
  }

  return deleted
}

async function fetchRowsWhereIn(supabase, table, columns, column, ids, chunkSize) {
  if (!Array.isArray(ids) || ids.length === 0) {
    return []
  }

  const rows = []
  for (const part of chunk(ids, chunkSize)) {
    const { data, error } = await supabase.from(table).select(columns).in(column, part)
    if (error) {
      throw new Error(`${table} fetch failed on ${column}: ${error.message}`)
    }
    rows.push(...(data ?? []))
  }
  return rows
}

async function updateUsersCompany(supabase, rows, chunkSize, companyId) {
  if (rows.length === 0) {
    return 0
  }

  let updated = 0
  for (const part of chunk(rows, chunkSize)) {
    const ids = part.map((row) => row.id)
    const { error } = await supabase.from('users').update({ company_id: companyId }).in('id', ids)
    if (error) {
      throw new Error(`users detach failed: ${error.message}`)
    }
    updated += ids.length
  }

  return updated
}

async function loadSourceBundle(sourceDir) {
  const companies = await readJson(path.join(sourceDir, 'companies.json'))
  const users = await readJsonIfExists(path.join(sourceDir, 'users.json'))
  const collaborators = await readJsonIfExists(path.join(sourceDir, 'collaborators.json'))
  const projects = await readJsonIfExists(path.join(sourceDir, 'projects.json'))
  const jobs = await readJsonIfExists(path.join(sourceDir, 'jobs.json'))
  return { companies, users, collaborators, projects, jobs }
}

function buildTargetManifest(sourceBundle) {
  const fixerRun = runCoreMigrationKnownFixers(sourceBundle, { autoFixKnown: true })
  const core = transformLegacyCore(fixerRun.sourceBundle)
  const jobs = transformLegacyJobs({
    jobs: sourceBundle.jobs.map((row) => ({
      legacyEntityId: row.id,
      rootId: row.id,
      payload: row.properties ?? {},
    })),
    companyIds: new Set(core.companyRows.map((row) => row.id)),
  })

  return {
    fixerSummary: fixerRun.summary,
    coreSummary: core.summary,
    jobsSummary: jobs.summary,
    targets: buildImportedTargetSets({
      companyRows: core.companyRows,
      userRows: core.userRows,
      projectRows: core.projectRows,
      jobPostingRows: jobs.jobPostingRows,
    }),
  }
}

async function buildCurrentSnapshot(supabase) {
  const [users, projects, jobPostings] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase
        .from('users')
        .select('*')
        .order('id', { ascending: true })
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from('projects')
        .select('*')
        .order('id', { ascending: true })
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from('job_postings')
        .select('*')
        .order('id', { ascending: true })
        .range(from, to),
    ),
  ])

  return { users, projects, jobPostings }
}

async function buildDependentCounts(supabase, preservedRows) {
  const preservedProjectIds = preservedRows.projects.map((row) => row.id)
  const preservedUserIds = preservedRows.users.map((row) => row.id)

  const counts = {
    projectApplications:
      preservedProjectIds.length > 0
        ? await countRows(() =>
            supabase
              .from('applications')
              .select('id', { count: 'exact', head: true })
              .in('project_id', preservedProjectIds),
          )
        : 0,
    projectChatRooms:
      preservedProjectIds.length > 0
        ? await countRows(() =>
            supabase
              .from('chat_rooms')
              .select('id', { count: 'exact', head: true })
              .in('project_id', preservedProjectIds),
          )
        : 0,
    userNotifications:
      preservedUserIds.length > 0
        ? await countRows(() =>
            supabase
              .from('notifications')
              .select('id', { count: 'exact', head: true })
              .in('user_id', preservedUserIds),
          )
        : 0,
  }

  return counts
}

async function collectIdsForProjectDependents(supabase, projectIds) {
  const chatRooms = await fetchRowsWhereIn(supabase, 'chat_rooms', 'id', 'project_id', projectIds, 200)
  const applicationIds = await fetchRowsWhereIn(
    supabase,
    'applications',
    'id',
    'project_id',
    projectIds,
    200,
  )

  return {
    chatRoomIds: chatRooms.map((row) => row.id),
    applicationIds: applicationIds.map((row) => row.id),
  }
}

async function buildResetPlan({ supabase, sourceDir }) {
  const sourceBundle = await loadSourceBundle(sourceDir)
  const manifest = buildTargetManifest(sourceBundle)
  const currentSnapshot = await buildCurrentSnapshot(supabase)
  const preservedRows = classifyPreservedCurrentRows({
    currentUsers: currentSnapshot.users,
    currentProjects: currentSnapshot.projects,
    currentJobPostings: currentSnapshot.jobPostings,
    importedTargets: manifest.targets,
  })

  const dependentCounts = await buildDependentCounts(supabase, preservedRows)
  const archiveCounts = {
    legacyEntities: await countRows(() =>
      supabase.from('legacy_entities').select('id', { count: 'exact', head: true }),
    ),
    legacyImportRuns: await countRows(() =>
      supabase.from('legacy_import_runs').select('id', { count: 'exact', head: true }),
    ),
  }

  const currentTotals = {
    users: currentSnapshot.users.length,
    projects: currentSnapshot.projects.length,
    jobPostings: currentSnapshot.jobPostings.length,
  }
  const importedCounts = {
    companies: manifest.targets.companyIds.size,
    users: manifest.targets.userIds.size,
    projects: manifest.targets.projectIds.size,
    jobPostings: manifest.targets.jobPostingIds.size,
  }

  return {
    manifest,
    preservedRows,
    currentTotals,
    archiveCounts,
    summary: buildResetSummary({
      importedCounts,
      currentTotals,
      preservedRows,
      dependentCounts,
      archiveCounts,
    }),
  }
}

async function maybeReuseExistingPreserveSnapshot({ outputDir, preservedRows, apply }) {
  const snapshotPath = path.join(outputDir, 'preserve-snapshot.json')
  const existing = await readJsonIfExists(snapshotPath)
  if (!apply || countPreservedRows(preservedRows) > 0 || countPreservedRows(existing) === 0) {
    return preservedRows
  }
  return existing
}

async function applyReset({ supabase, plan, outputDir, chunkSize }) {
  const companyIds = [...plan.manifest.targets.companyIds]
  const userIds = [...plan.manifest.targets.userIds]
  const projectIds = [...plan.manifest.targets.projectIds]
  const jobPostingIds = [...plan.manifest.targets.jobPostingIds]

  const preservedUsers = plan.preservedRows.users
  const preservedProjects = plan.preservedRows.projects
  const preservedJobPostings = plan.preservedRows.jobPostings

  const allProjectIdsForCleanup = [...new Set([...projectIds, ...preservedProjects.map((row) => row.id)])]
  const projectDependents = await collectIdsForProjectDependents(supabase, allProjectIdsForCleanup)

  const importedUserRows = await fetchRowsWhereIn(
    supabase,
    'users',
    'id, phone_number',
    'id',
    userIds,
    200,
  )
  const importedPhoneNumbers = importedUserRows
    .map((row) => row.phone_number)
    .filter((value) => typeof value === 'string' && value.length > 0)

  const applied = {
    preservedCurrent: {
      detachedUsers: 0,
      deletedProjects: 0,
      deletedJobPostings: 0,
    },
    deleted: {},
  }

  applied.preservedCurrent.detachedUsers = await updateUsersCompany(
    supabase,
    preservedUsers,
    chunkSize,
    null,
  )
  applied.preservedCurrent.deletedProjects = await deleteByIds(
    supabase,
    'projects',
    preservedProjects.map((row) => row.id),
    chunkSize,
  )
  applied.preservedCurrent.deletedJobPostings = await deleteByIds(
    supabase,
    'job_postings',
    preservedJobPostings.map((row) => row.id),
    chunkSize,
  )

  applied.deleted.notifications = await deleteWhereIn(supabase, 'notifications', 'user_id', userIds, chunkSize)
  applied.deleted.messagesByRoom = await deleteWhereIn(
    supabase,
    'messages',
    'chat_room_id',
    projectDependents.chatRoomIds,
    chunkSize,
  )
  applied.deleted.messagesBySender = await deleteWhereIn(
    supabase,
    'messages',
    'sender_user_id',
    userIds,
    chunkSize,
  )
  applied.deleted.chatRoomParticipantsByRoom = await deleteWhereIn(
    supabase,
    'chat_room_participants',
    'chat_room_id',
    projectDependents.chatRoomIds,
    chunkSize,
  )
  applied.deleted.badgeApplicationsByCompany = await deleteWhereIn(
    supabase,
    'badge_applications',
    'company_id',
    companyIds,
    chunkSize,
  )
  applied.deleted.badgeApplicationsByUser = await deleteWhereIn(
    supabase,
    'badge_applications',
    'applicant_user_id',
    userIds,
    chunkSize,
  )
  applied.deleted.purchaseOrders = await deleteWhereIn(
    supabase,
    'purchase_orders',
    'project_id',
    allProjectIdsForCleanup,
    chunkSize,
  )
  applied.deleted.paymentRecords = await deleteWhereIn(
    supabase,
    'payment_records',
    'recorded_by_user_id',
    userIds,
    chunkSize,
  )
  applied.deleted.invoicesByProject = await deleteWhereIn(
    supabase,
    'invoices',
    'project_id',
    allProjectIdsForCleanup,
    chunkSize,
  )
  applied.deleted.invoicesByCompany = await deleteWhereIn(
    supabase,
    'invoices',
    'company_id',
    companyIds,
    chunkSize,
  )
  applied.deleted.invoicesByClientCompany = await deleteWhereIn(
    supabase,
    'invoices',
    'client_company_id',
    companyIds,
    chunkSize,
  )
  applied.deleted.invoicesByCreator = await deleteWhereIn(
    supabase,
    'invoices',
    'created_by_user_id',
    userIds,
    chunkSize,
  )
  applied.deleted.applicationsByProject = await deleteWhereIn(
    supabase,
    'applications',
    'project_id',
    allProjectIdsForCleanup,
    chunkSize,
  )
  applied.deleted.applicationsByCompany = await deleteWhereIn(
    supabase,
    'applications',
    'applicant_company_id',
    companyIds,
    chunkSize,
  )
  applied.deleted.reviewsByProject = await deleteWhereIn(
    supabase,
    'reviews',
    'project_id',
    allProjectIdsForCleanup,
    chunkSize,
  )
  applied.deleted.reviewsByReviewer = await deleteWhereIn(
    supabase,
    'reviews',
    'reviewer_company_id',
    companyIds,
    chunkSize,
  )
  applied.deleted.reviewsByTarget = await deleteWhereIn(
    supabase,
    'reviews',
    'target_company_id',
    companyIds,
    chunkSize,
  )
  applied.deleted.referralsByReferrer = await deleteWhereIn(
    supabase,
    'referrals',
    'referrer_company_id',
    companyIds,
    chunkSize,
  )
  applied.deleted.referralsByReferred = await deleteWhereIn(
    supabase,
    'referrals',
    'referred_company_id',
    companyIds,
    chunkSize,
  )
  applied.deleted.chatRooms = await deleteByIds(supabase, 'chat_rooms', projectDependents.chatRoomIds, chunkSize)
  applied.deleted.jobPostings = await deleteByIds(supabase, 'job_postings', jobPostingIds, chunkSize)
  applied.deleted.projects = await deleteByIds(supabase, 'projects', projectIds, chunkSize)
  applied.deleted.smsVerificationCodes = await deleteWhereIn(
    supabase,
    'sms_verification_codes',
    'phone_number',
    importedPhoneNumbers,
    chunkSize,
  )
  applied.deleted.users = await deleteByIds(supabase, 'users', userIds, chunkSize)
  const legacyEntityIds = (
    await fetchAllRows((from, to) =>
      supabase
        .from('legacy_entities')
        .select('id')
        .order('id', { ascending: true })
        .range(from, to),
    )
  ).map((row) => row.id)
  applied.deleted.legacyEntities = await deleteByIds(
    supabase,
    'legacy_entities',
    legacyEntityIds,
    chunkSize,
  )
  const legacyImportRunIds = (
    await fetchAllRows((from, to) =>
      supabase
        .from('legacy_import_runs')
        .select('id')
        .order('id', { ascending: true })
        .range(from, to),
    )
  ).map((row) => row.id)
  applied.deleted.legacyImportRuns = await deleteByIds(
    supabase,
    'legacy_import_runs',
    legacyImportRunIds,
    chunkSize,
  )
  applied.deleted.companies = await deleteByIds(supabase, 'companies', companyIds, chunkSize)

  const applySummary = {
    applied: true,
    importedCounts: plan.summary.importedCounts,
    preservedCurrent: applied.preservedCurrent,
    deleted: applied.deleted,
    snapshotPath: path.join(outputDir, 'preserve-snapshot.json'),
  }
  return applySummary
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    usage()
    process.exit(0)
  }

  const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..')
  const sourceDir = path.resolve(repoRoot, args.sourceDir)
  const outputDir = path.resolve(repoRoot, args.outputDir)
  const supabase = getSupabase()

  await ensureDir(outputDir)

  const plan = await buildResetPlan({ supabase, sourceDir })
  plan.preservedRows = await maybeReuseExistingPreserveSnapshot({
    outputDir,
    preservedRows: plan.preservedRows,
    apply: args.apply,
  })
  plan.summary = buildResetSummary({
    importedCounts: plan.summary.importedCounts,
    currentTotals: plan.currentTotals,
    preservedRows: plan.preservedRows,
    dependentCounts: plan.summary.dependentCounts,
    archiveCounts: plan.archiveCounts,
  })
  await writeJson(path.join(outputDir, 'summary.json'), plan.summary)
  await writeJson(path.join(outputDir, 'preserve-snapshot.json'), plan.preservedRows)

  if (!args.apply) {
    console.log(JSON.stringify(plan.summary, null, 2))
    return
  }

  if (plan.summary.goNoGo.ok === false) {
    throw new Error(`reset aborted: ${plan.summary.goNoGo.blockers.join('; ')}`)
  }

  const applySummary = await applyReset({
    supabase,
    plan,
    outputDir,
    chunkSize: args.chunkSize,
  })

  await writeJson(path.join(outputDir, 'applied.json'), applySummary)
  console.log(JSON.stringify(applySummary, null, 2))
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
