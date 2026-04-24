#!/usr/bin/env node

import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import { createClient } from '@supabase/supabase-js'
import { buildArchiveEntityRow, defaultIncludedRootKinds } from './archive_mapping.mjs'
import { chunk } from './core_migration_mapping.mjs'

function parseArgs(argv) {
  const args = {
    input: 'tmp/legacy-archive/entities.ndjson',
    apply: false,
    chunkSize: 500,
    summaryOut: null,
    runId: null,
    sourcePath: null,
    sourceLabel: 'legacy-firestore-export',
  }

  for (let i = 0; i < argv.length; i += 1) {
    const current = argv[i]
    if ((current === '--input' || current === '-i') && argv[i + 1]) {
      args.input = argv[i + 1]
      i += 1
    } else if (current === '--apply') {
      args.apply = true
    } else if (current === '--chunk-size' && argv[i + 1]) {
      args.chunkSize = Number(argv[i + 1]) || 500
      i += 1
    } else if (current === '--summary-out' && argv[i + 1]) {
      args.summaryOut = argv[i + 1]
      i += 1
    } else if (current === '--run-id' && argv[i + 1]) {
      args.runId = argv[i + 1]
      i += 1
    } else if (current === '--source-path' && argv[i + 1]) {
      args.sourcePath = argv[i + 1]
      i += 1
    } else if (current === '--source-label' && argv[i + 1]) {
      args.sourceLabel = argv[i + 1]
      i += 1
    } else if (current === '--help' || current === '-h') {
      args.help = true
    }
  }

  return args
}

function usage() {
  console.log(`Usage:
  node scripts/legacy/import_legacy_archive.mjs [--input <file>] [--apply] [--chunk-size <n>] [--summary-out <file>] [--run-id <id>]

Environment:
  NEXT_PUBLIC_SUPABASE_URL
  SUPABASE_SERVICE_ROLE_KEY

Examples:
  node scripts/legacy/import_legacy_archive.mjs --input tmp/legacy-archive/entities.ndjson
  node scripts/legacy/import_legacy_archive.mjs --input tmp/legacy-archive/entities.ndjson --apply
  node scripts/legacy/import_legacy_archive.mjs --input tmp/legacy-archive/entities.ndjson --summary-out tmp/legacy-archive/import-summary.json`)
}

function newRunId() {
  return `legacy-archive-${new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}`
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function isRetriableUpsertError(message) {
  return /502|503|504|bad gateway|gateway timeout|cloudflare|timeout/i.test(message)
}

async function fetchAllIds(supabase, table, filters = []) {
  const pageSize = 1000
  const ids = new Set()
  let from = 0

  while (true) {
    let query = supabase.from(table).select('id').order('id').range(from, from + pageSize - 1)
    for (const applyFilter of filters) {
      query = applyFilter(query)
    }
    const { data, error } = await query
    if (error) {
      throw new Error(`${table} id fetch failed: ${error.message}`)
    }
    const rows = data ?? []
    for (const row of rows) {
      ids.add(row.id)
    }
    if (rows.length < pageSize) {
      break
    }
    from += pageSize
  }

  return ids
}

async function createLinkSets(supabase) {
  const companyIds = await fetchAllIds(supabase, 'companies', [(query) => query.like('referral_code', 'legacy-%')])
  const projectIds = await fetchAllIds(supabase, 'projects')
  const jobPostingIds = await fetchAllIds(supabase, 'job_postings', [
    (query) => query.like('reference_number', 'JP-LEGACY-%'),
  ])
  return { companyIds, projectIds, jobPostingIds }
}

async function summarizeArchive(inputPath, linkSets, importRunId) {
  const summary = {
    totalRecords: 0,
    uniqueRecords: 0,
    duplicateRecords: 0,
    includedRootKinds: defaultIncludedRootKinds(),
    classificationCounts: {},
    rootKindCounts: {},
    linkedCounts: {},
    rootRecords: 0,
    descendantRecords: 0,
  }
  const seenIds = new Set()

  const stream = fs.createReadStream(inputPath, { encoding: 'utf8' })
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity })

  for await (const line of rl) {
    if (!line.trim()) continue
    const record = JSON.parse(line)
    const row = buildArchiveEntityRow(record, { importRunId, linkSets })
    if (!row) continue

    summary.totalRecords += 1
    if (seenIds.has(row.id)) {
      summary.duplicateRecords += 1
      continue
    }
    seenIds.add(row.id)
    summary.uniqueRecords += 1
    summary.classificationCounts[row.classification] = (summary.classificationCounts[row.classification] || 0) + 1
    summary.rootKindCounts[row.root_kind] = (summary.rootKindCounts[row.root_kind] || 0) + 1
    if (row.is_root) {
      summary.rootRecords += 1
    } else {
      summary.descendantRecords += 1
    }
    if (row.current_entity_type) {
      summary.linkedCounts[row.current_entity_type] = (summary.linkedCounts[row.current_entity_type] || 0) + 1
    }
  }

  return summary
}

