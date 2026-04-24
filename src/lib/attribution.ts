import type { Database } from '@/types/database'
import {
  ATTRIBUTION_COOKIE_MAX_AGE_SECONDS,
  ATTRIBUTION_COOKIE_NAME,
} from '@/lib/attribution/constants'

export { ATTRIBUTION_COOKIE_NAME, ATTRIBUTION_COOKIE_MAX_AGE_SECONDS }

export type AttributionSourceType = Database['public']['Tables']['attributions']['Row']['source_type']
export type AttributionTouchpointType = Database['public']['Tables']['attributions']['Row']['touchpoint_type']
export type AttributionRow = Database['public']['Tables']['attributions']['Row']
export type AttributionUserLinkRow = Database['public']['Tables']['attribution_user_links']['Row']
export type AttributionInsert = Database['public']['Tables']['attributions']['Insert']
export type AttributionPostResponse =
  | { status: 'created'; touchpointType: AttributionTouchpointType }
  | { status: 'updated'; touchpointType: 'latest_touch' }
  | { status: 'noop' }
export type AttributionDetailResponse = {
  attribution: {
    id: string
    sessionKey: string | null
    landingPage: string
    landingPath: string | null
    sourceType: string
    touchpointType: string
    referralCode: string | null
    referrerUrl: string | null
    referrerDomain: string | null
    searchKeyword: string | null
    utmSource: string | null
    utmMedium: string | null
    utmCampaign: string | null
    utmTerm: string | null
    utmContent: string | null
    clickId: string | null
    attributedAt: string
    userAgent: string | null
    deviceType: string | null
    browserName: string | null
    osName: string | null
    createdAt: string
    updatedAt: string
  }
  userLinks: Array<{
    userId: string
    linkType: string
    linkedAt: string
  }>
}

export type AttributionRequest = {
  sessionKey: string
  landingPage: string
  landingPath: string | null
  referralCode: string | null
  referrerUrl: string | null
  referrerDomain: string | null
  searchKeyword: string | null
  utmSource: string | null
  utmMedium: string | null
  utmCampaign: string | null
  utmTerm: string | null
  utmContent: string | null
  clickId: string | null
  sourceType: AttributionSourceType
  touchpointCandidate: AttributionTouchpointType
  attributedAt: string
  userAgent: string | null
  deviceType: string | null
  browserName: string | null
  osName: string | null
}

type BuildAttributionPayloadInput = {
  sessionKey: string
  currentUrl: string
  referrer: string | null
  userAgent?: string | null
  now?: Date
}

type ParsedAttributionCookie = {
  sessionKey: string | null
  request: AttributionRequest | null
}

type AttributionCookiePayload = {
  s: string
  lp: string
  st: AttributionSourceType
  tp?: AttributionTouchpointType
  p?: string
  rc?: string
  ru?: string
  rd?: string
  sk?: string
  us?: string
  um?: string
  uc?: string
  ut?: string
  ucn?: string
  ci?: string
  at?: string
  ua?: string
}

type ResolveSourceTypeInput = {
  referralCode: string | null
  utmSource: string | null
  utmMedium: string | null
  utmCampaign: string | null
  clickId: string | null
  referrerDomain: string | null
  searchKeyword: string | null
}

const SEARCH_ENGINE_QUERY_KEYS: Record<string, string[]> = {
  'www.google.com': ['q'],
  'google.com': ['q'],
  'www.google.co.jp': ['q'],
  'google.co.jp': ['q'],
  'search.yahoo.co.jp': ['p'],
  'www.bing.com': ['q'],
  'bing.com': ['q'],
  'duckduckgo.com': ['q'],
  'www.baidu.com': ['wd'],
  'baidu.com': ['wd'],
  'yandex.com': ['text'],
  'yandex.co.jp': ['text'],
}

const CLICK_ID_KEYS = ['gclid', 'fbclid', 'ttclid', 'msclkid']

const TRACKED_ROUTE_PREFIXES = ['/auth/login', '/auth/register', '/companies']

