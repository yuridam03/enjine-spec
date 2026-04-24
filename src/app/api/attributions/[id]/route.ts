import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'

import { getCurrentAdmin } from '@/lib/auth/admin-session'
import {
  formatAttributionDetailResponse,
  type AttributionRow,
  type AttributionUserLinkRow,
} from '@/lib/attribution'
import { ADMIN_JWT_COOKIE_NAME } from '@/lib/auth/admin-jwt'
import { isValidPrefixedId } from '@/lib/id'
import { createAdminClient } from '@/lib/supabase/admin'

function isNotFoundError(message?: string): boolean {
  return Boolean(message && (message.includes('no rows') || message.includes('not found')))
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const cookieStore = await cookies()
  const token = cookieStore.get(ADMIN_JWT_COOKIE_NAME)?.value
  if (!token) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { id } = await params
  if (!isValidPrefixedId(id, 'attr')) {
    return NextResponse.json({ error: 'Attribution not found' }, { status: 404 })
  }

  const supabase = createAdminClient()
  const attributionResult = await supabase
    .from('attributions')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (attributionResult.error) {
    if (isNotFoundError(attributionResult.error.message)) {
      return NextResponse.json({ error: 'Attribution not found' }, { status: 404 })
    }

    return NextResponse.json({ error: 'Failed to fetch attribution' }, { status: 500 })
  }

  if (!attributionResult.data) {
    return NextResponse.json({ error: 'Attribution not found' }, { status: 404 })
  }

  const userLinksResult = await supabase
    .from('attribution_user_links')
    .select('*')
    .eq('attribution_id', id)
    .order('linked_at', { ascending: true })
    .returns<AttributionUserLinkRow[]>()

  if (userLinksResult.error) {
    return NextResponse.json({ error: 'Failed to fetch attribution links' }, { status: 500 })
  }

  return NextResponse.json(
    formatAttributionDetailResponse(
      attributionResult.data as AttributionRow,
      (userLinksResult.data ?? []) as AttributionUserLinkRow[]
    )
  )
}
