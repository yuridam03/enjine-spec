#!/usr/bin/env node

import fs from 'node:fs/promises'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { chunk, transformLegacyCore } from './core_migration_mapping.mjs'
import {
  detectTransformedCoreIssues,
  runCoreMigrationKnownFixers,
} from './core_migration_issue_registry.mjs'

function parseArgs(argv) {
  const args = {
    sourceDir: 'tmp/legacy-export-subset',
    apply: false,
    chunkSize: 200,
    summaryOut: null,
    autoFixKnown: true,
  }

  for (let i = 0; i < argv.length; i += 1) {
    const current = argv[i]
    if (current === '--source-dir' && argv[i + 1]) {
      args.sourceDir = argv[i + 1]
      i += 1
    } else if (current === '--apply') {
      args.apply = true
    } else if (current === '--chunk-size' && argv[i + 1]) {
      args.chunkSize = Number(argv[i + 1]) || 200
      i += 1
    } else if (current === '--summary-out' && argv[i + 1]) {
      args.summaryOut = argv[i + 1]
      i += 1
    } else if (current === '--no-auto-fix-known') {
      args.autoFixKnown = false
    } else if (current === '--help' || current === '-h') {
      args.help = true
    }
  }

  return args
}

function usage() {
  console.log(`Usage:
  node scripts/legacy/import_legacy_export.mjs [--source-dir <dir>] [--apply] [--chunk-size <n>] [--summary-out <file>]

Environment:
  NEXT_PUBLIC_SUPABASE_URL
  SUPABASE_SERVICE_ROLE_KEY

Examples:
  node scripts/legacy/import_legacy_export.mjs --source-dir tmp/legacy-export-subset
  node scripts/legacy/import_legacy_export.mjs --source-dir tmp/legacy-export-subset --apply
  node scripts/legacy/import_legacy_export.mjs --source-dir tmp/legacy-export-subset --summary-out tmp/legacy-export/core-summary.json
  node scripts/legacy/import_legacy_export.mjs --source-dir tmp/legacy-export-subset --no-auto-fix-known`)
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

async function upsertTable(supabase, table, rows, chunkSize) {
  for (const part of chunk(rows, chunkSize)) {
    const { error } = await supabase.from(table).upsert(part, { onConflict: 'id' })
    if (error) {
      throw new Error(`${table} upsert failed: ${error.message}`)
    }
  }
}

async function pruneStaleLegacyPlaceholderUsers(supabase, targetUserIds, chunkSize) {
  const { data, error } = await supabase
    .from('users')
    .select('id')
    .like('line_user_id', 'legacy_%')
    .eq('role', 'admin')

  if (error) {
    throw new Error(`users prune lookup failed: ${error.message}`)
  }

  const targetSet = new Set(targetUserIds)
  const staleIds = (data ?? []).map((row) => row.id).filter((id) => !targetSet.has(id))

  for (const part of chunk(staleIds, chunkSize)) {
    const { error: deleteError } = await supabase.from('users').delete().in('id', part)
    if (deleteError) {
      throw new Error(`users prune failed: ${deleteError.message}`)
    }
  }

  return staleIds.length
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    usage()
    process.exit(0)
  }

  const sourceDir = path.resolve(args.sourceDir)
  const companies = await readJson(path.join(sourceDir, 'companies.json'))
  const users = await readJson(path.join(sourceDir, 'users.json'))
  const collaborators = await readJson(path.join(sourceDir, 'collaborators.json'))
  const projects = await readJsonIfExists(path.join(sourceDir, 'projects.json'))
  const jobs = await readJsonIfExists(path.join(sourceDir, 'jobs.json'))

  const sourceBundle = {
    companies,
    users,
    collaborators,
    projects,
    jobs,
  }

  const fixerRun = runCoreMigrationKnownFixers(sourceBundle, {
    autoFixKnown: args.autoFixKnown,
  })

  const { companyRows, userRows, projectRows, summary } = transformLegacyCore(
    fixerRun.sourceBundle,
  )
  const transformedIssues = detectTransformedCoreIssues({
    companyRows,
    userRows,
    projectRows,
  })
  const finalSummary = {
    ...summary,
    fixers: fixerRun.summary,
    issueSamples: {
      detected: fixerRun.detectedIssues,
      remaining: fixerRun.remainingIssues,
      transformed: transformedIssues,
    },
  }

  console.log(JSON.stringify(finalSummary, null, 2))

  if (args.summaryOut) {
    const summaryOutPath = path.resolve(args.summaryOut)
    await fs.mkdir(path.dirname(summaryOutPath), { recursive: true })
    await fs.writeFile(summaryOutPath, JSON.stringify(finalSummary, null, 2) + '\n')
  }

  if (!args.apply) {
    return
  }

  if (fixerRun.remainingIssues.length > 0 || transformedIssues.length > 0) {
    throw new Error('known issue repair did not converge; aborting apply')
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set for --apply')
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  await upsertTable(supabase, 'companies', companyRows, args.chunkSize)
  await upsertTable(supabase, 'users', userRows, args.chunkSize)
  await upsertTable(supabase, 'projects', projectRows, args.chunkSize)
  const prunedUsers = await pruneStaleLegacyPlaceholderUsers(
    supabase,
    userRows.map((row) => row.id),
    args.chunkSize,
  )

  console.log(
    JSON.stringify(
      {
        applied: true,
        companies: companyRows.length,
        users: userRows.length,
        projects: projectRows.length,
        prunedUsers,
        appliedFixers: fixerRun.summary.appliedFixerIds,
      },
      null,
      2,
    ),
  )
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