const SNAPSHOT_COMPARISON_KEYS = [
  'session_key',
  'landing_page',
  'landing_path',
  'source_type',
  'referral_code',
  'referrer_url',
  'referrer_domain',
  'search_keyword',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'click_id',
  'user_agent',
  'device_type',
  'browser_name',
  'os_name',
] as const

const ATTRIBUTION_SOURCE_TYPES: AttributionSourceType[] = [
  'referral',
  'seo',
  'paid',
  'direct',
  'unknown',
]

const ATTRIBUTION_TOUCHPOINT_TYPES: AttributionTouchpointType[] = [
  'first_touch',
  'latest_touch',
]

const INVALID_STRING = Symbol('INVALID_STRING')
const ATTRIBUTION_COOKIE_VERSION = 'v1.'

const ATTRIBUTION_MAX_LENGTH = {
  sessionKey: 128,
  landingPage: 2048,
  landingPath: 1024,
  referralCode: 64,
  referrerUrl: 2048,
  referrerDomain: 255,
  searchKeyword: 255,
  utmSource: 255,
  utmMedium: 255,
  utmCampaign: 255,
  utmTerm: 255,
  utmContent: 255,
  clickId: 255,
  userAgent: 1024,
  deviceType: 32,
  browserName: 64,
  osName: 64,
  attributedAt: 64,
} as const

const ATTRIBUTION_COOKIE_MAX_LENGTH = {
  landingPage: 1024,
  landingPath: 256,
  referrerUrl: 768,
  referrerDomain: 128,
  searchKeyword: 128,
  utmSource: 128,
  utmMedium: 128,
  utmCampaign: 128,
  utmTerm: 128,
  utmContent: 128,
  clickId: 128,
  userAgent: 256,
} as const

function isAttributionSourceType(value: string): value is AttributionSourceType {
  return ATTRIBUTION_SOURCE_TYPES.includes(value as AttributionSourceType)
}

function isAttributionTouchpointType(value: string): value is AttributionTouchpointType {
  return ATTRIBUTION_TOUCHPOINT_TYPES.includes(value as AttributionTouchpointType)
}

function parseOptionalString(
  value: unknown,
  maxLength: number
): string | null | typeof INVALID_STRING {
  if (value === null || value === undefined) {
    return null
  }

  if (typeof value !== 'string') {
    return INVALID_STRING
  }

  const trimmed = value.trim()
  if (trimmed.length === 0) {
    return null
  }

  if (trimmed.length > maxLength) {
    return INVALID_STRING
  }

  return trimmed
}

function parseOptionalUrl(
  value: unknown,
  maxLength: number
): string | null | typeof INVALID_STRING {
  const parsed = parseOptionalString(value, maxLength)
  if (parsed === null || parsed === INVALID_STRING) {
    return parsed
  }

  try {
    return new URL(parsed).toString()
  } catch {
    return INVALID_STRING
  }
}

function normalizeOptionalString(value: string | null | undefined): string | null {
  if (typeof value !== 'string') {
    return null
  }

  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function clampOptionalString(value: string | null | undefined, maxLength: number): string | null {
  const normalized = normalizeOptionalString(value)
  if (!normalized) {
    return null
  }

  return normalized.length <= maxLength ? normalized : normalized.slice(0, maxLength)
}

function clampUrlForCookie(value: string | null | undefined, maxLength: number): string | null {
  const normalized = normalizeOptionalString(value)
  if (!normalized) {
    return null
  }

  try {
    const url = new URL(normalized)
    const fullUrl = url.toString()
    if (fullUrl.length <= maxLength) {
      return fullUrl
    }

    const originAndPath = `${url.origin}${url.pathname}`
    if (originAndPath.length <= maxLength) {
      return originAndPath
    }

    return url.origin
  } catch {
    return null
  }
}

function toBase64Url(value: string): string {
  if (typeof window === 'undefined' && typeof Buffer !== 'undefined') {
    return Buffer.from(value, 'utf8').toString('base64url')
  }

  const bytes = new TextEncoder().encode(value)
  let binary = ''
  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }

  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '')
}