async function upsertRows(supabase, rows, chunkSize) {
  for (const part of chunk(rows, chunkSize)) {
    let attempt = 0
    while (true) {
      const { error } = await supabase.from('legacy_entities').upsert(part, { onConflict: 'id' })
      if (!error) {
        break
      }

      attempt += 1
      if (!isRetriableUpsertError(error.message) || attempt >= 5) {
        throw new Error(`legacy_entities upsert failed: ${error.message}`)
      }

      await sleep(attempt * 2000)
    }
  }
}

async function importArchive(inputPath, supabase, linkSets, importRunId, chunkSize) {
  const stream = fs.createReadStream(inputPath, { encoding: 'utf8' })
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity })
  let buffered = []
  const seenIds = new Set()

  for await (const line of rl) {
    if (!line.trim()) continue
    const record = JSON.parse(line)
    const row = buildArchiveEntityRow(record, { importRunId, linkSets })
    if (!row) continue
    if (seenIds.has(row.id)) continue
    seenIds.add(row.id)
    buffered.push(row)
    if (buffered.length >= chunkSize) {
      await upsertRows(supabase, buffered, chunkSize)
      buffered = []
    }
  }

  if (buffered.length > 0) {
    await upsertRows(supabase, buffered, chunkSize)
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    usage()
    process.exit(0)
  }

  const inputPath = path.resolve(args.input)
  const importRunId = args.runId || newRunId()
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set')
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const linkSets = await createLinkSets(supabase)
  const summary = await summarizeArchive(inputPath, linkSets, importRunId)

  if (args.summaryOut) {
    const summaryOutPath = path.resolve(args.summaryOut)
    fs.mkdirSync(path.dirname(summaryOutPath), { recursive: true })
    fs.writeFileSync(summaryOutPath, JSON.stringify(summary, null, 2) + '\n')
  }

  console.log(JSON.stringify(summary, null, 2))

  if (!args.apply) {
    return
  }

  const runRow = {
    id: importRunId,
    source_label: args.sourceLabel,
    source_path: args.sourcePath || inputPath,
    include_root_kinds: summary.includedRootKinds,
    total_records: summary.totalRecords,
    summary,
    completed_at: null,
  }

  const { error: runInsertError } = await supabase.from('legacy_import_runs').upsert(runRow, { onConflict: 'id' })
  if (runInsertError) {
    throw new Error(`legacy_import_runs upsert failed: ${runInsertError.message}`)
  }

  await importArchive(inputPath, supabase, linkSets, importRunId, args.chunkSize)

  const { error: runUpdateError } = await supabase
    .from('legacy_import_runs')
    .update({ completed_at: new Date().toISOString(), summary, total_records: summary.totalRecords })
    .eq('id', importRunId)

  if (runUpdateError) {
    throw new Error(`legacy_import_runs completion update failed: ${runUpdateError.message}`)
  }

  console.log(JSON.stringify({ applied: true, runId: importRunId, totalRecords: summary.totalRecords }, null, 2))
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
