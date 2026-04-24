// @vitest-environment node
import { createRequire } from 'node:module'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const currentDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(currentDir, '../../../../')
const runtimeEnvAllowlist = new Set([
  'E2E_TEST',
  'NEXT_PUBLIC_VERCEL_ENV',
  'NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA',
  'NEXT_RUNTIME',
  'VERCEL_ENV',
  'VERCEL_GIT_COMMIT_SHA',
])

function collectFiles(dirPath: string): string[] {
  return readdirSync(dirPath, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dirPath, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === '__tests__') {
        return []
      }
      return collectFiles(fullPath)
    }
    return fullPath
  })
}

function extractRuntimeEnvKeys(filePaths: string[]): string[] {
  const envPattern = /process\.env\.([A-Z0-9_]+)/g
  const keys = new Set<string>()

  for (const filePath of filePaths) {
    if (!statSync(filePath).isFile()) {
      continue
    }
    if (!/\.(ts|tsx|js|jsx)$/.test(filePath)) {
      continue
    }
    if (filePath.includes('.test.') || filePath.includes('.spec.')) {
      continue
    }

    const fileContent = readFileSync(filePath, 'utf8')
    for (const match of fileContent.matchAll(envPattern)) {
      const key = match[1]
      if (!runtimeEnvAllowlist.has(key)) {
        keys.add(key)
      }
    }
  }

  return [...keys].sort()
}

function extractDefinedEnvKeys(envFile: string): string[] {
  return [...envFile.matchAll(/^([A-Z0-9_]+)=/gm)].map((match) => match[1]).sort()
}

describe('deployment config files', () => {
  it('exports the PM2 config for the test environment', () => {
    const configPath = path.join(repoRoot, 'ecosystem.config.js')

    expect(existsSync(configPath)).toBe(true)

    const config = require(configPath)

    expect(config).toEqual({
      apps: [
        {
          name: 'enjine-test',
          script: 'node_modules/.bin/next',
          args: 'start -p 3037',
          cwd: '/var/www/enjine-test',
          env_file: '.env.production',
          instances: 1,
          autorestart: true,
          max_memory_restart: '1G',
          env: {
            NODE_ENV: 'production',
            PORT: 3037,
          },
        },
      ],
    })
  })

  it('provides a systemd runtime template and launcher for the test environment', () => {
    const launcherPath = path.join(repoRoot, 'scripts/deploy/start-test-env.sh')
    const unitPath = path.join(repoRoot, 'ops/systemd/enjine-test.service')

    expect(existsSync(launcherPath)).toBe(true)
    expect(existsSync(unitPath)).toBe(true)

    const launcher = readFileSync(launcherPath, 'utf8')
    const unit = readFileSync(unitPath, 'utf8')

    expect(launcher).toContain('load_env_file()')
    expect(launcher).toContain('export "$key=$value"')
    expect(launcher).toContain('exec "$NPM_BIN" exec -- next start -p "$PORT"')
    expect(unit).toContain('User=enjine_deployer')
    expect(unit).toContain('WorkingDirectory=/var/www/enjine-test')
    expect(unit).toContain('ExecStart=/var/www/enjine-test/scripts/deploy/start-test-env.sh')
    expect(unit).toContain('Environment=PATH=/usr/local/bin:/usr/bin:/bin')
    expect(unit).toContain('Environment=NPM_BIN=/usr/bin/npm')
    expect(unit).toContain('Environment=PORT=3037')
  })

  it('provides the production environment template placeholders', () => {
    const envPath = path.join(repoRoot, '.env.production.example')

    expect(existsSync(envPath)).toBe(true)

    const envExample = readFileSync(envPath, 'utf8')

    expect(envExample).toContain('NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co')
    expect(envExample).toContain('NEXT_PUBLIC_APP_URL=https://enjine-test.yumeno-marketing.jp')
    expect(envExample).toContain('NEXT_PUBLIC_BASE_URL=https://enjine-test.yumeno-marketing.jp')
    expect(envExample).toContain('LINE_CALLBACK_URL=https://enjine-test.yumeno-marketing.jp/api/auth/line/callback')
    expect(envExample).toContain('GOOGLE_CALLBACK_URL=https://enjine-test.yumeno-marketing.jp/api/auth/google/callback')
    expect(envExample).toContain('APPLE_CALLBACK_URL=https://enjine-test.yumeno-marketing.jp/api/auth/apple/callback')
    expect(envExample).toContain('CRON_SECRET=<generate-with: openssl rand -base64 32>')
    expect(envExample).toContain('APPLE_PRIVATE_KEY=<apple-private-key-single-line>')
  })

  it('covers the runtime environment keys used by the app and deploy scripts', () => {
    const envPath = path.join(repoRoot, '.env.production.example')
    const envExample = readFileSync(envPath, 'utf8')
    const definedKeys = new Set(extractDefinedEnvKeys(envExample))
    const runtimeFiles = [
      ...collectFiles(path.join(repoRoot, 'src')),
      path.join(repoRoot, 'scripts/create-admin.ts'),
    ]
    const runtimeEnvKeys = extractRuntimeEnvKeys(runtimeFiles)
    const missingKeys = runtimeEnvKeys.filter((key) => !definedKeys.has(key))

    expect(missingKeys).toEqual([])
  })
})