function fromBase64Url(value: string): string | null {
  try {
    if (typeof window === 'undefined' && typeof Buffer !== 'undefined') {
      return Buffer.from(value, 'base64url').toString('utf8')
    }

    const padded = value.replaceAll('-', '+').replaceAll('_', '/').padEnd(Math.ceil(value.length / 4) * 4, '=')
    const binary = atob(padded)
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    return new TextDecoder().decode(bytes)
  } catch {
    return null
  }
}

function parseReferrerDomain(referrer: string | null): string | null {
  if (!referrer) {
    return null
  }

  try {
    return new URL(referrer).hostname || null
  } catch {
    return null
  }
}

function isSearchEngineDomain(domain: string | null): boolean {
  if (!domain) {
    return false
  }

  const normalized = domain.toLowerCase()
  return Object.keys(SEARCH_ENGINE_QUERY_KEYS).some(
    (knownDomain) => normalized === knownDomain || normalized.endsWith(`.${knownDomain}`)
  )
}

function getSearchQueryKeys(domain: string): string[] {
  const normalized = domain.toLowerCase()
  const directMatch = SEARCH_ENGINE_QUERY_KEYS[normalized]
  if (directMatch) {
    return directMatch
  }

  const suffixMatch = Object.entries(SEARCH_ENGINE_QUERY_KEYS).find((entry) =>
    normalized.endsWith(`.${entry[0]}`)
  )
  return suffixMatch?.[1] ?? []
}

function resolveClickId(url: URL): string | null {
  for (const key of CLICK_ID_KEYS) {
    const value = normalizeOptionalString(url.searchParams.get(key))
    if (value) {
      return value
    }
  }

  return null
}

function parseUserAgent(userAgent: string | null | undefined) {
  const normalized = (userAgent ?? '').toLowerCase()

  let browserName: string | null = null
  if (normalized.includes('edg/')) {
    browserName = 'Edge'
  } else if (normalized.includes('chrome/') && !normalized.includes('edg/')) {
    browserName = 'Chrome'
  } else if (normalized.includes('firefox/')) {
    browserName = 'Firefox'
  } else if (normalized.includes('safari/') && !normalized.includes('chrome/')) {
    browserName = 'Safari'
  }

  let osName: string | null = null
  if (normalized.includes('iphone') || normalized.includes('ipad')) {
    osName = 'iOS'
  } else if (normalized.includes('android')) {
    osName = 'Android'
  } else if (normalized.includes('mac os x') || normalized.includes('macintosh')) {
    osName = 'macOS'
  } else if (normalized.includes('windows')) {
    osName = 'Windows'
  } else if (normalized.includes('linux')) {
    osName = 'Linux'
  }

  let deviceType: string | null = null
  if (normalized.includes('ipad') || normalized.includes('tablet')) {
    deviceType = 'tablet'
  } else if (normalized.includes('mobi') || normalized.includes('iphone') || normalized.includes('android')) {
    deviceType = 'mobile'
  } else if (normalized) {
    deviceType = 'desktop'
  }

  return { browserName, osName, deviceType }
}

export function shouldTrackPath(pathname: string): boolean {
  if (!pathname || !pathname.startsWith('/')) {
    return false
  }

  if (pathname === '/') {
    return true
  }

  if (/\.[A-Za-z0-9]+$/.test(pathname)) {
    return false
  }

  return TRACKED_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )
}

export function extractSearchKeyword(referrerUrl: string | null): string | null {
  if (!referrerUrl) {
    return null
  }

  try {
    const url = new URL(referrerUrl)
    const keys = getSearchQueryKeys(url.hostname)
    for (const key of keys) {
      const value = normalizeOptionalString(url.searchParams.get(key))
      if (value) {
        return value
      }
    }
  } catch {
    return null
  }

  return null
}

