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

  const { filters, page, limit, internalUserId } = parseAttributionRequest(request.nextUrl.searchParams)
  const rows = await fetchAttributionAggregationRows(filters)
  const aggregation = buildAttributionAggregation(rows)
  const meta = buildAttributionResponseMeta(rows, aggregation)
  const total = aggregation.journeys.length
  const totalPages = Math.max(1, Math.ceil(total / limit))
  const start = (page - 1) * limit
  const users = aggregation.journeys.slice(start, start + limit)

  return NextResponse.json({
    filters,
    users,
    user: internalUserId
      ? aggregation.journeys.find((journey) => journey.internal_user_id === internalUserId) ?? null
      : null,
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
    meta,
  })
}
