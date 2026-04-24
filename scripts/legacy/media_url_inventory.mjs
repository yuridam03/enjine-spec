import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

import { createClient } from '@supabase/supabase-js'

const DEFAULT_BATCH_SIZE = 1000

function parseArgs(argv) {
  const args = {
    output: null,
    summaryOut: null,
    batchSize: DEFAULT_BATCH_SIZE,
    rootKinds: null,
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    switch (arg) {
      case '--output':
        args.output = argv[++i]
        break
      case '--summary-out':
        args.summaryOut = argv[++i]
        break
      case '--batch-size':
        args.batchSize = Number.parseInt(argv[++i], 10)
        break
      case '--root-kinds':
        args.rootKinds = argv[++i]
          .split(',')
          .map((value) => value.trim())
          .filter(Boolean)
        break
      case '--help':
        printHelp()
        process.exit(0)
      default:
        throw new Error(`unknown argument: ${arg}`)
    }
  }

  if (!args.output) {
    throw new Error('--output is required')
  }

  if (!Number.isFinite(args.batchSize) || args.batchSize <= 0) {
    throw new Error('--batch-size must be a positive integer')
  }

  return args
}

function printHelp() {
  console.log(`Usage: node scripts/legacy/media_url_inventory.mjs --output <file> [options]

Options:
  --summary-out <file>         Write summary JSON.
  --batch-size <n>             Supabase page size. Default: ${DEFAULT_BATCH_SIZE}
  --root-kinds a,b,c           Restrict root kinds.
  --help                       Show this help.
`)
}

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required')
  }
  return createClient(url, key, { auth: { persistSession: false } })
}

function ensureDir(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
}

function looksLikeUrl(value) {
  return typeof value === 'string' && /^https?:\/\/\S+$/i.test(value.trim())
}

function normalizeUrl(value) {
  return value.trim()
}

function stringifyKeyPath(parts) {
  return parts
    .map((part) => (typeof part === 'number' ? `[${part}]` : String(part)))
    .join('.')
    .replace(/\.\[/g, '[')
}

function flattenUrls(value, keyPath = [], refs = []) {
  if (looksLikeUrl(value)) {
    refs.push({ url: normalizeUrl(value), keyPath: stringifyKeyPath(keyPath), rawValue: value })
    return refs
  }

  if (Array.isArray(value)) {
    value.forEach((item, index) => flattenUrls(item, [...keyPath, index], refs))
    return refs
  }

  if (value && typeof value === 'object') {
    for (const [key, nested] of Object.entries(value)) {
      flattenUrls(nested, [...keyPath, key], refs)
    }
  }

  return refs
}

function hostOf(url) {
  try {
    return new URL(url).host
  } catch {
    return ''
  }
}

function inferRefType(keyPath) {
  const normalized = keyPath.toLowerCase()
  if (/iconurl|logo|avatar/.test(normalized)) return { refType: 'media', sourceHint: 'company_logo' }
  if (/coverurl|photo|image/.test(normalized)) return { refType: 'media', sourceHint: 'company_photo' }
  if (/file|document|certificat/.test(normalized)) return { refType: 'document', sourceHint: 'document' }
  if (/hpurl/.test(normalized)) return { refType: 'external_url', sourceHint: 'website' }
  if (/facebookurl/.test(normalized)) return { refType: 'external_url', sourceHint: 'facebook' }
  if (/instagramurl/.test(normalized)) return { refType: 'external_url', sourceHint: 'instagram' }
  if (/xurl|twitter/.test(normalized)) return { refType: 'external_url', sourceHint: 'x' }
  return { refType: 'external_url', sourceHint: 'other_url' }
}

function buildInventoryRow(entity, ref) {
  const { refType, sourceHint } = inferRefType(ref.keyPath)
  const rawId = [
    entity.id,
    ref.keyPath,
    ref.url,
  ].join('|')

  return {
    id: createHash('sha1').update(rawId).digest('hex'),
    legacyEntityId: entity.id,
    rootKind: entity.root_kind,
    rootId: entity.root_id,
    entityKind: entity.entity_kind,
    entityId: entity.entity_id,
    path: entity.path,
    currentEntityType: entity.current_entity_type,
    currentEntityId: entity.current_entity_id,
    keyPath: ref.keyPath,
    url: ref.url,
    host: hostOf(ref.url),
    refType,
    sourceHint,
  }
}

function countBy(items, key) {
  const counts = {}
  for (const item of items) {
    const value = item[key] || '(empty)'
    counts[value] = (counts[value] || 0) + 1
  }
  return counts
}

async function fetchBatch(supabase, args, lastId) {
  let query = supabase
    .from('legacy_entities')
    .select('id,root_kind,root_id,entity_kind,entity_id,path,current_entity_type,current_entity_id,payload')
    .order('id', { ascending: true })
    .limit(args.batchSize)

  if (lastId) {
    query = query.gt('id', lastId)
  }

  if (args.rootKinds?.length) {
    query = query.in('root_kind', args.rootKinds)
  }

  const { data, error } = await query
  if (error) {
    throw new Error(error.message)
  }

  return data ?? []
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const supabase = getSupabase()

  ensureDir(args.output)
  if (args.summaryOut) ensureDir(args.summaryOut)

  const stream = fs.createWriteStream(args.output, { encoding: 'utf8' })
  let lastId = null
  let scannedEntities = 0
  let matchedEntities = 0
  let totalRefs = 0
  const refTypeCounts = {}
  const sourceHintCounts = {}
  const hostCounts = {}

  while (true) {
    const batch = await fetchBatch(supabase, args, lastId)
    if (batch.length === 0) break

    for (const entity of batch) {
      scannedEntities += 1
      const refs = flattenUrls(entity.payload ?? {})
      if (refs.length > 0) {
        matchedEntities += 1
      }

      for (const ref of refs) {
        const row = buildInventoryRow(entity, ref)
        stream.write(`${JSON.stringify(row)}\n`)
        totalRefs += 1
        refTypeCounts[row.refType] = (refTypeCounts[row.refType] || 0) + 1
        sourceHintCounts[row.sourceHint] = (sourceHintCounts[row.sourceHint] || 0) + 1
        hostCounts[row.host || '(empty)'] = (hostCounts[row.host || '(empty)'] || 0) + 1
      }
    }

    lastId = batch.at(-1)?.id ?? null
  }

  await new Promise((resolve) => stream.end(resolve))

  const summary = {
    scannedEntities,
    matchedEntities,
    totalRefs,
    refTypeCounts,
    sourceHintCounts,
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