export function resolveSourceType(input: ResolveSourceTypeInput): AttributionSourceType {
  if (input.referralCode) {
    return 'referral'
  }

  if (input.utmSource || input.utmMedium || input.utmCampaign || input.clickId) {
    return 'paid'
  }

  if (input.searchKeyword || isSearchEngineDomain(input.referrerDomain)) {
    return 'seo'
  }

  if (!input.referrerDomain) {
    return 'direct'
  }

  return 'unknown'
}

export function buildAttributionPayload(
  input: BuildAttributionPayloadInput
): AttributionRequest {
  const currentUrl = new URL(input.currentUrl)
  const referrerUrl = normalizeOptionalString(input.referrer)
  const referrerDomain = parseReferrerDomain(referrerUrl)
  const referralCode = normalizeOptionalString(currentUrl.searchParams.get('ref'))
  const utmSource = normalizeOptionalString(currentUrl.searchParams.get('utm_source'))
  const utmMedium = normalizeOptionalString(currentUrl.searchParams.get('utm_medium'))
  const utmCampaign = normalizeOptionalString(currentUrl.searchParams.get('utm_campaign'))
  const utmTerm = normalizeOptionalString(currentUrl.searchParams.get('utm_term'))
  const utmContent = normalizeOptionalString(currentUrl.searchParams.get('utm_content'))
  const clickId = resolveClickId(currentUrl)
  const searchKeyword = extractSearchKeyword(referrerUrl)
  const sourceType = resolveSourceType({
    referralCode,
    utmSource,
    utmMedium,
    utmCampaign,
    clickId,
    referrerDomain,
    searchKeyword,
  })
  const { browserName, osName, deviceType } = parseUserAgent(input.userAgent)

  return {
    sessionKey: input.sessionKey,
    landingPage: currentUrl.toString(),
    landingPath: normalizeOptionalString(currentUrl.pathname),
    referralCode,
    referrerUrl,
    referrerDomain,
    searchKeyword,
    utmSource,
    utmMedium,
    utmCampaign,
    utmTerm,
    utmContent,
    clickId,
    sourceType,
    touchpointCandidate: 'first_touch',
    attributedAt: (input.now ?? new Date()).toISOString(),
    userAgent: normalizeOptionalString(input.userAgent),
    deviceType,
    browserName,
    osName,
  }
}

function toAttributionCookiePayload(request: AttributionRequest): AttributionCookiePayload {
  const payload: AttributionCookiePayload = {
    s: request.sessionKey,
    lp:
      clampUrlForCookie(request.landingPage, ATTRIBUTION_COOKIE_MAX_LENGTH.landingPage) ??
      request.landingPage,
    st: request.sourceType,
  }

  const optionalEntries = {
    tp: request.touchpointCandidate,
    p: clampOptionalString(request.landingPath, ATTRIBUTION_COOKIE_MAX_LENGTH.landingPath),
    rc: request.referralCode,
    ru: clampUrlForCookie(request.referrerUrl, ATTRIBUTION_COOKIE_MAX_LENGTH.referrerUrl),
    rd: clampOptionalString(request.referrerDomain, ATTRIBUTION_COOKIE_MAX_LENGTH.referrerDomain),
    sk: clampOptionalString(request.searchKeyword, ATTRIBUTION_COOKIE_MAX_LENGTH.searchKeyword),
    us: clampOptionalString(request.utmSource, ATTRIBUTION_COOKIE_MAX_LENGTH.utmSource),
    um: clampOptionalString(request.utmMedium, ATTRIBUTION_COOKIE_MAX_LENGTH.utmMedium),
    uc: clampOptionalString(request.utmCampaign, ATTRIBUTION_COOKIE_MAX_LENGTH.utmCampaign),
    ut: clampOptionalString(request.utmTerm, ATTRIBUTION_COOKIE_MAX_LENGTH.utmTerm),
    ucn: clampOptionalString(request.utmContent, ATTRIBUTION_COOKIE_MAX_LENGTH.utmContent),
    ci: clampOptionalString(request.clickId, ATTRIBUTION_COOKIE_MAX_LENGTH.clickId),
    at: request.attributedAt,
    ua: clampOptionalString(request.userAgent, ATTRIBUTION_COOKIE_MAX_LENGTH.userAgent),
  } satisfies Record<string, string | null>

  for (const [key, value] of Object.entries(optionalEntries)) {
    if (value) {
      payload[key as keyof AttributionCookiePayload] = value as never
    }
  }

  return payload
}

