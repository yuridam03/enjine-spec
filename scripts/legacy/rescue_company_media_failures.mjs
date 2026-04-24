import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { execFileSync } from 'node:child_process'

import { createClient } from '@supabase/supabase-js'

import { buildCompanyMediaTarget } from './media_copy_helpers.mjs'
import {
  RESCUE_ATTEMPTS,
  classifyRescueCandidate,
  parseSipsProperties,
} from './media_rescue_helpers.mjs'

const DEFAULT_TIMEOUT_MS = 20000
const DEFAULT_CONCURRENCY = 2
const MAX_FILE_BYTES = 8 * 1024 * 1024

function parseArgs(argv) {
  const args = {
    input: null,
    output: null,
    summaryOut: null,
    apply: false,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    concurrency: DEFAULT_CONCURRENCY,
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
      case '--timeout-ms':
        args.timeoutMs = Number.parseInt(argv[++i], 10)
        break
      case '--concurrency':
        args.concurrency = Number.parseInt(argv[++i], 10)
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
  console.log(`Usage: node scripts/legacy/rescue_company_media_failures.mjs --input <task60-copy.ndjson> --output <task61-rescue.ndjson> [options]

Options:
  --apply                  Execute conversion + upload.
  --summary-out <file>     Write summary JSON.
  --timeout-ms <n>         Fetch timeout. Default: ${DEFAULT_TIMEOUT_MS}
  --concurrency <n>        Parallel rescue workers. Default: ${DEFAULT_CONCURRENCY}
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
    return {
      buffer: Buffer.from(await response.arrayBuffer()),
      finalUrl: response.url,
      contentType: response.headers.get('content-type'),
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

function runFileMime(filePath) {
  return execFileSync('file', ['--mime-type', '-b', filePath], { encoding: 'utf8' }).trim()
}

function runSipsInfo(filePath) {
  const output = execFileSync('sips', ['-g', 'format', '-g', 'pixelWidth', '-g', 'pixelHeight', filePath], {
    encoding: 'utf8',
  })
  return parseSipsProperties(output)
}

function tryConvertToJpeg(inputPath, outputDir) {
  for (const attempt of RESCUE_ATTEMPTS) {
    const outputPath = path.join(outputDir, `rescued_${attempt.maxSize}_${attempt.quality}.jpg`)
    execFileSync(
      'sips',
      [
        '-s',
        'format',
        'jpeg',
        '-s',
        'formatOptions',
        String(attempt.quality),
        '-Z',
        String(attempt.maxSize),
        inputPath,
        '--out',
        outputPath,
      ],
      { stdio: 'ignore' },
    )

    const stat = fs.statSync(outputPath)
    if (stat.size <= MAX_FILE_BYTES) {
      return {
        outputPath,
        bytes: stat.size,
        contentType: 'image/jpeg',
        attempt,
      }
    }
  }

  throw new Error('conversion exceeded maximum allowed size')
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
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'task61-media-'))
  const sourcePath = path.join(tempDir, 'source.bin')

  try {
    const fetched = await fetchBinary(row.sourceUrl, args.timeoutMs)
    fs.writeFileSync(sourcePath, fetched.buffer)

    const detectedMime = runFileMime(sourcePath)
    const sipsProperties = runSipsInfo(sourcePath)
    const rescueClass = classifyRescueCandidate({ detectedMime, sipsProperties })

    if (!args.apply || rescueClass !== 'convertible_image') {
      return {
        ...row,
        rescueClass,
        detectedMime,
        sipsProperties,
        rescueStatus: args.apply ? 'skipped' : 'planned',
      }
    }

    const converted = tryConvertToJpeg(sourcePath, tempDir)
    const target = buildCompanyMediaTarget({
      companyId: row.companyId,
      sourceHint: row.sourceHint,
      sourceUrl: row.sourceUrl,
      contentType: 'image/jpeg',
    })
    const destinationPath = target.path.replace(/\.[^.]+$/, '.jpg')

    const { error: uploadError } = await supabase.storage
      .from(target.bucket)
      .upload(destinationPath, fs.readFileSync(converted.outputPath), {
        contentType: 'image/jpeg',
        upsert: true,
      })

    if (uploadError) {
      throw new Error(uploadError.message)
    }

    const replacementUrl = supabase.storage.from(target.bucket).getPublicUrl(destinationPath).data.publicUrl

    return {
      ...row,
      rescueClass,
      detectedMime,
      sipsProperties,
      conversionAttempt: converted.attempt,
      replacementUrl,
      destinationBucket: target.bucket,
      destinationPath,
      contentType: 'image/jpeg',
      finalUrl: fetched.finalUrl,
      sourceStatus: fetched.status,
      bytes: converted.bytes,
      copyStatus: 'copied',
      rescueStatus: 'rescued',
    }
  } catch (error) {
    return {
      ...row,
      rescueStatus: 'failed',
      rescueError: error.message,
    }
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true })
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  ensureDir(args.output)
  if (args.summaryOut) ensureDir(args.summaryOut)

  const rows = readNdjson(args.input).filter((row) => row.copyStatus === 'failed')
  const supabase = getSupabase()
  const processed = await runPool(rows, args.concurrency, (row) => processRow(supabase, row, args))

  const stream = fs.createWriteStream(args.output, { encoding: 'utf8' })
  const rescueStatusCounts = {}
  const rescueClassCounts = {}

  for (const row of processed) {
    stream.write(`${JSON.stringify(row)}\n`)
    rescueStatusCounts[row.rescueStatus] = (rescueStatusCounts[row.rescueStatus] || 0) + 1
    const rescueClass = row.rescueClass ?? 'unknown'
    rescueClassCounts[rescueClass] = (rescueClassCounts[rescueClass] || 0) + 1
  }

  await new Promise((resolve) => stream.end(resolve))

  const summary = {
    rows: processed.length,
    apply: args.apply,
    rescueStatusCounts,
    rescueClassCounts,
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
