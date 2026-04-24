import { NextRequest, NextResponse } from 'next/server'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { adminRouteIdSchema } from '@/lib/validations/admin'
import { parseJsonBody, parseRouteParams } from '@/lib/validations/common'
import { createAdminClient } from '@/lib/supabase/admin'
import { z } from 'zod'

const approveBodySchema = z.object({
  reviewSnapshotVersion: z.string().min(1).max(200),
})

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsedBody = await parseJsonBody(request, approveBodySchema)
  if (!parsedBody.success) {
    return NextResponse.json({ error: parsedBody.error }, { status: 400 })
  }

  const parsedParams = parseRouteParams(await params, adminRouteIdSchema('id', 'cpr'))
  if (!parsedParams.success) {
    return NextResponse.json({ error: 'Revision not found' }, { status: 404 })
  }

  const supabase = createAdminClient()
  const { data, error } = await (supabase as unknown as {
    rpc: (
      fn: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: unknown[] | null; error: { message?: string } | null }>
  }).rpc('approve_company_profile_revision', {
    p_revision_id: parsedParams.data.id,
    p_admin_user_id: admin.admin_id,
    p_review_snapshot_version: parsedBody.data.reviewSnapshotVersion,
  })

  if (error) {
    if (
      error.message?.includes('stale_review') ||
      error.message?.includes('company_drift')
    ) {
      return NextResponse.json(
        { error: 'この変更申請は最新状態ではありません。再読み込みしてください' },
        { status: 409 },
      )
    }

    if (
      error.message?.includes('not_found') ||
      error.message?.includes('not_pending')
    ) {
      return NextResponse.json(
        { error: '承認待ちの会社情報修正が見つかりません' },
        { status: 404 },
      )
    }

    console.error('Admin company profile revision approve failed:', error.message)
    return NextResponse.json(
      { error: '会社情報修正の承認に失敗しました' },
      { status: 500 },
    )
  }

  const approved = Array.isArray(data) ? data[0] : data

  return NextResponse.json({
    revision: approved,
  })
}
