import { withSentryConfig } from '@sentry/nextjs'
import type { NextConfig } from 'next'

function getOriginFromDsn(dsn: string | undefined): string | null {
  if (!dsn) {
    return null
  }

  try {
    return new URL(dsn).origin
  } catch {
    return null
  }
}

function getSentryConnectSources(): string[] {
  const origins = new Set<string>()

  for (const dsn of [process.env.NEXT_PUBLIC_SENTRY_DSN, process.env.SENTRY_DSN]) {
    const origin = getOriginFromDsn(dsn)

    if (origin) {
      origins.add(origin)
    }
  }

  return [...origins]
}

function buildContentSecurityPolicy(nodeEnv: string | undefined): string {
  const isProduction = nodeEnv === 'production'
  const scriptSrc = ["'self'", "'unsafe-inline'", 'https://static.line-scdn.net', 'https://js.stripe.com']
  const connectSrc = [
    "'self'",
    'https://*.supabase.co',
    'wss://*.supabase.co',
    'https://api.line.me',
    'https://access.line.me',
    'https://api.stripe.com',
    ...getSentryConnectSources(),
  ]

  if (!isProduction) {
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

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',
  turbopack: {
    root: process.cwd(),
  },
  images: {
    remotePatterns: [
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
    ],
  },
  async headers() {
    const contentSecurityPolicy = buildContentSecurityPolicy(process.env.NODE_ENV)
    const headers = [
      {
        key: 'Content-Security-Policy',
        value: contentSecurityPolicy,
      },
      {
        key: 'X-Content-Type-Options',
        value: 'nosniff',
      },
      {
        key: 'X-Frame-Options',
        value: 'DENY',
      },
      {
        key: 'X-XSS-Protection',
        value: '0',
      },
      {
        key: 'Referrer-Policy',
        value: 'strict-origin-when-cross-origin',
      },
      {
        key: 'Permissions-Policy',
        value: 'camera=(), microphone=(), geolocation=()',
      },
    ]

    if (process.env.NODE_ENV === 'production') {
      headers.unshift({
        key: 'Strict-Transport-Security',
        value: 'max-age=63072000; includeSubDomains',
      })
    }

    return [
      {
        source: '/:path*',
        headers,
      },
    ]
  },
}

export default withSentryConfig(nextConfig, {
  silent: true,
  webpack: {
    treeshake: {
      removeDebugLogging: true,
    },
  },
})
