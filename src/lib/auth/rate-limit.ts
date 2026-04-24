const ipTimestamps = new Map<string, number[]>()
const CLEANUP_PROBABILITY = 0.01
const MAX_RATE_LIMIT_ENTRIES = 10000
const STALE_ENTRY_WINDOW_MS = 3600000
const PREFIXED_ID_SEGMENT_REGEX = /^[a-z]{3,6}_[A-Za-z0-9]{22}$/
const UUID_SEGMENT_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const NUMERIC_SEGMENT_REGEX = /^\d+$/
const SAFE_IP_CANDIDATE_REGEX = /^[A-Fa-f0-9:.%]+$/

export type ApiRateLimitConfig = {
  keyPrefix: string
  maxRequests: number
  windowMs: number
  bucket?: string
}

type RateLimitRequestLike = {
  method: string
  headers: Headers
  nextUrl: {
    pathname: string
  }
}

export const RATE_LIMIT_PRESETS = {
  admin: { keyPrefix: 'admin', maxRequests: 30, windowMs: 60000 },
  search: { keyPrefix: 'search', maxRequests: 30, windowMs: 60000 },
  generalPost: { keyPrefix: 'api-post', maxRequests: 30, windowMs: 60000 },
  generalWrite: { keyPrefix: 'api-write', maxRequests: 60, windowMs: 60000 },
} as const

function sanitizeIpCandidate(candidate: string | null | undefined): string | null {
  if (!candidate) {
    return null
  }

  const trimmed = candidate.trim()
  if (!trimmed) {
    return null
  }

  const bracketedIpv6Match = trimmed.match(/^\[([^[\]]+)\](?::\d+)?$/)
  const normalizedCandidate =
    bracketedIpv6Match?.[1] ?? trimmed.replace(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/, '$1')

  if (normalizedCandidate.length > 64 || !SAFE_IP_CANDIDATE_REGEX.test(normalizedCandidate)) {
    return null
  }

  return normalizedCandidate
}

function getForwardedClientIp(forwardedHeader: string | null): string | null {
  if (!forwardedHeader) {
    return null
  }

  const candidates = forwardedHeader
    .split(',')
    .map((value) => sanitizeIpCandidate(value))
    .filter((value): value is string => Boolean(value))

  return candidates.at(-1) ?? null
}

function trimExpiredTimestamps(timestamps: number[], now: number, windowMs: number): number[] {
  return timestamps.filter((timestamp) => now - timestamp < windowMs)
}

function storeTimestamps(key: string, timestamps: number[]) {
  if (ipTimestamps.has(key)) {
    ipTimestamps.delete(key)
  }
  ipTimestamps.set(key, timestamps)
}

function maybeCleanupExpiredEntries(now: number) {
  if (Math.random() >= CLEANUP_PROBABILITY) {
    return
  }

  for (const [key, timestamps] of ipTimestamps.entries()) {
    const valid = trimExpiredTimestamps(timestamps, now, STALE_ENTRY_WINDOW_MS)
    if (valid.length === 0) {
      ipTimestamps.delete(key)
      continue
    }
    storeTimestamps(key, valid)
  }
}

function enforceMaxEntries() {
  while (ipTimestamps.size > MAX_RATE_LIMIT_ENTRIES) {
    const oldestKey = ipTimestamps.keys().next().value
    if (!oldestKey) {
      return
    }
    ipTimestamps.delete(oldestKey)
  }
}

export function getClientIp(request: RateLimitRequestLike): string {
  // Prefer proxy-populated X-Real-IP. X-Forwarded-For can include attacker-supplied hops.
  return (
    sanitizeIpCandidate(request.headers.get('x-real-ip')) ||
    getForwardedClientIp(request.headers.get('x-forwarded-for')) ||
    'unknown'
  )
}

function shouldSkipApiRateLimit(pathname: string): boolean {
  return (
    pathname.startsWith('/api/auth/') ||
    pathname.startsWith('/api/admin/auth/') ||
    pathname.startsWith('/api/webhooks/') ||
    pathname.startsWith('/api/cron/')
  )
}

function normalizeRateLimitPath(pathname: string): string {
  return pathname
    .split('/')
    .map((segment) => {
      if (
        PREFIXED_ID_SEGMENT_REGEX.test(segment) ||
        UUID_SEGMENT_REGEX.test(segment) ||
        NUMERIC_SEGMENT_REGEX.test(segment)
      ) {
        return ':id'
      }

      return segment
    })
    .join('/')
}

function inferApiRateLimitConfig(request: RateLimitRequestLike): ApiRateLimitConfig | null {
  const { pathname } = request.nextUrl
  const method = request.method.toUpperCase()

  if (shouldSkipApiRateLimit(pathname)) {
    return null
  }

  if (
    method === 'GET' &&
    (pathname === '/api/projects/search' || pathname.startsWith('/api/search/'))
  ) {
    return RATE_LIMIT_PRESETS.search
  }

  if (pathname.startsWith('/api/admin/') && ['POST', 'PATCH', 'PUT'].includes(method)) {
    return RATE_LIMIT_PRESETS.admin
  }

  if (method === 'POST') {
    return RATE_LIMIT_PRESETS.generalPost
  }

  if (method === 'PATCH' || method === 'PUT') {
    return RATE_LIMIT_PRESETS.generalWrite
  }

  return null
}

function buildRateLimitResponse(windowMs: number) {
  const retryAfterSeconds = Math.max(1, Math.ceil(windowMs / 1000))

  return new Response(JSON.stringify({ error: 'Too many requests' }), {
    status: 429,
    headers: {
      'Content-Type': 'application/json',
      'Retry-After': String(retryAfterSeconds),
    },
  })
}

export function checkRateLimit(
  ip: string,
  maxRequests: number = 10,
  windowMs: number = 60000,
): boolean {
  const now = Date.now()
  maybeCleanupExpiredEntries(now)
  const timestamps = ipTimestamps.get(ip) ?? []

  const valid = trimExpiredTimestamps(timestamps, now, windowMs)

  if (valid.length >= maxRequests) {
    storeTimestamps(ip, valid)
    return false
  }

  valid.push(now)
  storeTimestamps(ip, valid)
  enforceMaxEntries()
  return true
}

export function apiRateLimit(
  request: RateLimitRequestLike,
  config: ApiRateLimitConfig | null = inferApiRateLimitConfig(request),
) {
  if (!config) {
    return null
  }

  const bucket = config.bucket ?? normalizeRateLimitPath(request.nextUrl.pathname)
  const key = `${config.keyPrefix}:${bucket}:${getClientIp(request)}`
  if (checkRateLimit(key, config.maxRequests, config.windowMs)) {
    return null
  }

  return buildRateLimitResponse(config.windowMs)
}

export function __resetRateLimitStore() {
  ipTimestamps.clear()
}

export function __getRateLimitStoreSize() {
  return ipTimestamps.size
}
