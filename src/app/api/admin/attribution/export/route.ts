import { NextRequest, NextResponse } from 'next/server'

import { buildAttributionJsonExport, serializeAttributionCsvExport } from '@/lib/admin/attribution/export'
import {
  buildAttributionResponseMeta,
  parseAttributionRequest,
  parseExportFormat,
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

  const format = parseExportFormat(request.nextUrl.searchParams)
  const { filters } = parseAttributionRequest(request.nextUrl.searchParams)
  const rows = await fetchAttributionAggregationRows(filters)
  const aggregation = buildAttributionAggregation(rows)
  const meta = buildAttributionResponseMeta(rows, aggregation)

  if (format === 'csv') {
    return new NextResponse(serializeAttributionCsvExport(aggregation), {
      status: 200,
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': 'attachment; filename="admin-attribution-export.csv"',
      },
    })
  }

  return NextResponse.json(buildAttributionJsonExport(aggregation, filters, meta))
}
