import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId } from '@/lib/id'
import { jobPostingRowToResponse } from '@/lib/job-postings/helpers'
import type { JobPostingRow } from '@/lib/job-postings/helpers'

type RouteContext = { params: Promise<{ id: string }> }

export async function POST(request: NextRequest, { params }: RouteContext) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  const { id } = await params
  if (!isValidPrefixedId(id, 'jpst')) {
    return NextResponse.json({ error: 'Job posting not found' }, { status: 404 })
  }

  const supabase = createAdminClient()

  // Fetch job posting + ownership check
  const { data: existing, error: fetchError } = await supabase
    .from('job_postings')
    .select('id, company_id, status')
    .eq('id', id)
    .single()

  if (fetchError || !existing) {
    return NextResponse.json({ error: 'Job posting not found' }, { status: 404 })
  }
  if (existing.company_id !== user.company_id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // Status check: only published can be closed
  if (existing.status !== 'published') {
    return NextResponse.json(
      { error: '公開中の求人のみ掲載終了できます' },
      { status: 400 }
    )
  }

  // Optimistic lock: published → closed
  const { data: updated, error: updateError } = await supabase
    .from('job_postings')
    .update({ status: 'closed' })
    .eq('id', id)
    .eq('status', 'published')
    .select()
    .single()

  if (updateError || !updated) {
    console.error('Job posting close failed:', updateError)
    return NextResponse.json(
      { error: 'Failed to close job posting (status may have changed)' },
      { status: 500 }
    )
  }

  return NextResponse.json({
    jobPosting: jobPostingRowToResponse(updated as JobPostingRow),
  })
}
