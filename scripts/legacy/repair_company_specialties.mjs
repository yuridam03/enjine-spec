#!/usr/bin/env node

import fs from 'node:fs/promises'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { asStringArray, chunk, looksLikeEncodedLegacyGarbage, mapCompanyRows } from './core_migration_mapping.mjs'

function parseArgs(argv) {
  const args = {
    sourceDir: 'tmp/legacy-export-subset',
    apply: false,
    chunkSize: 200,
    summaryOut: null,
  }

  for (let i = 0; i < argv.length; i += 1) {
    const current = argv[i]
    if (current === '--source-dir' && argv[i + 1]) {
      args.sourceDir = argv[++i]
    } else if (current === '--apply') {
      args.apply = true
    } else if (current === '--chunk-size' && argv[i + 1]) {
      args.chunkSize = Number(argv[++i]) || 200
    } else if (current === '--summary-out' && argv[i + 1]) {
      args.summaryOut = argv[++i]
    } else if (current === '--help' || current === '-h') {
      args.help = true
    }
  }

  return args
}

function usage() {
  console.log(`Usage:
  node scripts/legacy/repair_company_specialties.mjs [--source-dir <dir>] [--apply] [--chunk-size <n>] [--summary-out <file>]

Environment:
  NEXT_PUBLIC_SUPABASE_URL
  SUPABASE_SERVICE_ROLE_KEY`)
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, 'utf8'))
}

async function updateCompanies(supabase, rows, chunkSize) {
  for (const part of chunk(rows, chunkSize)) {
    await Promise.all(
      part.map(async (row) => {
        const { id, ...payload } = row
        const { error } = await supabase.from('companies').update(payload).eq('id', id)
        if (error) {
          throw new Error(`companies update failed for ${id}: ${error.message}`)
        }
      }),
    )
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
  const { companyRows } = mapCompanyRows(companies)
  const garbageSourceCompanies = companies.filter((item) => {
    const props = item.properties ?? {}
    return [
      ...asStringArray(props.constructionType),
      ...asStringArray(props.constructionWorkDistinction),
      ...asStringArray(props.mainConstruction),
    ].some((value) => looksLikeEncodedLegacyGarbage(value))
  }).length

  const rowsToApply = companyRows.map((row) => ({
    id: row.id,
    strengths: row.strengths,
    specialties: row.specialties,
    updated_at: row.updated_at,
  }))

  const summary = {
    sourceCompanies: companies.length,
    mappedCompanies: companyRows.length,
    applyRows: rowsToApply.length,
    garbageSourceCompanies,
  }

  console.log(JSON.stringify(summary, null, 2))

  if (args.summaryOut) {
    const summaryOutPath = path.resolve(args.summaryOut)
    await fs.mkdir(path.dirname(summaryOutPath), { recursive: true })
    await fs.writeFile(summaryOutPath, JSON.stringify(summary, null, 2) + '\n')
  }

  if (!args.apply) {
    return
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set for --apply')
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  await updateCompanies(supabase, rowsToApply, args.chunkSize)

  console.log(
    JSON.stringify(
      {
        applied: true,
        companies: rowsToApply.length,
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
