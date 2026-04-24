import { NextRequest, NextResponse } from 'next/server'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { createAdminClient } from '@/lib/supabase/admin'
import { adminAntisocialChecksQuerySchema } from '@/lib/validations/admin'
import { parseQuery } from '@/lib/validations/common'

export async function GET(request: NextRequest) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsedQuery = parseQuery(
    request.nextUrl.searchParams,
    adminAntisocialChecksQuerySchema
  )
  if (!parsedQuery.success) {
    return NextResponse.json({ error: parsedQuery.error }, { status: 400 })
  }

  const { status, search } = parsedQuery.data

  const supabase = createAdminClient()
  let query = supabase
    .from('anti_social_checks')
    .select('*, companies(name)')
    .eq('status', status)

  if (search) {
    query = query.ilike('companies.name', `%${search}%`)
  }

  const { data, error } = await query.order('created_at', { ascending: false })

  if (error) {
    console.error('Admin antisocial-checks list failed:', error.message)
    return NextResponse.json({ error: 'Failed to fetch antisocial checks' }, { status: 500 })
  }

  const checks = (data ?? []).map((row: Record<string, unknown>) => {
    const companies = row.companies as { name: string } | null
    return {
      id: row.id,
      companyId: row.company_id,
      companyName: companies?.name ?? '',
      amount: row.amount,
      status: row.status,
      rejectionReason: row.rejection_reason,
      expiresAt: row.expires_at,
      createdAt: row.created_at,
    }
  })

  return NextResponse.json({ checks })
}
