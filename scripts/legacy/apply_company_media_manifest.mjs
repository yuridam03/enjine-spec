import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

import { createClient } from '@supabase/supabase-js'

const FETCH_CHUNK_SIZE = 200

function parseArgs(argv) {
  const args = {
    input: null,
    apply: false,
    summaryOut: null,
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    switch (arg) {
      case '--input':
        args.input = argv[++i]
        break
      case '--apply':
        args.apply = true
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

  if (!args.input) {
    throw new Error('--input is required')
  }

  return args
}

function printHelp() {
  console.log(`Usage: node scripts/legacy/apply_company_media_manifest.mjs --input <decisions.ndjson> [--apply] [--summary-out <file>]`)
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

function readNdjson(filePath) {
  return fs
    .readFileSync(filePath, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line))
}

function normalizePhotoUrls(urls) {
  return [...new Set(urls.filter(Boolean))]
}

function isMissingRow(row) {
  return row.action === 'missing' || row.copyStatus === 'missing'
}

function resolveDesiredUrl(row) {
  if (isMissingRow(row)) return null

  if (row.copyStatus === 'copied') {
    return row.replacementUrl ?? row.url ?? row.sourceUrl ?? null
  }

  if (row.copyStatus) {
    return row.sourceUrl ?? row.url ?? null
  }

  return row.replacementUrl ?? row.url ?? row.sourceUrl ?? null
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.summaryOut) ensureDir(args.summaryOut)

  const rows = readNdjson(args.input).filter(
    (row) => row.currentEntityType === 'company' && row.currentEntityId,
  )

  const byCompany = new Map()
  for (const row of rows) {
    const current = byCompany.get(row.currentEntityId) || {
      logoUrl: null,
      photoUrls: [],
    }

    if (row.sourceHint === 'company_logo') {
      current.logoUrl = resolveDesiredUrl(row)
    } else if (row.sourceHint === 'company_photo') {
      const desiredUrl = resolveDesiredUrl(row)
      if (desiredUrl) {
        current.photoUrls.push(desiredUrl)
      }
    }

    byCompany.set(row.currentEntityId, current)
  }

  const companyIds = [...byCompany.keys()]
  const supabase = getSupabase()

  const companies = []
  for (let index = 0; index < companyIds.length; index += FETCH_CHUNK_SIZE) {
    const chunk = companyIds.slice(index, index + FETCH_CHUNK_SIZE)
    const { data, error } = await supabase
      .from('companies')
      .select('id,logo_url,photo_urls')
      .in('id', chunk)

    if (error) {
      throw new Error(error.message)
    }

    companies.push(...(data ?? []))
  }

  const updates = []
  for (const company of companies ?? []) {
    const desired = byCompany.get(company.id)
    const nextLogoUrl = desired?.logoUrl ?? null
    const nextPhotoUrls = normalizePhotoUrls(desired?.photoUrls ?? [])
    const currentPhotoUrls = normalizePhotoUrls(company.photo_urls ?? [])

    const changed =
      company.logo_url !== nextLogoUrl ||
      JSON.stringify(currentPhotoUrls) !== JSON.stringify(nextPhotoUrls)

    if (!changed) continue

    updates.push({
      id: company.id,
      logo_url: nextLogoUrl,
      photo_urls: nextPhotoUrls,
    })
  }

  if (args.apply) {
    for (const update of updates) {
      const { error: updateError } = await supabase
        .from('companies')
        .update({
          logo_url: update.logo_url,
          photo_urls: update.photo_urls,
        })
        .eq('id', update.id)

      if (updateError) {
        throw new Error(updateError.message)
      }
    }
  }

  const summary = {
    companyIds: companyIds.length,
    rowsConsidered: rows.length,
    updates: updates.length,
    apply: args.apply,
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
