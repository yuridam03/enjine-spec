import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { parseEnv } from 'node:util'

export interface E2EEnv {
  jwtSecret: string
  adminJwtSecret: string
  supabaseUrl: string
  supabaseAnonKey: string | null
  serviceRoleKey: string
}

const PROJECT_ROOT = process.cwd()
const LOCAL_ENV_PATH = path.join(PROJECT_ROOT, '.env.local')
const TEST_ENV_PATH = path.join(PROJECT_ROOT, '.env.test')

let cachedEnv: E2EEnv | null = null
let loaded = false

function applyOverrideEnvFile(filePath: string) {
  if (!existsSync(filePath)) {
    return
  }

  const parsed = parseEnv(readFileSync(filePath, 'utf8'))
  for (const [key, value] of Object.entries(parsed)) {
    process.env[key] = value
  }
}

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) {
    throw new Error(`${name} environment variable is required for E2E tests`)
  }
  return value
}

export function loadE2EEnv(): E2EEnv {
  if (!loaded) {
    if (existsSync(LOCAL_ENV_PATH)) {
      process.loadEnvFile(LOCAL_ENV_PATH)
    }
    applyOverrideEnvFile(TEST_ENV_PATH)
    process.env.E2E_TEST = 'true'
    loaded = true
  }

  if (cachedEnv) {
    return cachedEnv
  }

  cachedEnv = {
    jwtSecret: requireEnv('JWT_SECRET'),
    adminJwtSecret: requireEnv('ADMIN_JWT_SECRET'),
    supabaseUrl: requireEnv('NEXT_PUBLIC_SUPABASE_URL'),
    supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? null,
    serviceRoleKey: requireEnv('SUPABASE_SERVICE_ROLE_KEY')
  }

  return cachedEnv
}

export function getSupabaseRestUrl(): string {
  const { supabaseUrl } = loadE2EEnv()
  return `${supabaseUrl.replace(/\/$/, '')}/rest/v1/`
}
