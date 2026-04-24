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
    json: false,
    autoFixKnown: true,
  }

  for (let i = 0; i < argv.length; i += 1) {
    const current = argv[i]
    if (current === '--source-dir' && argv[i + 1]) {
      args.sourceDir = argv[i + 1]
      i += 1
    } else if (current === '--json') {
      args.json = true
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
  node scripts/legacy/validate_core_migration.mjs [--source-dir <dir>] [--json] [--no-auto-fix-known]

Environment for DB validation:
  NEXT_PUBLIC_SUPABASE_URL
  SUPABASE_SERVICE_ROLE_KEY`)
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

async function fetchRowsByIds(supabase, table, ids) {
  const rows = []
  for (const part of chunk(ids, 200)) {
    const { data, error } = await supabase.from(table).select('id').in('id', part)
    if (error) {
      throw new Error(`${table} validation failed: ${error.message}`)
    }
    rows.push(...(data ?? []))
  }
  return rows
}

async function validateAgainstDb(transformed) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    return { skipped: true, reason: 'supabase_env_missing' }
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const companyIds = transformed.companyRows.map((row) => row.id)
  const userIds = transformed.userRows.map((row) => row.id)
  const projectIds = transformed.projectRows.map((row) => row.id)

  const [companyRows, userRows, projectRows] = await Promise.all([
    fetchRowsByIds(supabase, 'companies', companyIds),
    fetchRowsByIds(supabase, 'users', userIds),
    fetchRowsByIds(supabase, 'projects', projectIds),
  ])

  const existingImportedCompanies = await supabase
    .from('companies')
    .select('id, referral_code, status', { count: 'exact' })
    .like('referral_code', 'legacy-%')

  if (existingImportedCompanies.error) {
    throw new Error(`companies aggregate validation failed: ${existingImportedCompanies.error.message}`)
  }

  const existingImportedUsers = await supabase
    .from('users')
    .select('id, line_user_id, role', { count: 'exact' })
    .like('line_user_id', 'legacy_%')

  if (existingImportedUsers.error) {
    throw new Error(`users aggregate validation failed: ${existingImportedUsers.error.message}`)
  }

  return {
    skipped: false,
    fetched: {
      companies: companyRows.length,
      users: userRows.length,
      projects: projectRows.length,
    },
    expected: {
      companies: companyIds.length,
      users: userIds.length,
      projects: projectIds.length,
    },
    aggregates: {
      importedCompanies: existingImportedCompanies.count ?? null,
      importedUsers: existingImportedUsers.count ?? null,
    },
    missing: {
      companies: companyIds.length - companyRows.length,
      users: userIds.length - userRows.length,
      projects: projectIds.length - projectRows.length,
    },
  }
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

  const fixerRun = runCoreMigrationKnownFixers(
    {
      companies,
      users,
      collaborators,
      projects,
      jobs,
    },
    {
      autoFixKnown: args.autoFixKnown,
    },
  )

  const transformed = transformLegacyCore(fixerRun.sourceBundle)
  const transformedIssues = detectTransformedCoreIssues(transformed)

  const result = {
    summary: {
      ...transformed.summary,
      fixers: fixerRun.summary,
    },
    issueSamples: {
      detected: fixerRun.detectedIssues,
      remaining: fixerRun.remainingIssues,
      transformed: transformedIssues,
    },
    invariants: {
      uniqueCompanyIds:
        new Set(transformed.companyRows.map((row) => row.id)).size === transformed.companyRows.length,
      uniqueUserIds: new Set(transformed.userRows.map((row) => row.id)).size === transformed.userRows.length,
      uniqueProjectIds:
        new Set(transformed.projectRows.map((row) => row.id)).size === transformed.projectRows.length,
      placeholderUsersWithoutEmailOrPhone: transformed.userRows.filter(
        (row) => row.email === null && row.phone_number === null,
      ).length,
      projectsMissingCategories: transformed.projectRows.filter(
        (row) => !Array.isArray(row.required_job_categories) || row.required_job_categories.length === 0,
      ).length,
      projectsMissingQualifications: transformed.projectRows.filter(
        (row) => !Array.isArray(row.required_qualifications) || row.required_qualifications.length === 0,
      ).length,
    },
    db: await validateAgainstDb(transformed),
  }

  if (args.json) {
    console.log(JSON.stringify(result, null, 2))
    return
  }

  console.log(`summary.companies=${result.summary.transformed.companies}`)
  console.log(`summary.users=${result.summary.transformed.users}`)
  console.log(`summary.projects=${result.summary.transformed.projects}`)
  console.log(`projectSources=${JSON.stringify(result.summary.projectSourceCounts)}`)
  console.log(`projectStatuses=${JSON.stringify(result.summary.projectStatuses)}`)
  console.log(`duplicateProjectSignatures=${result.summary.duplicateProjectSignatures}`)
  console.log(`fixers=${JSON.stringify(result.summary.fixers)}`)
  console.log(`issueSamples=${JSON.stringify(result.issueSamples)}`)
  console.log(`invariants=${JSON.stringify(result.invariants)}`)
  console.log(`db=${JSON.stringify(result.db)}`)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
