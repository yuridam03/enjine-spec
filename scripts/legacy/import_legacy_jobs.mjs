#!/usr/bin/env node

import fs from 'node:fs/promises'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { chunk } from './core_migration_mapping.mjs'
import { transformLegacyJobs } from './job_posting_mapping.mjs'

const LEGACY_REFERENCE_PREFIX = 'JP-LEGACY-'
const ROUTE_CHECK_TIMEOUT_MS = 10_000

function parseArgs(argv) {
  const args = {
    apply: false,
    chunkSize: 200,
    fetchPageSize: 200,
    skipLegacyLinkUpdate: false,
    sourceDir: null,
    summaryOut: null,
    routeBaseUrl: process.env.NEXT_PUBLIC_APP_URL || 'https://enjine-test.yumeno-marketing.jp',
  }

  for (let i = 0; i < argv.length; i += 1) {
    const current = argv[i]
    if (current === '--apply') {
      args.apply = true
    } else if (current === '--source-dir' && argv[i + 1]) {
      args.sourceDir = argv[i + 1]
      i += 1
    } else if (current === '--chunk-size' && argv[i + 1]) {
      args.chunkSize = Number(argv[i + 1]) || 200
      i += 1
    } else if (current === '--fetch-page-size' && argv[i + 1]) {
      args.fetchPageSize = Number(argv[i + 1]) || 200
      i += 1
    } else if (current === '--skip-legacy-link-update') {
      args.skipLegacyLinkUpdate = true
    } else if (current === '--summary-out' && argv[i + 1]) {
      args.summaryOut = argv[i + 1]
      i += 1
    } else if (current === '--route-base-url' && argv[i + 1]) {
      args.routeBaseUrl = argv[i + 1]
      i += 1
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
  node scripts/legacy/import_legacy_jobs.mjs [--apply] [--source-dir <dir>] [--chunk-size <n>] [--fetch-page-size <n>] [--summary-out <file>] [--route-base-url <url>]

Environment:
  NEXT_PUBLIC_SUPABASE_URL
  SUPABASE_SERVICE_ROLE_KEY
`)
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

async function fetchAllRows(queryFactory, pageSize = 1000) {
  const rows = []
  let from = 0

  while (true) {
    const query = queryFactory(from, from + pageSize - 1)
    const { data, error } = await query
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

async function readJsonIfExists(filePath) {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8'))
  } catch (error) {
    if (error && typeof error === 'object' && error.code === 'ENOENT') {
      return null
    }
    throw error
  }
}

async function upsertTable(supabase, table, rows, chunkSize) {
  for (const part of chunk(rows, chunkSize)) {
    const { error } = await supabase.from(table).upsert(part, { onConflict: 'id' })
    if (error) {
      throw new Error(`${table} upsert failed: ${error.message}`)
    }
  }
}

async function pruneStaleImportedJobPostings(supabase, targetIds, chunkSize) {
  const { data, error } = await supabase
    .from('job_postings')
    .select('id')
    .like('reference_number', `${LEGACY_REFERENCE_PREFIX}%`)

  if (error) {
    throw new Error(`job_postings prune lookup failed: ${error.message}`)
  }

  const targetSet = new Set(targetIds)
  const staleIds = (data ?? []).map((row) => row.id).filter((id) => !targetSet.has(id))

  for (const part of chunk(staleIds, chunkSize)) {
    const { error: deleteError } = await supabase.from('job_postings').delete().in('id', part)
    if (deleteError) {
      throw new Error(`job_postings prune failed: ${deleteError.message}`)
    }
  }

  return staleIds.length
}

async function updateLegacyJobLinks(supabase, legacyJobEntityIds, links, chunkSize) {
  for (const part of chunk(legacyJobEntityIds, chunkSize)) {
    const clearResult = await supabase
      .from('legacy_entities')
      .update({ current_entity_type: null, current_entity_id: null })
      .in('id', part)

    if (clearResult.error) {
      throw new Error(`legacy job link clear failed: ${clearResult.error.message}`)
    }
  }

  const updateBatchSize = Math.min(chunkSize, 10)
  for (const part of chunk(links, updateBatchSize)) {
    const updates = part.map((link) =>
      supabase
        .from('legacy_entities')
        .update({
          current_entity_type: 'job_posting',
          current_entity_id: link.currentEntityId,
        })
        .eq('id', link.legacyEntityId),
    )

    const results = await Promise.all(updates)
    const failed = results.find((result) => result.error)
    if (failed?.error) {
      throw new Error(`legacy job link update failed: ${failed.error.message}`)
    }
  }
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

async function buildRouteChecks(routeBaseUrl) {
  const routes = ['/feed/stanby.xml', '/feed/kyujinbox.xml']
  const checks = []

  for (const route of routes) {
    const result = await fetchHeadStatus(`${routeBaseUrl}${route}`)
    checks.push({
      route,
      ...result,
    })
  }

  return checks
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    usage()
    process.exit(0)
  }

  const supabase = getSupabase()
  const sourceJobsPath = args.sourceDir ? path.resolve(args.sourceDir, 'jobs.json') : null
  const sourceJobs = sourceJobsPath ? await readJsonIfExists(sourceJobsPath) : null
  const jobEntities = Array.isArray(sourceJobs)
    ? sourceJobs.map((row) => ({
        id: row.id,
        root_id: row.id,
        payload: row.properties ?? {},
      }))
    : await fetchAllRows(
        (from, to) =>
          supabase
            .from('legacy_entities')
            .select('id,root_id,payload')
            .eq('root_kind', 'jobs')
            .eq('is_root', true)
            .order('root_id', { ascending: true })
            .range(from, to),
        args.fetchPageSize,
      )
  const companyRows = await fetchAllRows((from, to) =>
    supabase
      .from('companies')
      .select('id')
      .range(from, to),
  )

  const { jobPostingRows, legacyJobLinks, summary } = transformLegacyJobs({
    jobs: jobEntities.map((row) => ({
      legacyEntityId: row.id,
      rootId: row.root_id,
      payload: row.payload,
    })),
    companyIds: new Set((companyRows ?? []).map((row) => row.id)),
  })

  const finalSummary = {
    ...summary,
    routeChecks: args.apply ? await buildRouteChecks(args.routeBaseUrl) : [],
  }

  if (!args.apply) {
    if (args.summaryOut) {
      const summaryOutPath = path.resolve(args.summaryOut)
      await fs.mkdir(path.dirname(summaryOutPath), { recursive: true })
      await fs.writeFile(summaryOutPath, JSON.stringify(finalSummary, null, 2) + '\n')
    }
    console.log(JSON.stringify(finalSummary, null, 2))
    return
  }

  await upsertTable(supabase, 'job_postings', jobPostingRows, args.chunkSize)
  const prunedJobPostings = await pruneStaleImportedJobPostings(
    supabase,
    jobPostingRows.map((row) => row.id),
    args.chunkSize,
  )
  if (!args.skipLegacyLinkUpdate) {
    await updateLegacyJobLinks(
      supabase,
      jobEntities.map((row) => row.id),
      legacyJobLinks,
      Math.min(args.chunkSize, 50),
    )
  }

  const appliedSummary = {
    ...finalSummary,
    applied: true,
    jobPostings: jobPostingRows.length,
    prunedJobPostings,
    legacyLinkUpdateSkipped: args.skipLegacyLinkUpdate,
  }

  if (args.summaryOut) {
    const summaryOutPath = path.resolve(args.summaryOut)
    await fs.mkdir(path.dirname(summaryOutPath), { recursive: true })
    await fs.writeFile(summaryOutPath, JSON.stringify(appliedSummary, null, 2) + '\n')
  }

  console.log(JSON.stringify(appliedSummary, null, 2))
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
