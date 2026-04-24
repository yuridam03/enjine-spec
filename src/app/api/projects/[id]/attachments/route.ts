import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId } from '@/lib/id'
import {
  CONTENT_LENGTH_SLACK_BYTES,
  MAX_FILE_SIZE,
  STORAGE_BUCKETS,
  buildProjectAttachmentPath,
  validateFileSize,
  validateMimeType,
} from '@/lib/supabase/storage'
import {
  normalizeProjectAttachments,
  projectAttachmentsToJson,
  type ProjectAttachment,
} from '@/lib/projects/attachments'
import { PROJECT_EDIT_ERROR_CODES } from '@/lib/projects/review-transition'

function getAttachmentKind(contentType: string): ProjectAttachment['kind'] {
  return contentType.startsWith('image/') ? 'image' : 'document'
}

type RouteContext = { params: Promise<{ id: string }> }

export async function POST(request: NextRequest, { params }: RouteContext) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }

  const user = await getCurrentUser()
  const admin = user ? null : await getCurrentAdmin()
  if (!user && !admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (user && !user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  if (user && !user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  const { id } = await params
  if (!isValidPrefixedId(id, 'prj')) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  const supabase = createAdminClient()
  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('company_id, attachments, status')
    .eq('id', id)
    .single()

  if (projectError || !project) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }
  if (!admin && project.company_id !== user?.company_id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  if (project.status === 'published' && !admin) {
    return NextResponse.json(
      {
        error: '公開中の案件添付はこの画面から変更できません',
        errorCode: PROJECT_EDIT_ERROR_CODES.publishedAssetEditUnsupported,
      },
      { status: 400 },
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
    return NextResponse.json({ error: 'File size must be 8MB or less' }, { status: 400 })
  }
  if (!validateMimeType(file.type, STORAGE_BUCKETS.PROJECTS)) {
    return NextResponse.json({ error: 'Only JPEG, PNG, and PDF are allowed' }, { status: 400 })
  }

  const attachmentId = crypto.randomUUID()
  const path = buildProjectAttachmentPath(id, attachmentId, file.name)
  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKETS.PROJECTS)
    .upload(path, file, { contentType: file.type })

  if (uploadError) {
    console.error('Project attachment upload failed:', uploadError)
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 })
  }

  const { data: urlData } = supabase.storage
    .from(STORAGE_BUCKETS.PROJECTS)
    .getPublicUrl(path)

  const currentAttachments = normalizeProjectAttachments(project.attachments)
  const nextAttachment: ProjectAttachment = {
    kind: getAttachmentKind(file.type),
    path,
    fileName: file.name,
    contentType: file.type,
    size: file.size,
    publicUrl: urlData.publicUrl,
  }
  const nextAttachments = [...currentAttachments, nextAttachment]

  const { error: updateError } = await supabase
    .from('projects')
    .update({ attachments: projectAttachmentsToJson(nextAttachments) })
    .eq('id', id)

  if (updateError) {
    console.error('Project attachments update failed:', updateError)
    await supabase.storage.from(STORAGE_BUCKETS.PROJECTS).remove([path])
    return NextResponse.json({ error: 'Failed to save attachment metadata' }, { status: 500 })
  }

  return NextResponse.json(
    { attachment: nextAttachment, attachments: nextAttachments },
    { status: 201 }
  )
}

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  const user = await getCurrentUser()
  const admin = user ? null : await getCurrentAdmin()
  if (!user && !admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (user && !user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  if (user && !user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  const { id } = await params
  if (!isValidPrefixedId(id, 'prj')) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  const supabase = createAdminClient()
  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('company_id, attachments, status')
    .eq('id', id)
    .single()

  if (projectError || !project) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }
  if (!admin && project.company_id !== user?.company_id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  if (project.status === 'published' && !admin) {
    return NextResponse.json(
      {
        error: '公開中の案件添付はこの画面から変更できません',
        errorCode: PROJECT_EDIT_ERROR_CODES.publishedAssetEditUnsupported,
      },
      { status: 400 },
    )
  }

  let body: { path?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  if (!body.path || typeof body.path !== 'string') {
    return NextResponse.json({ error: 'path is required' }, { status: 400 })
  }

  const currentAttachments = normalizeProjectAttachments(project.attachments)
  const nextAttachments = currentAttachments.filter((attachment) => attachment.path !== body.path)
  if (nextAttachments.length === currentAttachments.length) {
    return NextResponse.json({ error: 'Attachment not found' }, { status: 404 })
  }

  const { error: updateError } = await supabase
    .from('projects')
    .update({ attachments: projectAttachmentsToJson(nextAttachments) })
    .eq('id', id)

  if (updateError) {
    console.error('Project attachment delete failed:', updateError)
    return NextResponse.json({ error: 'Failed to remove attachment' }, { status: 500 })
  }

  try {
    await supabase.storage.from(STORAGE_BUCKETS.PROJECTS).remove([body.path])
  } catch {
    console.error('Project attachment storage removal failed (non-critical)')
  }

  return NextResponse.json({ attachments: nextAttachments })
}
