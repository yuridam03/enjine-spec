import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

import { createClient } from '@supabase/supabase-js'

import { buildCompanyMediaTarget } from './media_copy_helpers.mjs'

const DEFAULT_CONCURRENCY = 4
const DEFAULT_TIMEOUT_MS = 20000

function parseArgs(argv) {
  const args = {
    input: null,
    output: null,
    summaryOut: null,
    apply: false,
    concurrency: DEFAULT_CONCURRENCY,
    timeoutMs: DEFAULT_TIMEOUT_MS,
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    switch (arg) {
      case '--input':
        args.input = argv[++i]
        break
      case '--output':
        args.output = argv[++i]
        break
      case '--summary-out':
        args.summaryOut = argv[++i]
        break
      case '--apply':
        args.apply = true
        break
      case '--concurrency':
        args.concurrency = Number.parseInt(argv[++i], 10)
        break
      case '--timeout-ms':
        args.timeoutMs = Number.parseInt(argv[++i], 10)
        break
      case '--help':
        printHelp()
        process.exit(0)
      default:
        throw new Error(`unknown argument: ${arg}`)
    }
  }

  if (!args.input || !args.output) {
    throw new Error('--input and --output are required')
  }

  return args
}

function printHelp() {
  console.log(`Usage: node scripts/legacy/copy_company_media_to_storage.mjs --input <manifest.ndjson> --output <result.ndjson> [options]

Options:
  --apply                  Execute fetch + upload. Without this, emit planned rows only.
  --summary-out <file>     Write summary JSON.
  --concurrency <n>        Parallel uploads. Default: ${DEFAULT_CONCURRENCY}
  --timeout-ms <n>         Fetch timeout per file. Default: ${DEFAULT_TIMEOUT_MS}
`)
}

function ensureDir(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
}

function readNdjson(filePath) {
  return fs
    .readFileSync(filePath, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line))
}

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required')
  }
  return createClient(url, key, { auth: { persistSession: false } })
}

function withTimeout(timeoutMs) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  return { controller, timeout }
}

async function fetchBinary(url, timeoutMs) {
  const { controller, timeout } = withTimeout(timeoutMs)
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
    })
    clearTimeout(timeout)

    if (!response.ok) {
      throw new Error(`fetch failed with status ${response.status}`)
    }

    const arrayBuffer = await response.arrayBuffer()
    return {
      buffer: Buffer.from(arrayBuffer),
      contentType: response.headers.get('content-type'),
      finalUrl: response.url,
      status: response.status,
    }
  } catch (error) {
    clearTimeout(timeout)
    if (error.name === 'AbortError') {
      throw new Error('timeout')
    }
    throw error
  }
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length)
  let index = 0

  async function next() {
    const current = index
    if (current >= items.length) return
    index += 1
    results[current] = await worker(items[current], current)
    await next()
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => next())
  await Promise.all(workers)
  return results
}

async function processRow(supabase, row, args) {
  if (!args.apply) {
    return {
      ...row,
      copyStatus: 'planned',
    }
  }

  try {
    const fetched = await fetchBinary(row.sourceUrl, args.timeoutMs)
    const target = buildCompanyMediaTarget({
      companyId: row.companyId,
      sourceHint: row.sourceHint,
      sourceUrl: row.sourceUrl,
      contentType: fetched.contentType,
    })

    const { error: uploadError } = await supabase.storage
      .from(target.bucket)
      .upload(target.path, fetched.buffer, {
        contentType: fetched.contentType ?? undefined,
        upsert: true,
      })

    if (uploadError) {
      throw new Error(uploadError.message)
    }

    const replacementUrl = supabase.storage.from(target.bucket).getPublicUrl(target.path).data.publicUrl

    return {
      ...row,
      destinationBucket: target.bucket,
      destinationPath: target.path,
      replacementUrl,
      contentType: fetched.contentType,
      finalUrl: fetched.finalUrl,
      sourceStatus: fetched.status,
      bytes: fetched.buffer.length,
      copyStatus: 'copied',
    }
  } catch (error) {
    return {
      ...row,
      copyStatus: 'failed',
      error: error.message,
    }
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  ensureDir(args.output)
  if (args.summaryOut) ensureDir(args.summaryOut)

  const rows = readNdjson(args.input)
  const supabase = getSupabase()
  const processed = await runPool(rows, args.concurrency, (row) => processRow(supabase, row, args))

  const stream = fs.createWriteStream(args.output, { encoding: 'utf8' })
  const copyStatusCounts = {}
  let bytesCopied = 0

  for (const row of processed) {
    stream.write(`${JSON.stringify(row)}\n`)
    copyStatusCounts[row.copyStatus] = (copyStatusCounts[row.copyStatus] || 0) + 1
    bytesCopied += row.bytes ?? 0
  }

  await new Promise((resolve) => stream.end(resolve))

  const summary = {
    rows: processed.length,
    apply: args.apply,
    copyStatusCounts,
    bytesCopied,
  }

  if (args.summaryOut) {
    fs.writeFileSync(args.summaryOut, `${JSON.stringify(summary, null, 2)}\n`, 'utf8')
  }

  console.log(JSON.stringify(summary, null, 2))
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
