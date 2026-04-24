import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId } from '@/lib/id'
import { projectRowToResponse } from '@/lib/projects/helpers'
import type { ProjectRow } from '@/lib/projects/helpers'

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
  if (!isValidPrefixedId(id, 'prj')) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  const supabase = createAdminClient()

  // Fetch project + ownership check
  const { data: existing, error: fetchError } = await supabase
    .from('projects')
    .select('id, company_id, status')
    .eq('id', id)
    .single()

  if (fetchError || !existing) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }
  if (existing.company_id !== user.company_id) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  // Only published projects can be closed
  if (existing.status !== 'published') {
    return NextResponse.json(
      { error: '公開中の案件のみ締切にできます' },
      { status: 400 }
    )
  }

  // Update status to closed (optimistic lock)
  const { data: updated, error: updateError } = await supabase
    .from('projects')
    .update({ status: 'closed' })
    .eq('id', id)
    .eq('status', 'published')
    .select()
    .single()

  if (updateError || !updated) {
    return NextResponse.json({ error: 'Failed to close project' }, { status: 500 })
  }

  return NextResponse.json({ project: projectRowToResponse(updated as ProjectRow) })
}
