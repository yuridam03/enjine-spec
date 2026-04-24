import { NextRequest, NextResponse } from 'next/server'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { adminRejectBodySchema, adminRouteIdSchema } from '@/lib/validations/admin'
import { parseJsonBody, parseRouteParams } from '@/lib/validations/common'
import { createAdminClient } from '@/lib/supabase/admin'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsedBody = await parseJsonBody(request, adminRejectBodySchema)
  if (!parsedBody.success) {
    return NextResponse.json({ error: parsedBody.error }, { status: 400 })
  }

  const parsedParams = parseRouteParams(await params, adminRouteIdSchema('id', 'cpr'))
  if (!parsedParams.success) {
    return NextResponse.json({ error: 'Revision not found' }, { status: 404 })
  }

  const now = new Date().toISOString()
  const supabase = createAdminClient()
  const { data, error } = await (supabase as unknown as {
    from: (table: string) => {
      update: (values: Record<string, unknown>) => {
        eq: (column: string, value: string) => {
          eq: (column: string, value: string) => {
            select: (columns: string) => {
              single: () => Promise<{ data: unknown; error: { message?: string } | null }>
            }
          }
        }
      }
    }
  })
    .from('company_profile_revisions')
    .update({
      status: 'rejected',
      reviewed_by_admin_id: admin.admin_id,
      reviewed_at: now,
      rejection_reason: parsedBody.data.reason,
      overlay_dismissed_at: null,
      updated_at: now,
    })
    .eq('id', parsedParams.data.id)
    .eq('status', 'pending_review')
    .select('*')
    .single()

  if (error || !data) {
    if (error?.message?.includes('0 rows')) {
      return NextResponse.json(
        { error: '承認待ちの会社情報修正が見つかりません' },
        { status: 404 },
      )
    }

    console.error('Admin company profile revision reject failed:', error?.message)
    return NextResponse.json(
      { error: '会社情報修正の差し戻しに失敗しました' },
      { status: 500 },
    )
  }

  return NextResponse.json({
    revision: data,
  })
}
