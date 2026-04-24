import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  STORAGE_BUCKETS,
  buildCompanyLogoPath,
  validateFileSize,
  validateMimeType,
} from '@/lib/supabase/storage'
import { extractStoragePath } from '@/lib/companies/storage-helpers'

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

  const supabase = createAdminClient()
  const ext = file.type === 'image/png' ? 'png' : 'jpg'
  const path = buildCompanyLogoPath(id, ext)

  // 既存ロゴが別拡張子の場合、旧ファイルを削除
  const { data: company } = await supabase
    .from('companies')
    .select('logo_url')
    .eq('id', id)
    .single()

  if (company?.logo_url) {
    const oldPath = extractStoragePath(company.logo_url)
    if (oldPath && oldPath !== path) {
      await supabase.storage.from(STORAGE_BUCKETS.COMPANIES).remove([oldPath])
    }
  }

  // アップロード（同パスなら upsert で上書き）
  const buffer = Buffer.from(await file.arrayBuffer())
  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKETS.COMPANIES)
    .upload(path, buffer, { contentType: file.type, upsert: true })

  if (uploadError) {
    console.error('Logo upload failed:', uploadError)
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 })
  }

  // 公開 URL 取得
  const { data: urlData } = supabase.storage
    .from(STORAGE_BUCKETS.COMPANIES)
    .getPublicUrl(path)

  // DB 更新
  const { error: updateError } = await supabase
    .from('companies')
    .update({ logo_url: urlData.publicUrl })
    .eq('id', id)

  if (updateError) {
    console.error('Logo DB update failed:', updateError)
    return NextResponse.json({ error: 'Failed to update logo' }, { status: 500 })
  }

  return NextResponse.json({ logoUrl: urlData.publicUrl })
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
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

  // 現在のロゴ URL を取得
  const { data: company } = await supabase
    .from('companies')
    .select('logo_url')
    .eq('id', id)
    .single()

  if (!company?.logo_url) {
    return NextResponse.json({ error: 'No logo to delete' }, { status: 404 })
  }

  // Storage から削除
  const storagePath = extractStoragePath(company.logo_url)
  if (storagePath) {
    await supabase.storage.from(STORAGE_BUCKETS.COMPANIES).remove([storagePath])
  }

  // DB 更新
  const { error: updateError } = await supabase
    .from('companies')
    .update({ logo_url: null })
    .eq('id', id)

  if (updateError) {
    console.error('Logo DB delete failed:', updateError)
    return NextResponse.json({ error: 'Failed to delete logo' }, { status: 500 })
  }

  return NextResponse.json({ logoUrl: null })
}
