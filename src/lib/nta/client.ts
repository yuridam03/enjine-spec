/**
 * National Tax Agency (NTA) Corporate Number API client
 * Endpoint: https://api.houjin-bangou.nta.go.jp/4/num
 * Auth: Application ID (free registration)
 * Response: JSON (type=12)
 */

export interface NTACorporateInfo {
  corporateNumber: string
  name: string
  furigana: string | null
  kind: string
  prefectureName: string
  cityName: string
  streetNumber: string
  postCode: string
  assignmentDate: string
  updateDate: string
  process: string
  correct: string
  latest: string
}

export interface NTAApiResponse {
  found: boolean
  corporation: NTACorporateInfo | null
  error?: string
}

// Rate limit: track last request time (best-effort in serverless)
let lastRequestTime = 0
const MIN_REQUEST_INTERVAL_MS = 1100

export async function lookupCorporateNumber(
  corporateNumber: string,
): Promise<NTAApiResponse> {
  const appId = process.env.NTA_APP_ID
  if (!appId) {
    throw new Error('NTA_APP_ID is not configured')
  }

  // Rate limit wait
  const now = Date.now()
  const elapsed = now - lastRequestTime
  if (elapsed < MIN_REQUEST_INTERVAL_MS) {
    await new Promise(resolve =>
      setTimeout(resolve, MIN_REQUEST_INTERVAL_MS - elapsed),
    )
  }

  const url = new URL('https://api.houjin-bangou.nta.go.jp/4/num')
  url.searchParams.set('id', appId)
  url.searchParams.set('number', corporateNumber)
  url.searchParams.set('type', '12')
  url.searchParams.set('history', '0')

  lastRequestTime = Date.now()

  let response: Response
  try {
    response = await fetch(url.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    })
  } catch (err) {
    return {
      found: false,
      corporation: null,
      error: `NTA API request failed: ${err instanceof Error ? err.message : 'unknown'}`,
    }
  }

  if (!response.ok) {
    return {
      found: false,
      corporation: null,
      error: `NTA API error: ${response.status} ${response.statusText}`,
    }
  }

  const data = await response.json()

  if (!data.corporation || data.count === '0') {
    return { found: false, corporation: null }
  }

  const corp = Array.isArray(data.corporation)
    ? data.corporation[0]
    : data.corporation

  return {
    found: true,
    corporation: {
      corporateNumber: corp.corporateNumber,
      name: corp.name,
      furigana: corp.furigana || null,
      kind: corp.kind,
      prefectureName: corp.prefectureName,
      cityName: corp.cityName,
      streetNumber: corp.streetNumber,
      postCode: corp.postCode || '',
      assignmentDate: corp.assignmentDate,
      updateDate: corp.updateDate,
      process: corp.process,
      correct: corp.correct,
      latest: corp.latest,
    },
  }
}
