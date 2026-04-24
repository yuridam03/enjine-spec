import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  validateAvailabilityInput,
  isValidDateString,
  daysBetween,
  addDays,
  getTodayJST,
} from '@/lib/availability/validation'

function authCheck(user: { phone_verified: boolean; company_id: string | null }) {
  if (!user.phone_verified) {
    return NextResponse.json(
      { error: 'Phone verification required' },
      { status: 403 }
    )
  }
  if (!user.company_id) {
    return NextResponse.json(
      { error: 'Company membership required' },
      { status: 403 }
    )
  }
  return null
}

export async function GET(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const forbidden = authCheck(user)
  if (forbidden) return forbidden

  const { searchParams } = new URL(request.url)
  const fromParam = searchParams.get('from')
  const toParam = searchParams.get('to')

  const today = getTodayJST()
  const from = fromParam ?? today
  const to = toParam ?? addDays(from, 365)

  if (!isValidDateString(from) || !isValidDateString(to)) {
    return NextResponse.json(
      { error: 'Invalid date format (YYYY-MM-DD)' },
      { status: 400 }
    )
  }
  if (from > to) {
    return NextResponse.json(
      { error: 'from must be <= to' },
      { status: 400 }
    )
  }
  if (daysBetween(from, to) > 365) {
    return NextResponse.json(
      { error: 'Date range must not exceed 365 days' },
      { status: 400 }
    )
  }

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('user_availability')
    .select('available_date')
    .eq('user_id', user.user_id)
    .gte('available_date', from)
    .lte('available_date', to)
    .order('available_date', { ascending: true })

  if (error) {
    console.error('Failed to fetch availability:', error, { userId: user.user_id })
    return NextResponse.json(
      { error: 'Failed to fetch availability' },
      { status: 500 }
    )
  }

  return NextResponse.json({
    dates: (data ?? []).map((row: { available_date: string }) => row.available_date),
  })
}

export async function POST(request: NextRequest) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const forbidden = authCheck(user)
  if (forbidden) return forbidden

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const validated = validateAvailabilityInput(body, { allowPastDates: false })
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  const supabase = createAdminClient()
  const rows = validated.dates.map((date) => ({
    user_id: user.user_id,
    available_date: date,
  }))

  const { data, error } = await supabase
    .from('user_availability')
    .upsert(rows, { onConflict: 'user_id,available_date', ignoreDuplicates: true })
    .select('id')

  if (error) {
    console.error('Failed to add availability:', error, { userId: user.user_id })
    return NextResponse.json(
      { error: 'Failed to add availability' },
      { status: 500 }
    )
  }

  return NextResponse.json({ added: data?.length ?? 0 }, { status: 201 })
}

export async function DELETE(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const forbidden = authCheck(user)
  if (forbidden) return forbidden

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const validated = validateAvailabilityInput(body, { allowPastDates: true })
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('user_availability')
    .delete()
    .eq('user_id', user.user_id)
    .in('available_date', validated.dates)
    .select('id')

  if (error) {
    console.error('Failed to delete availability:', error, { userId: user.user_id })
    return NextResponse.json(
      { error: 'Failed to delete availability' },
      { status: 500 }
    )
  }

  return NextResponse.json({ deleted: data?.length ?? 0 })
}
