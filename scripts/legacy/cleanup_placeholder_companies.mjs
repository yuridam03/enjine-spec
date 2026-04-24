#!/usr/bin/env node

import fs from 'node:fs/promises'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import {
  PLACEHOLDER_COMPANY_IDS,
  PLACEHOLDER_REFERENCE_CHECKS,
  summarizeReferenceCounts,
} from './company_placeholder_cleanup_helpers.mjs'

function parseArgs(argv) {
  const args = {
    envFile: null,
    outDir: 'tmp/task8-8-company-placeholder-cleanup',
    apply: false,
  }

  for (let i = 0; i < argv.length; i += 1) {
    const current = argv[i]
    if (current === '--env-file' && argv[i + 1]) {
      args.envFile = argv[++i]
    } else if (current === '--out-dir' && argv[i + 1]) {
      args.outDir = argv[++i]
    } else if (current === '--apply') {
      args.apply = true
    } else if (current === '--help' || current === '-h') {
      args.help = true
    }
  }

  return args
}

function usage() {
  console.log(`Usage:
  node scripts/legacy/cleanup_placeholder_companies.mjs --env-file <file> [--out-dir <dir>] [--apply]

Behavior:
  - inspects placeholder company refs
  - writes cleanup summary under --out-dir
  - when --apply, detaches users from placeholder companies and deletes those companies`)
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
    if (!process.env[key]) process.env[key] = value
  }
}

async function writeJson(filePath, payload) {
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  await fs.writeFile(filePath, JSON.stringify(payload, null, 2) + '\n')
}

async function countRefs(supabase, companyId) {
  const counts = {}
  for (const [table, column] of PLACEHOLDER_REFERENCE_CHECKS) {
    let query = supabase.from(table).select('id', { count: 'exact', head: true })
    if (column === 'company_ids') query = query.contains(column, [companyId])
    else query = query.eq(column, companyId)
    const { count, error } = await query
    if (error) throw new Error(`${table}.${column} count failed: ${error.message}`)
    counts[`${table}.${column}`] = count ?? 0
  }
  return counts
}

async function fetchUsers(supabase, companyId) {
  const { data, error } = await supabase
    .from('users')
    .select('id, company_id, role, display_name')
    .eq('company_id', companyId)

  if (error) throw new Error(`users fetch failed for ${companyId}: ${error.message}`)
  return data ?? []
}

async function applyCleanup(supabase, usersByCompany) {
  const detachedUsers = []
  for (const [companyId, users] of Object.entries(usersByCompany)) {
    for (const user of users) {
      const { error } = await supabase
        .from('users')
        .update({
          company_id: null,
          role: 'member',
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.id)
        .eq('company_id', companyId)
      if (error) throw new Error(`user detach failed for ${user.id}: ${error.message}`)
      detachedUsers.push({ companyId, userId: user.id })
    }
  }

  const deletedCompanies = []
  for (const companyId of PLACEHOLDER_COMPANY_IDS) {
    const { error } = await supabase.from('companies').delete().eq('id', companyId)
    if (error) throw new Error(`company delete failed for ${companyId}: ${error.message}`)
    deletedCompanies.push(companyId)
  }

  return { detachedUsers, deletedCompanies }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help || !args.envFile) {
    usage()
    process.exit(args.help ? 0 : 1)
  }

  await readEnvFile(args.envFile)
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const referenceCountsByCompany = {}
  const usersByCompany = {}
  for (const companyId of PLACEHOLDER_COMPANY_IDS) {
    referenceCountsByCompany[companyId] = await countRefs(supabase, companyId)
    usersByCompany[companyId] = await fetchUsers(supabase, companyId)
  }

  const refSummary = summarizeReferenceCounts(referenceCountsByCompany)
  const summary = {
    generatedAt: new Date().toISOString(),
    companies: PLACEHOLDER_COMPANY_IDS,
    referenceCountsByCompany,
    usersByCompany,
    cleanupAllowed: refSummary.cleanupAllowed,
    blockers: refSummary.blockers,
    apply: args.apply,
  }

  await writeJson(path.join(args.outDir, 'summary.json'), summary)

  if (!args.apply) {
    console.log(JSON.stringify(summary, null, 2))
    return
  }

  if (!refSummary.cleanupAllowed) {
    throw new Error('cleanup blocked by remaining references')
  }

  const applied = await applyCleanup(supabase, usersByCompany)
  await writeJson(path.join(args.outDir, 'applied.json'), applied)
  console.log(JSON.stringify({ ...summary, applied }, null, 2))
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
