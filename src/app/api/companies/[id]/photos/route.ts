import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  CONTENT_LENGTH_SLACK_BYTES,
  MAX_FILE_SIZE,
  STORAGE_BUCKETS,
  buildCompanyPhotoPath,
  validateFileSize,
  validateMimeType,
} from '@/lib/supabase/storage'
import { MAX_COMPANY_PHOTOS } from '@/lib/companies/constants'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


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

  const { id } = await params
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

  // 写真枚数上限チェック（アプリ層の事前チェック）
  const { data: company, error: fetchError } = await supabase
    .from('companies')
    .select('photo_urls')
    .eq('id', id)
    .single()

  if (fetchError || !company) {
    return NextResponse.json({ error: 'Company not found' }, { status: 404 })
  }

  if ((company.photo_urls?.length ?? 0) >= MAX_COMPANY_PHOTOS) {
    return NextResponse.json(
      { error: `Maximum ${MAX_COMPANY_PHOTOS} photos allowed` },
      { status: 400 }
    )
  }

  const contentLength = Number.parseInt(request.headers.get('content-length') ?? '', 10)
  if (
    Number.isFinite(contentLength) &&
    contentLength > 0 &&
    contentLength > MAX_FILE_SIZE + CONTENT_LENGTH_SLACK_BYTES
  ) {
    return NextResponse.json(
      { error: 'File size must be 8MB or less' },
      { status: 413 }
    )
  }

  const formData = await request.formData()
  const file = formData.get('file') as File | null
  if (!file) {
    return NextResponse.json({ error: 'No file provided' }, { status: 400 })
  }

  if (!validateFileSize(file.size)) {
    return NextResponse.json(
      { error: 'File size must be 8MB or less' },
      { status: 400 }
    )
  }
  if (!validateMimeType(file.type, STORAGE_BUCKETS.COMPANIES)) {
    return NextResponse.json(
      { error: 'Only JPEG and PNG are allowed' },
      { status: 400 }
    )
  }

  const photoId = crypto.randomUUID()
  const ext = file.type === 'image/png' ? 'png' : 'jpg'
  const path = buildCompanyPhotoPath(id, photoId, ext)

  // Storage アップロード
  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKETS.COMPANIES)
    .upload(path, file, { contentType: file.type })

  if (uploadError) {
    console.error('Photo upload failed:', uploadError)
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 })
  }

  // 公開 URL 取得
  const { data: urlData } = supabase.storage
    .from(STORAGE_BUCKETS.COMPANIES)
    .getPublicUrl(path)

  // DB 配列に追加（RPC で行ロック + 上限チェック）
  const { data: updatedPhotos, error: rpcError } = await supabase.rpc(
    'append_company_photo',
    {
      p_company_id: id,
      p_photo_url: urlData.publicUrl,
    }
  )

  if (rpcError) {
    console.error('append_company_photo RPC failed:', rpcError)
    // RPC 失敗時にアップロード済みファイルをロールバック
    await supabase.storage.from(STORAGE_BUCKETS.COMPANIES).remove([path])
    if (rpcError.message?.includes('Maximum')) {
      return NextResponse.json(
        { error: `Maximum ${MAX_COMPANY_PHOTOS} photos allowed` },
        { status: 400 }
      )
    }
    return NextResponse.json(
      { error: 'Failed to add photo' },
      { status: 500 }
    )
  }

  return NextResponse.json(
    { photoUrl: urlData.publicUrl, photoUrls: updatedPhotos },
    { status: 201 }
  )
}
