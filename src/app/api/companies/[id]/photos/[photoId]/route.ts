import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { STORAGE_BUCKETS } from '@/lib/supabase/storage'
import { extractStoragePath, extractPhotoId as extractPhotoIdFromUrl } from '@/lib/companies/storage-helpers'

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; photoId: string }> }
) {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!user.phone_verified) {
    return NextResponse.json(
      { error: 'Phone verification required' },
      { status: 403 }
    )
  }

  const { id, photoId } = await params
  if (user.company_id !== id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  if (user.role !== 'admin') {
    return NextResponse.json(
      { error: 'Admin role required' },
      { status: 403 }
    )
  }

  const supabase = createAdminClient()

  // photo_urls 配列から該当 URL を検索
  const { data: company } = await supabase
    .from('companies')
    .select('photo_urls')
    .eq('id', id)
    .single()

  const targetUrl = company?.photo_urls?.find(
    (url: string) => extractPhotoIdFromUrl(url) === photoId
  )
  if (!targetUrl) {
    return NextResponse.json({ error: 'Photo not found' }, { status: 404 })
  }

  // Storage から削除
  const storagePath = extractStoragePath(targetUrl)
  if (storagePath) {
    const { error: removeError } = await supabase.storage
      .from(STORAGE_BUCKETS.COMPANIES)
      .remove([storagePath])

    if (removeError) {
      console.error('Photo storage delete failed:', removeError)
      return NextResponse.json(
        { error: 'Failed to delete photo' },
        { status: 500 }
      )
    }
  }

  // DB 配列から削除
  const { data: updatedPhotos, error: rpcError } = await supabase.rpc(
    'remove_company_photo',
    {
      p_company_id: id,
      p_photo_url: targetUrl,
    }
  )

  if (rpcError) {
    console.error('remove_company_photo RPC failed:', rpcError)
    return NextResponse.json(
      { error: 'Failed to remove photo' },
      { status: 500 }
    )
  }

  return NextResponse.json({ photoUrls: updatedPhotos })
}