function fromAttributionCookiePayload(payload: AttributionCookiePayload): AttributionRequest | null {
  return normalizeAttributionRequest({
    sessionKey: payload.s,
    landingPage: payload.lp,
    landingPath: payload.p ?? null,
    referralCode: payload.rc ?? null,
    referrerUrl: payload.ru ?? null,
    referrerDomain: payload.rd ?? null,
    searchKeyword: payload.sk ?? null,
    utmSource: payload.us ?? null,
    utmMedium: payload.um ?? null,
    utmCampaign: payload.uc ?? null,
    utmTerm: payload.ut ?? null,
    utmContent: payload.ucn ?? null,
    clickId: payload.ci ?? null,
    sourceType: payload.st,
    touchpointCandidate: payload.tp ?? 'first_touch',
    attributedAt: payload.at,
    userAgent: payload.ua ?? null,
  })
}

export function serializeAttributionCookie(request: AttributionRequest): string {
  return `${ATTRIBUTION_COOKIE_VERSION}${toBase64Url(JSON.stringify(toAttributionCookiePayload(request)))}`
}

export function parseAttributionCookie(value: string | null | undefined): ParsedAttributionCookie {
  let decodedValue = value
  if (typeof value === 'string') {
    try {
      decodedValue = decodeURIComponent(value)
    } catch {
      decodedValue = value
    }
  }

  const normalizedValue = normalizeOptionalString(decodedValue)
  if (!normalizedValue) {
    return {
      sessionKey: null,
      request: null,
    }
  }

  if (!normalizedValue.startsWith(ATTRIBUTION_COOKIE_VERSION)) {
    return {
      sessionKey: normalizedValue,
      request: null,
    }
  }

  const decoded = fromBase64Url(normalizedValue.slice(ATTRIBUTION_COOKIE_VERSION.length))
  if (!decoded) {
    return {
      sessionKey: null,
      request: null,
    }
  }

  try {
    const parsed = JSON.parse(decoded)
    const normalizedRequest =
      parsed && typeof parsed === 'object' && 's' in parsed && 'lp' in parsed && 'st' in parsed
        ? fromAttributionCookiePayload(parsed as AttributionCookiePayload)
        : normalizeAttributionRequest(parsed)
    if (normalizedRequest) {
      return {
        sessionKey: normalizedRequest.sessionKey,
        request: normalizedRequest,
      }
    }

    const fallbackSessionKey =
      parsed &&
      typeof parsed === 'object' &&
      (('sessionKey' in parsed && typeof parsed.sessionKey === 'string') ||
        ('s' in parsed && typeof parsed.s === 'string'))
        ? normalizeOptionalString(
            'sessionKey' in parsed && typeof parsed.sessionKey === 'string'
              ? parsed.sessionKey
              : 's' in parsed && typeof parsed.s === 'string'
                ? parsed.s
                : null
          )
        : null

    return {
      sessionKey: fallbackSessionKey,
      request: null,
    }
  } catch {
    return {
      sessionKey: null,
      request: null,
    }
  }
}

