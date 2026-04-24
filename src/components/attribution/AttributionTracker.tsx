'use client'

import { useEffect, useRef } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'

import {
  ATTRIBUTION_COOKIE_MAX_AGE_SECONDS,
  ATTRIBUTION_COOKIE_NAME,
  buildAttributionPayload,
  parseAttributionCookie,
  serializeAttributionCookie,
  shouldTrackPath,
} from '@/lib/attribution'

function readCookie(name: string): string | null {
  const pairs = document.cookie.split(';').map((pair) => pair.trim())
  for (const pair of pairs) {
    if (!pair) {
      continue
    }

    const [key, ...rest] = pair.split('=')
    if (key === name) {
      return decodeURIComponent(rest.join('='))
    }
  }

  return null
}

function writeCookie(name: string, value: string) {
  document.cookie = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    `Max-Age=${ATTRIBUTION_COOKIE_MAX_AGE_SECONDS}`,
    'SameSite=Lax',
  ].join('; ')
}

export function AttributionTracker() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const lastTrackedUrlRef = useRef<string | null>(null)

  useEffect(() => {
    if (!pathname || !shouldTrackPath(pathname)) {
      return
    }

    const currentUrl = window.location.href
    if (lastTrackedUrlRef.current === currentUrl) {
      return
    }

    lastTrackedUrlRef.current = currentUrl

    const existingCookie = parseAttributionCookie(readCookie(ATTRIBUTION_COOKIE_NAME))
    if (existingCookie.request) {
      return
    }

    const payload = buildAttributionPayload({
      sessionKey: existingCookie.sessionKey ?? crypto.randomUUID(),
      currentUrl,
      referrer: document.referrer || null,
      userAgent: navigator.userAgent,
    })
    writeCookie(ATTRIBUTION_COOKIE_NAME, serializeAttributionCookie(payload))
  }, [pathname, searchParams])

  return null
}
