import { NextRequest, NextResponse } from 'next/server'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { createAdminClient } from '@/lib/supabase/admin'
import { getDocumentSignedUrls } from '@/lib/badges/document-service'

// ── GET /api/admin/badge-applications/[id]/documents ─────────────────────

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params
  const supabase = createAdminClient()

  const { data: application, error } = await supabase
    .from('badge_applications')
    .select('document_urls')
    .eq('id', id)
    .single()

  if (error || !application) {
    return NextResponse.json({ error: 'Application not found' }, { status: 404 })
  }

  const documentUrls = (application.document_urls as string[]) ?? []

  if (documentUrls.length === 0) {
    return NextResponse.json({ documents: [] })
  }

  try {
    const documents = await getDocumentSignedUrls(documentUrls)
    return NextResponse.json({ documents })
  } catch (err) {
    console.error('Failed to generate document signed URLs:', err)
    return NextResponse.json({ error: 'Failed to access documents' }, { status: 500 })
  }
}
