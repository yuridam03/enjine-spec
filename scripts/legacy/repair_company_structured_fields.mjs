#!/usr/bin/env node

import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { chunk, mapCompanyRows } from './core_migration_mapping.mjs'
import {
  normalizeBuilding,
  normalizeCity,
  normalizeContactEmail,
  normalizeContactPerson,
  normalizeContactPhone,
  normalizeContactNotes,
  normalizePostalCode,
  normalizePrefecture,
  normalizeStreetAddress,
  parseLegacyAddressParts,
} from './company_structured_audit_helpers.mjs'

function parseArgs(argv) {
  const args = {
    sourceDir: 'tmp/legacy-export-full',
    outDir: 'tmp/task8-4-company-structured-remediation',
    chunkSize: 200,
    apply: false,
    envFile: null,
  }

  for (let i = 0; i < argv.length; i += 1) {
    const current = argv[i]
    if (current === '--source-dir' && argv[i + 1]) {
      args.sourceDir = argv[++i]
    } else if (current === '--out-dir' && argv[i + 1]) {
      args.outDir = argv[++i]
    } else if (current === '--chunk-size' && argv[i + 1]) {
      args.chunkSize = Number(argv[++i]) || 200
    } else if (current === '--env-file' && argv[i + 1]) {
      args.envFile = argv[++i]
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
  node scripts/legacy/repair_company_structured_fields.mjs [--source-dir <dir>] [--out-dir <dir>] [--chunk-size <n>] [--env-file <file>] [--apply]

Behavior:
  - Reads legacy companies from <source-dir>/companies.json
  - Maps current structured source values using core_migration_mapping.mjs
  - Produces a remediation summary and pending update sample under --out-dir
  - Applies conservative updates to companies when --apply is set

Environment (when --apply):
  NEXT_PUBLIC_SUPABASE_URL
  SUPABASE_SERVICE_ROLE_KEY`)
}

function scriptDirname() {
  return path.dirname(fileURLToPath(import.meta.url))
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, 'utf8'))
}

async function writeJson(filePath, payload) {
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  await fs.writeFile(filePath, JSON.stringify(payload, null, 2) + '\n')
}

async function readEnvFile(filePath) {
  let content
  try {
    content = await fs.readFile(filePath, 'utf8')
  } catch (error) {
    if (error && typeof error === 'object' && error.code === 'ENOENT') {
      return
    }
    throw error
  }

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const index = line.indexOf('=')
    if (index <= 0) continue
    const key = line.slice(0, index).trim()
    let value = line.slice(index + 1).trim()
    if (!/^[A-Z0-9_]+$/.test(key)) continue
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1)
    }
    if (!process.env[key]) {
      process.env[key] = value
    }
  }
}

async function ensureRepoEnv(explicitEnvFile) {
  const repoRoot = path.resolve(scriptDirname(), '../..')
  if (explicitEnvFile) {
    await readEnvFile(path.resolve(repoRoot, explicitEnvFile))
    return
  }

  await readEnvFile(path.join(repoRoot, '.env.local'))
  await readEnvFile(path.join(repoRoot, '.env.production'))
}

function normalizeCurrentRow(row) {
  return {
    postal_code: normalizePostalCode(row.postal_code),
    prefecture: normalizePrefecture(row.prefecture),
    city: normalizeCity(row.city),
    street_address: normalizeStreetAddress(row.street_address),
    building: normalizeBuilding(row.building),
    contact_phone: normalizeContactPhone(row.contact_phone),
    contact_email: normalizeContactEmail(row.contact_email),
    contact_person: normalizeContactPerson(row.contact_person),
    contact_notes: normalizeContactNotes(row.contact_notes),
  }
}

function formatAddress(fields, legacyAddress) {
  const parts = [
    normalizePrefecture(fields.prefecture),
    normalizeCity(fields.city),
    normalizeStreetAddress(fields.street_address),
    normalizeBuilding(fields.building),
  ].filter(Boolean)

  if (parts.length > 0) return parts.join('')
  return typeof legacyAddress === 'string' && legacyAddress.trim().length > 0
    ? legacyAddress.trim()
    : '住所未設定'
}

function formatContactInfo(fields, legacyContactInfo) {
  const parts = [
    normalizeContactPhone(fields.contact_phone)
      ? `電話: ${normalizeContactPhone(fields.contact_phone)}`
      : null,
    normalizeContactEmail(fields.contact_email)
      ? `メール: ${normalizeContactEmail(fields.contact_email)}`
      : null,
    normalizeContactPerson(fields.contact_person)
      ? `担当: ${normalizeContactPerson(fields.contact_person)}`
      : null,
    normalizeContactNotes(fields.contact_notes)
      ? `備考: ${normalizeContactNotes(fields.contact_notes)}`
      : null,
  ].filter(Boolean)

  if (parts.length > 0) return parts.join(' / ')
  return typeof legacyContactInfo === 'string' && legacyContactInfo.trim().length > 0
    ? legacyContactInfo.trim()
    : '連絡先未設定'
}

function deriveSourceStructuredRow(companyRow) {
  const parsedAddress = parseLegacyAddressParts(
    companyRow.street_address ?? companyRow.address,
    companyRow.prefecture ?? null
  )

  return {
    postal_code: companyRow.postal_code ?? parsedAddress.postal_code,
    prefecture: companyRow.prefecture ?? parsedAddress.prefecture,
    city: parsedAddress.city,
    street_address: parsedAddress.street_address ?? companyRow.street_address,
    building: parsedAddress.building,
    contact_phone: companyRow.contact_phone,
    contact_email: companyRow.contact_email,
    contact_person: companyRow.contact_person,
    contact_notes: null,
  }
}

function maybeAssign(payload, field, nextValue, updateCounter) {
  if (nextValue === undefined) return
  payload[field] = nextValue
  updateCounter[field] = (updateCounter[field] || 0) + 1
}

function maybeClearMalformedCurrent(payload, field, sourceValue, currentRaw, currentNormalized, updateCounter) {
  if (sourceValue !== null) return
  if (!currentRaw || currentNormalized) return
  maybeAssign(payload, field, null, updateCounter)
}

export function buildRemediationPayload(sourceRow, currentRow, updateCounter) {
  const current = normalizeCurrentRow(currentRow)
  const payload = {}

  for (const field of ['postal_code', 'prefecture', 'contact_phone', 'contact_email']) {
    maybeClearMalformedCurrent(
      payload,
      field,
      sourceRow[field] ?? null,
      currentRow[field] ?? null,
      current[field] ?? null,
      updateCounter
    )
  }

  if (sourceRow.postal_code && current.postal_code !== sourceRow.postal_code) {
    maybeAssign(payload, 'postal_code', sourceRow.postal_code, updateCounter)
  }

  if (sourceRow.prefecture && current.prefecture !== sourceRow.prefecture) {
    maybeAssign(payload, 'prefecture', sourceRow.prefecture, updateCounter)
  }

  if (sourceRow.city && current.city !== sourceRow.city) {
    maybeAssign(payload, 'city', sourceRow.city, updateCounter)
  }

  if (
    sourceRow.street_address &&
    current.street_address !== sourceRow.street_address &&
    (!current.street_address ||
      !current.city ||
      current.street_address.startsWith(sourceRow.prefecture ?? '') ||
      current.street_address.startsWith(sourceRow.city ?? ''))
  ) {
    maybeAssign(payload, 'street_address', sourceRow.street_address, updateCounter)
  }

  if (
    sourceRow.building &&
    current.building !== sourceRow.building &&
    (!current.building || current.street_address === sourceRow.street_address)
  ) {
    maybeAssign(payload, 'building', sourceRow.building, updateCounter)
  }

  if (sourceRow.contact_phone && current.contact_phone !== sourceRow.contact_phone) {
    maybeAssign(payload, 'contact_phone', sourceRow.contact_phone, updateCounter)
  }

  if (sourceRow.contact_email && current.contact_email !== sourceRow.contact_email) {
    maybeAssign(payload, 'contact_email', sourceRow.contact_email, updateCounter)
  }

  if (sourceRow.contact_person && !current.contact_person) {
    maybeAssign(payload, 'contact_person', sourceRow.contact_person, updateCounter)
  }

  if (Object.keys(payload).length === 0) {
    return null
  }

  const nextStructured = {
    postal_code: Object.hasOwn(payload, 'postal_code') ? payload.postal_code : current.postal_code,
    prefecture: Object.hasOwn(payload, 'prefecture') ? payload.prefecture : current.prefecture,
    city: Object.hasOwn(payload, 'city') ? payload.city : current.city,
    street_address: Object.hasOwn(payload, 'street_address')
      ? payload.street_address
      : current.street_address,
    building: Object.hasOwn(payload, 'building') ? payload.building : current.building,
    contact_phone: Object.hasOwn(payload, 'contact_phone')
      ? payload.contact_phone
      : current.contact_phone,
    contact_email: Object.hasOwn(payload, 'contact_email')
      ? payload.contact_email
      : current.contact_email,
    contact_person: Object.hasOwn(payload, 'contact_person')
      ? payload.contact_person
      : current.contact_person,
    contact_notes: Object.hasOwn(payload, 'contact_notes')
      ? payload.contact_notes
      : current.contact_notes,
  }

  payload.address = formatAddress(nextStructured, currentRow.address)
  payload.contact_info = formatContactInfo(nextStructured, currentRow.contact_info)
  payload.updated_at = new Date().toISOString()

  return payload
}

async function fetchCurrentCompanies(envFile) {
  await ensureRepoEnv(envFile)

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set')
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const rows = []
  const pageSize = 1000
  for (let from = 0; ; from += pageSize) {
    const to = from + pageSize - 1
    const { data, error } = await supabase
      .from('companies')
      .select(
        'id, name, address, contact_info, postal_code, prefecture, city, street_address, building, contact_phone, contact_email, contact_person, contact_notes',
      )
      .order('id', { ascending: true })
      .range(from, to)

    if (error) {
      throw new Error(`companies select failed: ${error.message}`)
    }

    const batch = data ?? []
    rows.push(...batch)
    if (batch.length < pageSize) break
  }

  return { supabase, rows }
}

async function applyUpdates(supabase, rows, chunkSize) {
  for (const part of chunk(rows, chunkSize)) {
    await Promise.all(
      part.map(async ({ id, payload }) => {
        const { error } = await supabase.from('companies').update(payload).eq('id', id)
        if (error) {
          throw new Error(`companies update failed for ${id}: ${error.message}`)
        }
      })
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
  const outDir = path.resolve(args.outDir)
  const legacyCompanies = await readJson(path.join(sourceDir, 'companies.json'))
  const { companyRows } = mapCompanyRows(legacyCompanies)
  const sourceById = new Map(
    companyRows.map((row) => [row.id, deriveSourceStructuredRow(row)])
  )
  const { supabase, rows: currentCompanies } = await fetchCurrentCompanies(args.envFile)

  const updateCounter = {}
  const pendingUpdates = []
  let matchedRows = 0

  for (const currentRow of currentCompanies) {
    const sourceRow = sourceById.get(currentRow.id)
    if (!sourceRow) continue
    matchedRows += 1

    const payload = buildRemediationPayload(sourceRow, currentRow, updateCounter)
    if (!payload) continue

    pendingUpdates.push({
      id: currentRow.id,
      companyName: currentRow.name,
      payload,
    })
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    sourceCompanies: legacyCompanies.length,
    mappedCompanies: companyRows.length,
    matchedCurrentRows: matchedRows,
    pendingUpdates: pendingUpdates.length,
    updatesByField: updateCounter,
    apply: args.apply,
  }

  await writeJson(path.join(outDir, 'summary.json'), summary)
  await writeJson(path.join(outDir, 'pending-updates.sample.json'), pendingUpdates.slice(0, 50))
  console.log(JSON.stringify(summary, null, 2))

  if (!args.apply || pendingUpdates.length === 0) {
    return
  }

  await applyUpdates(supabase, pendingUpdates, args.chunkSize)
  console.log(
    JSON.stringify(
      {
        applied: true,
        companies: pendingUpdates.length,
      },
      null,
      2
    )
  )
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isDirectRun) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  })
}
