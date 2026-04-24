import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  CONTENT_LENGTH_SLACK_BYTES,
  MAX_FILE_SIZE,
  STORAGE_BUCKETS,
  buildJobPostingImagePath,
  validateFileSize,
  validateMimeType,
} from '@/lib/supabase/storage'
import { MAX_IMAGES } from '@/lib/job-postings/constants'
import { JOB_POSTING_EDIT_ERROR_CODES } from '@/lib/job-postings/review-transition'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }

  const user = await getCurrentUser()
  const admin = user ? null : await getCurrentAdmin()
  if (!user && !admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (user && !user.phone_verified) {
    return NextResponse.json(
      { error: 'Phone verification required' },
      { status: 403 }
    )
  }

  const { id } = await params
  const supabase = createAdminClient()

  // Fetch job posting and verify ownership
  const { data: jobPosting, error: fetchError } = await supabase
    .from('job_postings')
    .select('company_id, image_urls, status')
    .eq('id', id)
    .single()

  if (fetchError || !jobPosting) {
    return NextResponse.json({ error: 'Job posting not found' }, { status: 404 })
  }

  if (!admin && user?.company_id !== jobPosting.company_id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  if (jobPosting.status === 'published') {
    return NextResponse.json(
      {
        error: '公開中の求人画像はこの画面から変更できません',
        errorCode: JOB_POSTING_EDIT_ERROR_CODES.publishedAssetEditUnsupported,
      },
      { status: 400 },
    )
  }

  // Image count limit check
  if ((jobPosting.image_urls?.length ?? 0) >= MAX_IMAGES) {
    return NextResponse.json(
      { error: `Maximum ${MAX_IMAGES} images allowed` },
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
  if (!validateMimeType(file.type, STORAGE_BUCKETS.JOB_POSTINGS)) {
    return NextResponse.json(
      { error: 'Only JPEG and PNG are allowed' },
      { status: 400 }
    )
  }

  const imageId = crypto.randomUUID()
  const ext = file.type === 'image/png' ? 'png' : 'jpg'
  const path = buildJobPostingImagePath(id, imageId, ext)

  // Storage upload
  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKETS.JOB_POSTINGS)
    .upload(path, file, { contentType: file.type })

  if (uploadError) {
    console.error('Job posting image upload failed:', uploadError)
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 })
  }

  // Public URL
  const { data: urlData } = supabase.storage
    .from(STORAGE_BUCKETS.JOB_POSTINGS)
    .getPublicUrl(path)

  // DB array append via RPC (row lock + limit check)
  const { data: updatedImages, error: rpcError } = await supabase.rpc(
    'append_job_posting_image',
    {
      p_id: id,
      p_url: urlData.publicUrl,
    }
  )

  if (rpcError) {
    console.error('append_job_posting_image RPC failed:', rpcError)
    // Rollback uploaded file
    await supabase.storage.from(STORAGE_BUCKETS.JOB_POSTINGS).remove([path])
    if (rpcError.message?.includes('Maximum')) {
      return NextResponse.json(
        { error: `Maximum ${MAX_IMAGES} images allowed` },
        { status: 400 }
      )
    }
    return NextResponse.json(
      { error: 'Failed to add image' },
      { status: 500 }
    )
  }

  return NextResponse.json(
    { imageUrl: urlData.publicUrl, imageUrls: updatedImages },
    { status: 201 }
  )
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser()
  const admin = user ? null : await getCurrentAdmin()
  if (!user && !admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (user && !user.phone_verified) {
    return NextResponse.json(
      { error: 'Phone verification required' },
      { status: 403 }
    )
  }

  const { id } = await params
  const supabase = createAdminClient()

  // Fetch job posting and verify ownership
  const { data: jobPosting, error: fetchError } = await supabase
    .from('job_postings')
    .select('company_id, image_urls, status')
    .eq('id', id)
    .single()

  if (fetchError || !jobPosting) {
    return NextResponse.json({ error: 'Job posting not found' }, { status: 404 })
  }

  if (!admin && user?.company_id !== jobPosting.company_id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  if (jobPosting.status === 'published') {
    return NextResponse.json(
      {
        error: '公開中の求人画像はこの画面から変更できません',
        errorCode: JOB_POSTING_EDIT_ERROR_CODES.publishedAssetEditUnsupported,
      },
      { status: 400 },
    )
  }

  let body: { url?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  if (!body.url || typeof body.url !== 'string') {
    return NextResponse.json({ error: 'url is required' }, { status: 400 })
  }

  // Remove from DB array via RPC
  const { data: updatedImages, error: rpcError } = await supabase.rpc(
    'remove_job_posting_image',
    {
      p_id: id,
      p_url: body.url,
    }
  )

  if (rpcError) {
    console.error('remove_job_posting_image RPC failed:', rpcError)
    return NextResponse.json(
      { error: 'Failed to remove image' },
      { status: 500 }
    )
  }

  // Try to remove from storage (best effort, don't fail if storage removal fails)
  try {
    // Extract path from URL
    const urlParts = body.url.split(`/${STORAGE_BUCKETS.JOB_POSTINGS}/`)
    if (urlParts.length === 2) {
      await supabase.storage
        .from(STORAGE_BUCKETS.JOB_POSTINGS)
        .remove([urlParts[1]])
    }
  } catch {
    console.error('Storage file removal failed (non-critical)')
  }

  return NextResponse.json({ imageUrls: updatedImages })
}
