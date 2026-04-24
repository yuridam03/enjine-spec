import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { createAdminClient } from '@/lib/supabase/admin'
import { parseRouteParams, prefixedIdSchema } from '@/lib/validations/common'

const paramsSchema = z.object({
  id: prefixedIdSchema('id', 'crpt'),
})

const patchBodySchema = z.object({
  adminStatus: z.enum(['unreviewed', 'in_progress', 'completed']),
})

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsedParams = parseRouteParams(await params, paramsSchema)
  if (!parsedParams.success) {
    return NextResponse.json({ error: 'Report not found' }, { status: 404 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }

  const parsedBody = patchBodySchema.safeParse(body)
  if (!parsedBody.success) {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }

  const supabase = createAdminClient()
  const { data: updated, error } = await supabase
    .from('chat_room_reports')
    .update({ admin_status: parsedBody.data.adminStatus })
    .eq('id', parsedParams.data.id)
    .select('id, admin_status')
    .single()

  if (error || !updated) {
    if (error && !error.message?.includes('no rows')) {
      console.error('admin chat_room_reports patch failed:', error)
    }
    return NextResponse.json({ error: 'Report not found' }, { status: 404 })
  }

  return NextResponse.json({ report: { id: updated.id, adminStatus: updated.admin_status } })
}
