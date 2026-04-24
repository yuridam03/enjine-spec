import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import {
  normalizeCity,
  normalizePostalCode,
  normalizePrefecture,
  normalizeStreetAddress,
} from '@/lib/companies/contact-address'
import {
  normalizePostalCodeDigits,
  type PostalCodeLookupResult,
} from '@/lib/companies/postal-code'

const ZIPCLOUD_API_URL = 'https://zipcloud.ibsnet.co.jp/api/search'
const ZIPCLOUD_TIMEOUT_MS = 3000

interface ZipCloudResult {
  zipcode: string
  address1: string
  address2: string
  address3: string
}

interface ZipCloudResponse {
  status: number
  message: string | null
  results: ZipCloudResult[] | null
}

function uniqueNonEmpty(values: Array<string | null>): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value)))]
}

function formatPostalCodeForDisplay(digits: string): string {
  const normalized = normalizePostalCode(digits)
  return normalized ?? `${digits.slice(0, 3)}-${digits.slice(3)}`
}

function buildLookupResult(
  postalCodeDigits: string,
  results: ZipCloudResult[]
): PostalCodeLookupResult {
  const prefectures = uniqueNonEmpty(results.map((result) => normalizePrefecture(result.address1)))
  const cities = uniqueNonEmpty(results.map((result) => normalizeCity(result.address2)))
  const candidateTowns = uniqueNonEmpty(
    results.map((result) => normalizeStreetAddress(result.address3))
  )

  const prefecture = prefectures.length === 1 ? prefectures[0] : null
  const city = cities.length === 1 ? cities[0] : null
  const town = candidateTowns.length === 1 ? candidateTowns[0] : null

  return {
    postalCode: formatPostalCodeForDisplay(postalCodeDigits),
    prefecture,
    city,
    town,
    hasMultipleTowns: candidateTowns.length > 1,
    candidateTowns,
  }
}

export async function GET(request: NextRequest) {
  const rateLimitResponse = apiRateLimit(request, {
    keyPrefix: 'postal-lookup',
    maxRequests: 30,
    windowMs: 60000,
  })
  if (rateLimitResponse) {
    return rateLimitResponse
  }

  const rawPostalCode = request.nextUrl.searchParams.get('postalCode')
  const postalCodeDigits = normalizePostalCodeDigits(rawPostalCode)

  if (!postalCodeDigits) {
    return NextResponse.json(
      { error: '郵便番号は7桁で入力してください' },
      { status: 400 }
    )
  }

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), ZIPCLOUD_TIMEOUT_MS)

  try {
    const upstream = await fetch(`${ZIPCLOUD_API_URL}?zipcode=${postalCodeDigits}`, {
      cache: 'no-store',
      signal: controller.signal,
    })

    if (!upstream.ok) {
      return NextResponse.json(
        { error: '郵便番号から住所を取得できませんでした' },
        { status: 502 }
      )
    }

    const payload = (await upstream.json()) as ZipCloudResponse

    if (payload.status !== 200) {
      return NextResponse.json(
        { error: payload.message ?? '郵便番号から住所を取得できませんでした' },
        { status: 502 }
      )
    }

    if (!payload.results || payload.results.length === 0) {
      return NextResponse.json(
        { error: '該当する郵便番号が見つかりませんでした' },
        { status: 404 }
      )
    }

    return NextResponse.json(buildLookupResult(postalCodeDigits, payload.results))
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return NextResponse.json(
        { error: '郵便番号検索がタイムアウトしました' },
        { status: 504 }
      )
    }

    return NextResponse.json(
      { error: '郵便番号から住所を取得できませんでした' },
      { status: 502 }
    )
  } finally {
    clearTimeout(timeoutId)
  }
}
