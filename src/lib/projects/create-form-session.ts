import type { ProjectAttachment } from '@/lib/projects/attachments'

export const PROJECT_CREATE_FORM_STORAGE_KEY = 'enjine:v1:project-create-form'

/** Serialized shape of `ProjectForm` create-mode fields (no functions). */
export type ProjectCreateSessionFormData = {
  title: string
  description: string
  requiredJobCategories: string
  requiredHeadcount: string
  location: string
  startDate: string
  endDate: string
  recruitmentDeadline: string
  buildingType: string
  constructionScopeNewOrRenovation?: string
  constructionScopePrivateOrPublic?: string
  paymentSchedule?: string
  compensation: string
  requiredQualifications: string
  requiredExperienceYears: string
}

export type ProjectCreateSessionSnapshot = {
  v: 1
  formData: ProjectCreateSessionFormData
  draftProjectId: string | null
  attachments: ProjectAttachment[]
}

export function loadProjectCreateForm(): ProjectCreateSessionSnapshot | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(PROJECT_CREATE_FORM_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return null
    const o = parsed as Record<string, unknown>
    if (o.v !== 1 || typeof o.formData !== 'object' || o.formData === null) return null
    return {
      v: 1,
      formData: o.formData as ProjectCreateSessionFormData,
      draftProjectId: typeof o.draftProjectId === 'string' ? o.draftProjectId : null,
      attachments: Array.isArray(o.attachments) ? (o.attachments as ProjectAttachment[]) : [],
    }
  } catch {
    return null
  }
}

export function saveProjectCreateForm(snapshot: ProjectCreateSessionSnapshot): void {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.setItem(PROJECT_CREATE_FORM_STORAGE_KEY, JSON.stringify(snapshot))
  } catch {
    /* quota / private mode */
  }
}

export function clearProjectCreateForm(): void {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.removeItem(PROJECT_CREATE_FORM_STORAGE_KEY)
  } catch {
    /* ignore */
  }
}
