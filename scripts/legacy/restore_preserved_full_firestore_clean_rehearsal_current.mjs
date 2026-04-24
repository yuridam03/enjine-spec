#!/usr/bin/env node

import fs from 'node:fs/promises'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'

import { chunk } from './core_migration_mapping.mjs'

function parseArgs(argv) {
  const args = {
    input: 'tmp/task67-2-full-firestore-clean-rehearsal/reset/preserve-snapshot.json',
    outputDir: 'tmp/task67-2-full-firestore-clean-rehearsal/restore',
    chunkSize: 200,
    apply: false,
  }

  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index]
    if (current === '--input' && argv[index + 1]) {
      args.input = argv[++index]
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
  node scripts/legacy/restore_preserved_full_firestore_clean_rehearsal_current.mjs [--input <file>] [--output-dir <dir>] [--chunk-size <n>] [--apply]

Behavior:
  - restores non-imported current rows that were detached/deleted before clean rehearsal reset
  - users are upserted first, then projects, then job_postings`)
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

async function upsertTable(supabase, table, rows, chunkSize) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return 0
  }

  for (const part of chunk(rows, chunkSize)) {
    const { error } = await supabase.from(table).upsert(part, { onConflict: 'id' })
    if (error) {
      throw new Error(`${table} upsert failed: ${error.message}`)
    }
  }

  return rows.length
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    usage()
    process.exit(0)
  }

  const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..')
  const inputPath = path.resolve(repoRoot, args.input)
  const outputDir = path.resolve(repoRoot, args.outputDir)

  const preserved = await readJson(inputPath)
  const summary = {
    status: 'ok',
    input: inputPath,
    rows: {
      users: preserved.users?.length ?? 0,
      projects: preserved.projects?.length ?? 0,
      jobPostings: preserved.jobPostings?.length ?? 0,
    },
    restored: null,
  }

  await ensureDir(outputDir)
  await writeJson(path.join(outputDir, 'summary.json'), summary)

  if (!args.apply) {
    console.log(JSON.stringify(summary, null, 2))
    return
  }

  const supabase = getSupabase()
  summary.restored = {
    users: await upsertTable(supabase, 'users', preserved.users ?? [], args.chunkSize),
    projects: await upsertTable(supabase, 'projects', preserved.projects ?? [], args.chunkSize),
    jobPostings: await upsertTable(
      supabase,
      'job_postings',
      preserved.jobPostings ?? [],
      args.chunkSize,
    ),
  }

  await writeJson(path.join(outputDir, 'applied.json'), summary)
  console.log(JSON.stringify(summary, null, 2))
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
