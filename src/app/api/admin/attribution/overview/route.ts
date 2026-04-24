import { NextRequest, NextResponse } from 'next/server'

import {
  buildAttributionResponseMeta,
  parseAttributionRequest,
  unauthorizedAdminResponse,
} from '@/lib/admin/attribution/http'
import { fetchAttributionAggregationRows } from '@/lib/admin/attribution/queries'
import { buildAttributionAggregation } from '@/lib/admin/attribution/transformers'
import { getCurrentAdmin } from '@/lib/auth/admin-session'

export async function GET(request: NextRequest) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return unauthorizedAdminResponse()
  }

  const { filters } = parseAttributionRequest(request.nextUrl.searchParams)
  const rows = await fetchAttributionAggregationRows(filters)
  const aggregation = buildAttributionAggregation(rows)
  const meta = buildAttributionResponseMeta(rows, aggregation)

  return NextResponse.json({
    filters,
    overview: aggregation.overview,
    funnel: aggregation.funnel,
    meta,
  })
}
