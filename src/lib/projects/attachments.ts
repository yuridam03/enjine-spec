import type { Json } from '@/types/database'

export type ProjectAttachmentKind = 'image' | 'document'

export interface ProjectAttachment {
  kind: ProjectAttachmentKind
  path: string
  fileName: string
  contentType: string
  size: number
  publicUrl: string
}

function isProjectAttachmentKind(value: unknown): value is ProjectAttachmentKind {
  return value === 'image' || value === 'document'
}

export function isProjectAttachment(value: unknown): value is ProjectAttachment {
  if (!value || typeof value !== 'object') return false

  const attachment = value as Record<string, unknown>
  return (
    isProjectAttachmentKind(attachment.kind) &&
    typeof attachment.path === 'string' &&
    typeof attachment.fileName === 'string' &&
    typeof attachment.contentType === 'string' &&
    typeof attachment.size === 'number' &&
    Number.isFinite(attachment.size) &&
    attachment.size >= 0 &&
    typeof attachment.publicUrl === 'string'
  )
}

export function normalizeProjectAttachments(value: unknown): ProjectAttachment[] {
  if (!Array.isArray(value)) return []
  return value.filter(isProjectAttachment)
}

export function projectAttachmentsToJson(attachments: ProjectAttachment[]): Json {
  return attachments.map((attachment) => ({
    kind: attachment.kind,
    path: attachment.path,
    fileName: attachment.fileName,
    contentType: attachment.contentType,
    size: attachment.size,
    publicUrl: attachment.publicUrl,
  }))
}
