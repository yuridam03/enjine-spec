// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'

const ALL_ROUTES_SOURCE = '/:path*'
const PROD_HSTS = 'max-age=63072000; includeSubDomains'
function buildExpectedCsp(nodeEnv: 'development' | 'production', sentryOrigin?: string): string {
  const scriptSrc = ["'self'", "'unsafe-inline'", 'https://static.line-scdn.net', 'https://js.stripe.com']
  const connectSrc = [
    "'self'",
    'https://*.supabase.co',
    'wss://*.supabase.co',
    'https://api.line.me',
    'https://access.line.me',
    'https://api.stripe.com',
  ]

  if (sentryOrigin) {
    connectSrc.push(sentryOrigin)
  }

  if (nodeEnv !== 'production') {
    scriptSrc.push("'unsafe-eval'")
    connectSrc.push('ws://localhost:*', 'http://localhost:*')
  }

  return [
    "default-src 'self'",
    `script-src ${scriptSrc.join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://*.supabase.co https://profile.line-scdn.net https://lh3.googleusercontent.com",
    "font-src 'self'",
    `connect-src ${connectSrc.join(' ')}`,
    "frame-src 'self' https://js.stripe.com https://hooks.stripe.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
}

async function loadHeadersFor(
  nodeEnv: 'development' | 'production',
  extraEnv: Record<string, string> = {},
) {
  vi.resetModules()
  vi.stubEnv('NODE_ENV', nodeEnv)
  vi.stubEnv('SENTRY_DSN', '')
  vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', '')

  for (const [key, value] of Object.entries(extraEnv)) {
    vi.stubEnv(key, value)
  }

  const { default: nextConfig } = await import('../../../../next.config')
  if (!nextConfig.headers) {
    throw new Error('next.config.ts must export headers()')
  }

  return nextConfig.headers()
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('next.config security headers', () => {
  it('applies required security headers to all routes in production', async () => {
    const headersConfig = await loadHeadersFor('production')
    const { default: nextConfig } = await import('../../../../next.config')

    expect(headersConfig).toHaveLength(1)
    expect(headersConfig[0]?.source).toBe(ALL_ROUTES_SOURCE)

    const headers = new Map(headersConfig[0]?.headers.map((header) => [header.key, header.value]))

    expect(headers.get('Strict-Transport-Security')).toBe(PROD_HSTS)
    expect(headers.get('Content-Security-Policy')).toBe(buildExpectedCsp('production'))
    expect(headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(headers.get('X-Frame-Options')).toBe('DENY')
    expect(headers.get('X-XSS-Protection')).toBe('0')
    expect(headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin')
    expect(headers.get('Permissions-Policy')).toBe('camera=(), microphone=(), geolocation=()')
    expect(nextConfig.turbopack?.root).toBe(process.cwd())
    expect(nextConfig.images?.remotePatterns).toEqual([
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
      {
        protocol: 'http',
        hostname: '127.0.0.1',
        pathname: '/storage/v1/object/public/**',
      },
      {
        protocol: 'https',
        hostname: 'profile.line-scdn.net',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        pathname: '/**',
      },
    ])
  })

  it('omits HSTS outside production', async () => {
    const headersConfig = await loadHeadersFor('development')
    const headers = new Map(headersConfig[0]?.headers.map((header) => [header.key, header.value]))

    expect(headers.has('Strict-Transport-Security')).toBe(false)
    expect(headers.get('Content-Security-Policy')).toBe(buildExpectedCsp('development'))
  })

  it('allows the configured Sentry ingest origin in CSP', async () => {
    const sentryOrigin = 'https://o123.ingest.sentry.io'
    const headersConfig = await loadHeadersFor('production', {
      NEXT_PUBLIC_SENTRY_DSN: `${sentryOrigin}/987654`,
    })
    const headers = new Map(headersConfig[0]?.headers.map((header) => [header.key, header.value]))

    expect(headers.get('Content-Security-Policy')).toBe(buildExpectedCsp('production', sentryOrigin))
  })
})
