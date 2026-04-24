import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

import { createClient } from '@supabase/supabase-js'

const SOURCE_ROOT_COUNTS = {
  adminTemplates: 252,
  broadcasts: 307,
  changeLogs: 1945,
  collaborators: 2143,
  companies: 3699,
  jobForms: 50,
  jobs: 2374,
  matchingLogs: 32,
  notifications: 26,
  projects: 1253,
  promotions: 1,
  rooms: 920,
  tags: 42,
  topics: 8,
  users_root: 798,
  users_descendants: 113508,
}
const ROUTE_CHECK_TIMEOUT_MS = 10_000

function parseArgs(argv) {
  const args = {
    output: null,
    appBaseUrl: process.env.NEXT_PUBLIC_APP_URL || 'https://enjine-test.yumeno-marketing.jp',
    mediaSummaryPath: null,
  }

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    switch (arg) {
      case '--output':
        args.output = argv[++index]
        break
      case '--app-base-url':
        args.appBaseUrl = argv[++index]
        break
      case '--media-summary':
        args.mediaSummaryPath = argv[++index]
        break
      case '--help':
        printHelp()
        process.exit(0)
      default:
        throw new Error(`unknown argument: ${arg}`)
    }
  }

  if (!args.output) {
    throw new Error('--output is required')
  }

  return args
}

function printHelp() {
  console.log('Usage: node scripts/legacy/reconcile_migration_state.mjs --output <file> [--app-base-url <url>] [--media-summary <file>]')
}

function ensureDir(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
}

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required')
  }
  return createClient(url, key, { auth: { persistSession: false } })
}

async function fetchHeadStatus(url) {
  try {
    const response = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(ROUTE_CHECK_TIMEOUT_MS),
    })
    return {
      status: response.status,
      error: null,
    }
  } catch (error) {
    return {
      status: 0,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  ensureDir(args.output)

  const supabase = getSupabase()

  const [
    companiesCount,
    usersCount,
    projectsCount,
    jobPostingsCount,
    importedJobPostingsCount,
    publishedImportedJobPostingsCount,
    placeholderUsersCount,
    archiveEntityCount,
    archiveRun,
    sampleCompanies,
    sampleProjects,
  ] = await Promise.all([
    supabase.from('companies').select('id', { count: 'exact', head: true }),
    supabase.from('users').select('id', { count: 'exact', head: true }),
    supabase.from('projects').select('id', { count: 'exact', head: true }),
    supabase.from('job_postings').select('id', { count: 'exact', head: true }),
    supabase.from('job_postings').select('id', { count: 'exact', head: true }).like('reference_number', 'JP-LEGACY-%'),
    supabase
      .from('job_postings')
      .select('id', { count: 'exact', head: true })
      .like('reference_number', 'JP-LEGACY-%')
      .eq('status', 'published'),
    supabase.from('users').select('id', { count: 'exact', head: true }).like('line_user_id', 'legacy_%'),
    supabase.from('legacy_entities').select('id', { count: 'exact', head: true }),
    supabase
      .from('legacy_import_runs')
      .select('id,total_records,summary,started_at,completed_at')
      .order('started_at', { ascending: false })
      .limit(1),
    supabase
      .from('legacy_entities')
      .select('path,current_entity_id')
      .eq('root_kind', 'companies')
      .eq('is_root', true)
      .eq('current_entity_type', 'company')
      .limit(3),
    supabase
      .from('projects')
      .select('id,title,status')
      .eq('status', 'published')
      .order('updated_at', { ascending: false })
      .limit(3),
  ])

  const errors = [
    companiesCount.error,
    usersCount.error,
    projectsCount.error,
    jobPostingsCount.error,
    importedJobPostingsCount.error,
    publishedImportedJobPostingsCount.error,
    placeholderUsersCount.error,
    archiveEntityCount.error,
    archiveRun.error,
    sampleCompanies.error,
    sampleProjects.error,
  ].filter(Boolean)

  if (errors.length > 0) {
    throw new Error(errors[0].message)
  }

  const routeChecks = []
  for (const route of ['/companies', '/projects', '/feed/stanby.xml', '/feed/kyujinbox.xml']) {
    const result = await fetchHeadStatus(`${args.appBaseUrl}${route}`)
    routeChecks.push({
      route,
      ...result,
    })
  }

  for (const row of sampleCompanies.data ?? []) {
    const result = await fetchHeadStatus(`${args.appBaseUrl}/companies/${row.current_entity_id}`)
    routeChecks.push({
      route: `/companies/${row.current_entity_id}`,
      legacyPath: row.path,
      ...result,
    })
  }

  for (const row of sampleProjects.data ?? []) {
    const result = await fetchHeadStatus(`${args.appBaseUrl}/projects/${row.id}`)
    routeChecks.push({
      route: `/projects/${row.id}`,
      title: row.title,
      ...result,
    })
  }

  const mediaSummary = args.mediaSummaryPath
    ? JSON.parse(fs.readFileSync(args.mediaSummaryPath, 'utf8'))
    : null

  const archiveSummary = archiveRun.data?.[0] ?? null
  const report = {
    sourceRootCounts: SOURCE_ROOT_COUNTS,
    currentCounts: {
      companies: companiesCount.count ?? 0,
      users: usersCount.count ?? 0,
      projects: projectsCount.count ?? 0,
      jobPostings: jobPostingsCount.count ?? 0,
      importedJobPostings: importedJobPostingsCount.count ?? 0,
      publishedImportedJobPostings: publishedImportedJobPostingsCount.count ?? 0,
      placeholderUsers: placeholderUsersCount.count ?? 0,
      importedCompaniesLinked: archiveSummary?.summary?.linkedCounts?.company ?? 0,
      importedProjectsLinked: archiveSummary?.summary?.linkedCounts?.project ?? 0,
    },
    archive: {
      legacyEntities: archiveEntityCount.count ?? 0,
      latestRun: archiveSummary,
    },
    media: mediaSummary,
    routeChecks,
    acceptedDifferences: [
      'current companies/users totals include prior manual test records in addition to imported legacy placeholders',
      'current projects total includes non-imported test/seed rows in addition to imported linked projects',
      'archive unique rows are lower than total decoded records because 25 duplicate paths were deduplicated before upsert',
      importedJobPostingsCount.count
        ? 'legacy jobs are now imported into current job_postings; only rows with resolvable company linkage and non-empty payloads are promoted'
        : 'legacy jobs remain preserved in archive and are not yet migrated into current job_postings',
      'legacy user root docs were separately sampled from raw export and classified as messaging/system rows; no profile-capable roots have been promoted into current auth',
      'legacy media URLs under storage.googleapis.com remain copy candidates; current test env intentionally keeps reachable originals',
    ],
  }

  fs.writeFileSync(args.output, `${JSON.stringify(report, null, 2)}\n`, 'utf8')
  console.log(JSON.stringify(report, null, 2))
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
