// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  checkAllFeedsHealth,
  checkFeedHealth,
} from '@/lib/monitoring/feed-health'

describe('feed health monitoring', () => {
  const mockFetch = vi.fn()

  beforeEach(() => {
    vi.stubGlobal('fetch', mockFetch)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetAllMocks()
  })

  it('returns ok for a valid XML feed', async () => {
    mockFetch.mockResolvedValue(
      new Response(
        '<?xml version="1.0" encoding="UTF-8"?><jobs><job><title>Test</title></job></jobs>',
        {
          status: 200,
          headers: {
            'Content-Type': 'application/xml; charset=utf-8',
          },
        },
      ),
    )

    const result = await checkFeedHealth('kyujinbox', 'https://enjine.app')

    expect(result.status).toBe('ok')
    expect(result.jobCount).toBe(1)
    expect(result.url).toBe('https://enjine.app/feed/kyujinbox.xml')
  })

  it('returns degraded for malformed XML', async () => {
    mockFetch.mockResolvedValue(
      new Response('<?xml version="1.0" encoding="UTF-8"?><jobs><job></jobs>', {
        status: 200,
        headers: {
          'Content-Type': 'application/xml',
        },
      }),
    )

    const result = await checkFeedHealth('stanby', 'https://enjine.app')

    expect(result.status).toBe('degraded')
    expect(result.error).toContain('Mismatched closing tag')
  })

  it('returns ok with warning when feed contains zero jobs', async () => {
    mockFetch.mockResolvedValue(
      new Response('<?xml version="1.0" encoding="UTF-8"?><jobs></jobs>', {
        status: 200,
        headers: {
          'Content-Type': 'text/xml',
        },
      }),
    )

    const result = await checkFeedHealth('kyujinbox', 'https://enjine.app')

    expect(result.status).toBe('ok')
    expect(result.jobCount).toBe(0)
    expect(result.warning).toBe('Feed contains 0 jobs')
  })

  it('returns degraded for non-xml content-type', async () => {
    mockFetch.mockResolvedValue(
      new Response('<html></html>', {
        status: 200,
        headers: {
          'Content-Type': 'text/html',
        },
      }),
    )

    const result = await checkFeedHealth('stanby', 'https://enjine.app')

    expect(result.status).toBe('degraded')
    expect(result.error).toBe('Unexpected content type')
  })

  it('checks both feeds with shared base URL', async () => {
    mockFetch
      .mockResolvedValueOnce(
        new Response('<?xml version="1.0" encoding="UTF-8"?><jobs><job></job></jobs>', {
          status: 200,
          headers: { 'Content-Type': 'application/xml' },
        }),
      )
      .mockResolvedValueOnce(
        new Response('<?xml version="1.0" encoding="UTF-8"?><jobs></jobs>', {
          status: 200,
          headers: { 'Content-Type': 'application/xml' },
        }),
      )

    const result = await checkAllFeedsHealth('https://enjine.app/')

    expect(result.kyujinbox.url).toBe('https://enjine.app/feed/kyujinbox.xml')
    expect(result.stanby.url).toBe('https://enjine.app/feed/stanby.xml')
    expect(result.stanby.warning).toBe('Feed contains 0 jobs')
  })
})

