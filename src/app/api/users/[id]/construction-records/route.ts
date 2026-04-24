import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { validateCreateConstructionRecordInput } from '@/lib/construction-records/validation'
import { constructionRecordRowToResponse } from '@/lib/construction-records/helpers'
import { isValidPrefixedId } from '@/lib/id'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params

  // 0. ID format check
  if (!isValidPrefixedId(id)) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  // 1. Auth check
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // 2. Phone verified check
  if (!user.phone_verified) {
    return NextResponse.json(
      { error: 'Phone verification required' },
      { status: 403 }
    )
  }

  // 3. Company membership check (requester)
  if (!user.company_id) {
    return NextResponse.json(
      { error: 'Company membership required' },
      { status: 403 }
    )
  }

  const supabase = createAdminClient()

  // 4. Access control for other users' records
  if (id !== user.user_id) {
    // Check target user exists
    const { data: targetUser, error: targetUserError } = await supabase
      .from('users')
      .select('id, company_id')
      .eq('id', id)
      .single()

    if (targetUserError) {
      if (targetUserError.code === 'PGRST116') {
        return NextResponse.json({ error: 'User not found' }, { status: 404 })
      }
      console.error('Failed to fetch target user:', targetUserError.message, {
        userId: user.user_id,
        targetUserId: id,
      })
      return NextResponse.json(
        { error: 'Failed to fetch construction records' },
        { status: 500 }
      )
    }

    if (!targetUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    // Check target user has a company
    if (!targetUser.company_id) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      )
    }

    // Check target user's company is active
    const { data: targetCompany, error: targetCompanyError } = await supabase
      .from('companies')
      .select('status')
      .eq('id', targetUser.company_id)
      .single()

    if (targetCompanyError) {
      if (targetCompanyError.code === 'PGRST116') {
        return NextResponse.json({ error: 'User not found' }, { status: 404 })
      }
      console.error('Failed to fetch target company:', targetCompanyError.message, {
        userId: user.user_id,
        targetUserId: id,
      })
      return NextResponse.json(
        { error: 'Failed to fetch construction records' },
        { status: 500 }
      )
    }

    if (!targetCompany || targetCompany.status !== 'active') {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      )
    }
  }

  // 5. Fetch construction records
  try {
    const { data, error } = await supabase
      .from('construction_records')
      .select('*')
      .eq('user_id', id)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Failed to fetch construction records:', error.message, {
        userId: user.user_id,
        targetUserId: id,
      })
      return NextResponse.json(
        { error: 'Failed to fetch construction records' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      constructionRecords: (data ?? []).map(constructionRecordRowToResponse),
    })
  } catch {
    return NextResponse.json(
      { error: 'Failed to fetch construction records' },
      { status: 500 }
    )
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  const { id } = await params

  // 1. Auth check
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // 2. Phone verified check
  if (!user.phone_verified) {
    return NextResponse.json(
      { error: 'Phone verification required' },
      { status: 403 }
    )
  }

  // 3. Company membership check
  if (!user.company_id) {
    return NextResponse.json(
      { error: 'Company membership required' },
      { status: 403 }
    )
  }

  // 4. Owner check
  if (id !== user.user_id) {
    return NextResponse.json(
      { error: 'Forbidden' },
      { status: 403 }
    )
  }

  // 5. Input validation
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const validated = validateCreateConstructionRecordInput(body)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  // 6. Insert
  const supabase = createAdminClient()

  try {
    const { data, error } = await supabase
      .from('construction_records')
      .insert({
        user_id: id,
        content: validated.content,
        count: validated.count,
        years_of_experience: validated.yearsOfExperience,
      })
      .select('*')
      .single()

    if (error) {
      console.error('Failed to create construction record:', error.message, {
        userId: user.user_id,
      })
      return NextResponse.json(
        { error: 'Failed to create construction record' },
        { status: 500 }
      )
    }

    return NextResponse.json(
      { constructionRecord: constructionRecordRowToResponse(data) },
      { status: 201 }
    )
  } catch {
    return NextResponse.json(
      { error: 'Failed to create construction record' },
      { status: 500 }
    )
  }
}
