import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

import { createClient } from '@supabase/supabase-js'

import {
  buildCompanyMediaTarget,
  createMediaManifestId,
  isLegacyMediaUrl,
} from './media_copy_helpers.mjs'

const FETCH_CHUNK_SIZE = 500

function parseArgs(argv) {
  const args = {
    output: null,
    summaryOut: null,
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

  return args
}

function printHelp() {
  console.log(`Usage: node scripts/legacy/build_company_media_copy_manifest.mjs --output <manifest.ndjson> [--summary-out <file>]`)
}

function ensureDir(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
}

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required')
  }
  return createClient(url, key, { auth: { persistSession: false } })
}

async function fetchCompanies(supabase, lastId) {
  let query = supabase
    .from('companies')
    .select('id,logo_url,photo_urls')
    .order('id', { ascending: true })
    .limit(FETCH_CHUNK_SIZE)

  if (lastId) {
    query = query.gt('id', lastId)
  }

  const { data, error } = await query
  if (error) {
    throw new Error(error.message)
  }

  return data ?? []
}

function makeRow(supabase, { companyId, sourceHint, sourceField, sourceIndex = null, sourceUrl }) {
  const target = buildCompanyMediaTarget({
    companyId,
    sourceHint,
    sourceUrl,
  })
  const replacementUrl = supabase.storage.from(target.bucket).getPublicUrl(target.path).data.publicUrl

  return {
    id: createMediaManifestId({ companyId, sourceHint, sourceUrl }),
    currentEntityType: 'company',
    currentEntityId: companyId,
    companyId,
    sourceHint,
    sourceField,
    sourceIndex,
    sourceUrl,
    destinationBucket: target.bucket,
    destinationPath: target.path,
    replacementUrl,
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  ensureDir(args.output)
  if (args.summaryOut) ensureDir(args.summaryOut)

  const supabase = getSupabase()
  const stream = fs.createWriteStream(args.output, { encoding: 'utf8' })
  const seenIds = new Set()

  let lastId = null
  let scannedCompanies = 0
  let copiedLogoRefs = 0
  let copiedPhotoRefs = 0

  while (true) {
    const companies = await fetchCompanies(supabase, lastId)
    if (companies.length === 0) break

    for (const company of companies) {
      scannedCompanies += 1

      if (isLegacyMediaUrl(company.logo_url)) {
        const row = makeRow(supabase, {
          companyId: company.id,
          sourceHint: 'company_logo',
          sourceField: 'logo_url',
          sourceUrl: company.logo_url,
        })
        if (!seenIds.has(row.id)) {
          stream.write(`${JSON.stringify(row)}\n`)
          seenIds.add(row.id)
          copiedLogoRefs += 1
        }
      }

      const photoUrls = Array.isArray(company.photo_urls) ? company.photo_urls : []
      photoUrls.forEach((photoUrl, index) => {
        if (!isLegacyMediaUrl(photoUrl)) return

        const row = makeRow(supabase, {
          companyId: company.id,
          sourceHint: 'company_photo',
          sourceField: 'photo_urls',
          sourceIndex: index,
          sourceUrl: photoUrl,
        })
        if (!seenIds.has(row.id)) {
          stream.write(`${JSON.stringify(row)}\n`)
          seenIds.add(row.id)
          copiedPhotoRefs += 1
        }
      })
    }

    lastId = companies.at(-1)?.id ?? null
  }

  await new Promise((resolve) => stream.end(resolve))

  const summary = {
    scannedCompanies,
    manifestRows: seenIds.size,
    sourceHintCounts: {
      company_logo: copiedLogoRefs,
      company_photo: copiedPhotoRefs,
    },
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