export function normalizeAttributionRequest(
  body: unknown,
  userAgentHeader?: string | null
): AttributionRequest | null {
  if (!body || typeof body !== 'object') {
    return null
  }

  const record = body as Record<string, unknown>
  const sessionKey = parseOptionalString(record.sessionKey, ATTRIBUTION_MAX_LENGTH.sessionKey)
  const landingPage = parseOptionalUrl(record.landingPage, ATTRIBUTION_MAX_LENGTH.landingPage)
  const landingPathInput = parseOptionalString(record.landingPath, ATTRIBUTION_MAX_LENGTH.landingPath)
  const referralCode = parseOptionalString(record.referralCode, ATTRIBUTION_MAX_LENGTH.referralCode)
  const referrerUrl = parseOptionalUrl(record.referrerUrl, ATTRIBUTION_MAX_LENGTH.referrerUrl)
  const referrerDomainInput = parseOptionalString(
    record.referrerDomain,
    ATTRIBUTION_MAX_LENGTH.referrerDomain
  )
  const searchKeyword = parseOptionalString(record.searchKeyword, ATTRIBUTION_MAX_LENGTH.searchKeyword)
  const utmSource = parseOptionalString(record.utmSource, ATTRIBUTION_MAX_LENGTH.utmSource)
  const utmMedium = parseOptionalString(record.utmMedium, ATTRIBUTION_MAX_LENGTH.utmMedium)
  const utmCampaign = parseOptionalString(record.utmCampaign, ATTRIBUTION_MAX_LENGTH.utmCampaign)
  const utmTerm = parseOptionalString(record.utmTerm, ATTRIBUTION_MAX_LENGTH.utmTerm)
  const utmContent = parseOptionalString(record.utmContent, ATTRIBUTION_MAX_LENGTH.utmContent)
  const clickId = parseOptionalString(record.clickId, ATTRIBUTION_MAX_LENGTH.clickId)
  const bodyUserAgent = parseOptionalString(record.userAgent, ATTRIBUTION_MAX_LENGTH.userAgent)
  const attributedAt = parseOptionalString(record.attributedAt, ATTRIBUTION_MAX_LENGTH.attributedAt)
  const sourceType = record.sourceType
  const touchpointCandidate = record.touchpointCandidate

  const parsedValues: Array<string | null | typeof INVALID_STRING> = [
    sessionKey,
    landingPage,
    landingPathInput,
    referralCode,
    referrerUrl,
    referrerDomainInput,
    searchKeyword,
    utmSource,
    utmMedium,
    utmCampaign,
    utmTerm,
    utmContent,
    clickId,
    bodyUserAgent,
    attributedAt,
  ]

  if (
    parsedValues.some((value) => value === INVALID_STRING) ||
    typeof sourceType !== 'string' ||
    !isAttributionSourceType(sourceType) ||
    typeof sessionKey !== 'string' ||
    typeof landingPage !== 'string' ||
    (touchpointCandidate !== undefined &&
      (typeof touchpointCandidate !== 'string' || !isAttributionTouchpointType(touchpointCandidate)))
  ) {
    return null
  }

  const landingUrl = new URL(landingPage)
  const normalizedLandingPath = typeof landingPathInput === 'string' ? landingPathInput : landingUrl.pathname || null
  if (normalizedLandingPath && !normalizedLandingPath.startsWith('/')) {
    return null
  }

  const referrerDomain =
    typeof referrerUrl === 'string'
      ? parseReferrerDomain(referrerUrl)
      : typeof referrerDomainInput === 'string'
        ? referrerDomainInput.toLowerCase()
        : null
  if (
    typeof referrerDomainInput === 'string' &&
    referrerDomain &&
    referrerDomainInput.toLowerCase() !== referrerDomain
  ) {
    return null
  }

  const normalizedUserAgent =
    typeof userAgentHeader === 'string' && userAgentHeader.trim().length > 0
      ? userAgentHeader.trim()
      : typeof bodyUserAgent === 'string'
        ? bodyUserAgent
        : null
  const { browserName, osName, deviceType } = parseUserAgent(normalizedUserAgent)

  const normalizedAttributedAt =
    typeof attributedAt === 'string' && !Number.isNaN(Date.parse(attributedAt))
      ? new Date(attributedAt).toISOString()
      : new Date().toISOString()

  const parsedDeviceType = parseOptionalString(deviceType, ATTRIBUTION_MAX_LENGTH.deviceType)
  const parsedBrowserName = parseOptionalString(browserName, ATTRIBUTION_MAX_LENGTH.browserName)
  const parsedOsName = parseOptionalString(osName, ATTRIBUTION_MAX_LENGTH.osName)

  return {
    sessionKey,
    landingPage,
    landingPath: normalizedLandingPath,
    referralCode: typeof referralCode === 'string' ? referralCode : null,
    referrerUrl: typeof referrerUrl === 'string' ? referrerUrl : null,
    referrerDomain,
    searchKeyword: typeof searchKeyword === 'string' ? searchKeyword : null,
    utmSource: typeof utmSource === 'string' ? utmSource : null,
    utmMedium: typeof utmMedium === 'string' ? utmMedium : null,
    utmCampaign: typeof utmCampaign === 'string' ? utmCampaign : null,
    utmTerm: typeof utmTerm === 'string' ? utmTerm : null,
    utmContent: typeof utmContent === 'string' ? utmContent : null,
    clickId: typeof clickId === 'string' ? clickId : null,
    sourceType,
    touchpointCandidate: touchpointCandidate ?? 'first_touch',
    attributedAt: normalizedAttributedAt,
    userAgent: normalizedUserAgent,
    deviceType: typeof parsedDeviceType === 'string' ? parsedDeviceType : null,
    browserName: typeof parsedBrowserName === 'string' ? parsedBrowserName : null,
    osName: typeof parsedOsName === 'string' ? parsedOsName : null,
  }
}

