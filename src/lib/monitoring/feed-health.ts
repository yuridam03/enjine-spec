const FEED_PATHS = {
  kyujinbox: '/feed/kyujinbox.xml',
  stanby: '/feed/stanby.xml',
} as const

export type FeedName = keyof typeof FEED_PATHS

export interface FeedHealthCheck {
  status: 'ok' | 'degraded'
  url: string
  latencyMs: number
  httpStatus?: number
  contentType?: string | null
  jobCount?: number
  warning?: string
  error?: string
}

export type FeedHealthChecks = Record<FeedName, FeedHealthCheck>

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl
}

function isXmlContentType(contentType: string | null): boolean {
  if (!contentType) {
    return false
  }

  return (
    contentType.includes('application/xml') ||
    contentType.includes('text/xml')
  )
}

function countJobEntries(xml: string): number {
  return (xml.match(/<job\b/g) ?? []).length
}

function validateXmlDocument(xml: string):
  | { valid: true; jobCount: number }
  | { valid: false; jobCount: number; error: string } {
  const trimmed = xml.trim()
  const jobCount = countJobEntries(trimmed)

  if (!trimmed.startsWith('<?xml')) {
    return { valid: false, jobCount, error: 'Missing XML declaration' }
  }

  const sanitized = trimmed
    .replace(/<\?xml[\s\S]*?\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '')

  const stack: string[] = []
  let rootTag: string | null = null
  const tagPattern = /<\/?([A-Za-z_][A-Za-z0-9_.:-]*)(?:\s[^<>]*?)?\s*\/?>/g
  let match: RegExpExecArray | null

  while ((match = tagPattern.exec(sanitized)) !== null) {
    const fullTag = match[0]
    const tagName = match[1]
    const isClosing = fullTag.startsWith('</')
    const isSelfClosing = fullTag.endsWith('/>')

    if (isClosing) {
      const expected = stack.pop()
      if (expected !== tagName) {
        return {
          valid: false,
          jobCount,
          error: `Mismatched closing tag: expected </${expected ?? 'none'}> but found </${tagName}>`,
        }
      }
      continue
    }

    if (!rootTag) {
      rootTag = tagName
    }

    if (!isSelfClosing) {
      stack.push(tagName)
    }
  }

  if (stack.length > 0) {
    return {
      valid: false,
      jobCount,
      error: `Unclosed tag: <${stack[stack.length - 1]}>`,
    }
  }

  if (rootTag !== 'jobs') {
    return {
      valid: false,
      jobCount,
      error: `Unexpected root tag: ${rootTag ?? 'none'}`,
    }
  }

  return { valid: true, jobCount }
}

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs)

  try {
    return await fetch(url, {
      headers: {
        Accept: 'application/xml, text/xml;q=0.9',
      },
      signal: controller.signal,
      cache: 'no-store',
    })
  } finally {
    clearTimeout(timeoutId)
  }
}

function toErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }

  if (typeof error === 'string' && error.length > 0) {
    return error
  }

  return 'Unknown error'
}

export async function checkFeedHealth(
  feed: FeedName,
  baseUrl: string,
  timeoutMs = 5000,
): Promise<FeedHealthCheck> {
  const url = `${normalizeBaseUrl(baseUrl)}${FEED_PATHS[feed]}`
  const startedAt = Date.now()

  try {
    const response = await fetchWithTimeout(url, timeoutMs)
    const latencyMs = Date.now() - startedAt
    const contentType = response.headers.get('content-type')
    const body = await response.text()

    if (!response.ok) {
      return {
        status: 'degraded',
        url,
        latencyMs,
        httpStatus: response.status,
        contentType,
        error: `Unexpected HTTP status: ${response.status}`,
      }
    }

    if (!isXmlContentType(contentType)) {
      return {
        status: 'degraded',
        url,
        latencyMs,
        httpStatus: response.status,
        contentType,
        error: 'Unexpected content type',
      }
    }

    const validation = validateXmlDocument(body)
    if (!validation.valid) {
      return {
        status: 'degraded',
        url,
        latencyMs,
        httpStatus: response.status,
        contentType,
        jobCount: validation.jobCount,
        error: validation.error,
      }
    }

    return {
      status: 'ok',
      url,
      latencyMs,
      httpStatus: response.status,
      contentType,
      jobCount: validation.jobCount,
      ...(validation.jobCount === 0
        ? { warning: 'Feed contains 0 jobs' }
        : {}),
    }
  } catch (error) {
    return {
      status: 'degraded',
      url,
      latencyMs: Date.now() - startedAt,
      error: toErrorMessage(error),
    }
  }
}

export async function checkAllFeedsHealth(
  baseUrl: string,
  timeoutMs = 5000,
): Promise<FeedHealthChecks> {
  const [kyujinbox, stanby] = await Promise.all([
    checkFeedHealth('kyujinbox', baseUrl, timeoutMs),
    checkFeedHealth('stanby', baseUrl, timeoutMs),
  ])

  return {
    kyujinbox,
    stanby,
  }
}
