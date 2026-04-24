#!/usr/bin/env node

import fs from 'node:fs/promises'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { buildLegacyUserRootSummary } from './user_auth_mapping.mjs'

function parseArgs(argv) {
  const args = {
    input: 'tmp/task59-source/users.json',
    apply: false,
    summaryOut: null,
  }

  for (let i = 0; i < argv.length; i += 1) {
    const current = argv[i]
    if ((current === '--input' || current === '-i') && argv[i + 1]) {
      args.input = argv[i + 1]
      i += 1
    } else if (current === '--summary-out' && argv[i + 1]) {
      args.summaryOut = argv[i + 1]
      i += 1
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
  node scripts/legacy/import_legacy_users.mjs [--input <file>] [--summary-out <file>] [--apply]

Environment:
  NEXT_PUBLIC_SUPABASE_URL
  SUPABASE_SERVICE_ROLE_KEY
`)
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

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    usage()
    process.exit(0)
  }

  const inputPath = path.resolve(args.input)
  const rows = JSON.parse(await fs.readFile(inputPath, 'utf8'))
  const summary = buildLegacyUserRootSummary(rows)

  const output = {
    inputPath,
    totalRows: summary.totalRows,
    classifications: summary.classifications,
    providerHints: summary.providerHints,
    profileCandidateCount: summary.profileCandidates.length,
    samples: summary.samples,
    importedUsers: 0,
    importedProviders: 0,
    skippedReason:
      summary.profileCandidates.length === 0
        ? 'No profile-capable legacy user roots were found; all sampled roots are messaging/system records.'
        : null,
  }

  if (args.apply && summary.profileCandidates.length > 0) {
    const supabase = getSupabase()
    for (const candidate of summary.profileCandidates) {
      const { data, error } = await supabase.rpc('upsert_auth_provider_user', {
        p_provider: candidate.provider,
        p_provider_user_id: candidate.providerUserId,
        p_email: candidate.email ?? null,
        p_email_verified: Boolean(candidate.email),
        p_display_name: candidate.displayName,
        p_avatar_url: candidate.avatarUrl ?? null,
        p_metadata: candidate.metadata,
      })
      if (error) {
        throw new Error(`upsert_auth_provider_user failed for ${candidate.legacyId}: ${error.message}`)
      }
      if ((data ?? []).length > 0) {
        output.importedUsers += 1
        output.importedProviders += 1
      }
    }
  }

  if (args.summaryOut) {
    const summaryOutPath = path.resolve(args.summaryOut)
    await fs.mkdir(path.dirname(summaryOutPath), { recursive: true })
    await fs.writeFile(summaryOutPath, JSON.stringify(output, null, 2) + '\n')
  }

  console.log(JSON.stringify(output, null, 2))
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})