export function toAttributionInsert(
  request: AttributionRequest,
  touchpointType: AttributionTouchpointType
): AttributionInsert {
  return {
    session_key: request.sessionKey,
    landing_page: request.landingPage,
    landing_path: request.landingPath,
    source_type: request.sourceType,
    touchpoint_type: touchpointType,
    referral_code: request.referralCode,
    referrer_url: request.referrerUrl,
    referrer_domain: request.referrerDomain,
    search_keyword: request.searchKeyword,
    utm_source: request.utmSource,
    utm_medium: request.utmMedium,
    utm_campaign: request.utmCampaign,
    utm_term: request.utmTerm,
    utm_content: request.utmContent,
    click_id: request.clickId,
    attributed_at: request.attributedAt,
    user_agent: request.userAgent,
    device_type: request.deviceType,
    browser_name: request.browserName,
    os_name: request.osName,
  }
}

export function isSameAttributionSnapshot(
  existing: AttributionRow | null,
  incoming: AttributionInsert
): boolean {
  if (!existing) {
    return false
  }

  return SNAPSHOT_COMPARISON_KEYS.every((key) => existing[key] === (incoming[key] ?? null))
}

export function formatAttributionDetailResponse(
  attribution: AttributionRow,
  userLinks: AttributionUserLinkRow[]
): AttributionDetailResponse {
  return {
    attribution: {
      id: attribution.id,
      sessionKey: attribution.session_key,
      landingPage: attribution.landing_page,
      landingPath: attribution.landing_path,
      sourceType: attribution.source_type,
      touchpointType: attribution.touchpoint_type,
      referralCode: attribution.referral_code,
      referrerUrl: attribution.referrer_url,
      referrerDomain: attribution.referrer_domain,
      searchKeyword: attribution.search_keyword,
      utmSource: attribution.utm_source,
      utmMedium: attribution.utm_medium,
      utmCampaign: attribution.utm_campaign,
      utmTerm: attribution.utm_term,
      utmContent: attribution.utm_content,
      clickId: attribution.click_id,
      attributedAt: attribution.attributed_at,
      userAgent: attribution.user_agent,
      deviceType: attribution.device_type,
      browserName: attribution.browser_name,
      osName: attribution.os_name,
      createdAt: attribution.created_at,
      updatedAt: attribution.updated_at,
    },
    userLinks: [...userLinks]
      .sort((left, right) => left.linked_at.localeCompare(right.linked_at))
      .map((link) => ({
        userId: link.user_id,
        linkType: link.link_type,
        linkedAt: link.linked_at,
      })),
  }
}
