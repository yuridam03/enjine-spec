import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const DEFAULT_CONCURRENCY = 8
const DEFAULT_TIMEOUT_MS = 10000

const LEGACY_MEDIA_HOSTS = new Set([
  'storage.googleapis.com',
  'firebasestorage.googleapis.com',
])

function parseArgs(argv) {
  const args = {
    input: null,
    output: null,
    summaryOut: null,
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
  console.log(`Usage: node scripts/legacy/probe_media_refs.mjs --input <inventory.ndjson> --output <decisions.ndjson> [options]

Options:
  --summary-out <file>       Write summary JSON.
  --concurrency <n>          Probe concurrency. Default: ${DEFAULT_CONCURRENCY}
  --timeout-ms <n>           Timeout per request. Default: ${DEFAULT_TIMEOUT_MS}
  --help                     Show this help.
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

function withTimeout(timeoutMs) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  return { controller, timeout }
}

async function fetchProbe(url, timeoutMs) {
  const attempts = [
    {
      method: 'HEAD',
      headers: {},
    },
    {
      method: 'GET',
      headers: { Range: 'bytes=0-0' },
    },
  ]

  for (const attempt of attempts) {
    const { controller, timeout } = withTimeout(timeoutMs)
    try {
      const response = await fetch(url, {
        method: attempt.method,
        redirect: 'follow',
        headers: attempt.headers,
        signal: controller.signal,
      })
      clearTimeout(timeout)
      return {
        reachable: response.status >= 200 && response.status < 400,
        status: response.status,
        finalUrl: response.url,
        contentType: response.headers.get('content-type'),
      }
    } catch (error) {
      clearTimeout(timeout)
      if (attempt === attempts.at(-1)) {
        return {
          reachable: false,
          status: null,
          finalUrl: null,
          contentType: null,
          error: error.name === 'AbortError' ? 'timeout' : error.message,
        }
      }
    }
  }

  return { reachable: false, status: null, finalUrl: null, contentType: null, error: 'unknown' }
}

function classifyAction(ref, probeResult) {
  if (!probeResult.reachable) {
    return 'missing'
  }

  if (ref.refType === 'media' && LEGACY_MEDIA_HOSTS.has(ref.host)) {
    return 'copy'
  }

  return 'keep'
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

async function main() {
  const args = parseArgs(process.argv.slice(2))
  ensureDir(args.output)
  if (args.summaryOut) ensureDir(args.summaryOut)

  const refs = readNdjson(args.input)
  const uniqueUrls = [...new Set(refs.map((ref) => ref.url))]

  const probeEntries = await runPool(uniqueUrls, args.concurrency, async (url) => {
    const result = await fetchProbe(url, args.timeoutMs)
    return [url, result]
  })
  const probeByUrl = new Map(probeEntries)

  const actionCounts = {}
  const hostCounts = {}
  const output = fs.createWriteStream(args.output, { encoding: 'utf8' })

  for (const ref of refs) {
    const probe = probeByUrl.get(ref.url)
    const action = classifyAction(ref, probe)
    actionCounts[action] = (actionCounts[action] || 0) + 1
    hostCounts[ref.host || '(empty)'] = (hostCounts[ref.host || '(empty)'] || 0) + 1

    output.write(
      `${JSON.stringify({
        ...ref,
        probe,
        action,
      })}\n`,
    )
  }

  await new Promise((resolve) => output.end(resolve))

  const summary = {
    totalRefs: refs.length,
    uniqueUrls: uniqueUrls.length,
    actionCounts,
    hostCounts: Object.fromEntries(
      Object.entries(hostCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 50),
    ),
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
