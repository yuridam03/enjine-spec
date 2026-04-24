'use client'

import { useState, useCallback, useEffect, useRef, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ProjectAttachmentUpload } from './ProjectAttachmentUpload'
import type { ProjectResponse } from '@/lib/projects/helpers'
import type { ProjectAttachment } from '@/lib/projects/attachments'
import {
  clearProjectCreateForm,
  loadProjectCreateForm,
  saveProjectCreateForm,
} from '@/lib/projects/create-form-session'

interface ProjectFormProps {
  mode: 'create' | 'edit'
  initialData?: ProjectResponse
  onCancel?: () => void
  adminProxyConfig?: {
    companyId: string
    companyName: string
    apiBasePath: string
    detailBasePath: string
    authRedirectPath: string
    /** 全ステータス直編集（`PATCH :apiBasePath/:id/content`） */
    contentEdit?: boolean
    /** 添付 API 用。未指定は `apiBasePath` */
    attachmentApiBasePath?: string
    /** 管理画面の直編集で保存成功したとき */
    onContentSaved?: () => void
  }
}

interface FormData {
  title: string
  description: string
  requiredJobCategories: string
  requiredHeadcount: string
  location: string
  startDate: string
  endDate: string
  recruitmentDeadline: string
  buildingType: string
  constructionScopeNewOrRenovation: string
  constructionScopePrivateOrPublic: string
  paymentSchedule: string
  compensation: string
  requiredQualifications: string
  requiredExperienceYears: string
}

interface FormErrors {
  title?: string
  description?: string
  requiredJobCategories?: string
  requiredHeadcount?: string
  location?: string
  startDate?: string
  endDate?: string
  recruitmentDeadline?: string
  buildingType?: string
  constructionScopeNewOrRenovation?: string
  constructionScopePrivateOrPublic?: string
  paymentSchedule?: string
  compensation?: string
  requiredQualifications?: string
  requiredExperienceYears?: string
}

function parseCommaArray(value: string): string[] {
  if (!value.trim()) return []
  return value
    .split(/[,、]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .filter((s, i, arr) => arr.indexOf(s) === i)
}

export function ProjectForm({
  mode,
  initialData,
  onCancel,
  adminProxyConfig,
}: ProjectFormProps) {
  const router = useRouter()
  const isAdminProxyCreate = mode === 'create' && Boolean(adminProxyConfig)
  const apiBasePath = adminProxyConfig?.apiBasePath ?? '/api/projects'
  const attachmentApiBase = adminProxyConfig?.attachmentApiBasePath ?? apiBasePath
  const detailBasePath = adminProxyConfig?.detailBasePath ?? '/projects'
  const authRedirectPath = adminProxyConfig?.authRedirectPath ?? '/auth/login'
  const isAdminContentEdit = Boolean(adminProxyConfig?.contentEdit) && mode === 'edit'
  const isPublishedEdit =
    mode === 'edit' &&
    initialData?.status === 'published' &&
    !isAdminContentEdit
  const [formData, setFormData] = useState<FormData>({
    title: initialData?.title ?? '',
    description: initialData?.description ?? '',
    requiredJobCategories:
      initialData?.requiredJobCategories?.join('、') ?? '',
    requiredHeadcount:
      initialData && initialData.requiredHeadcount > 0
        ? String(initialData.requiredHeadcount)
        : '',
    location: initialData?.location ?? '',
    startDate:
      initialData?.startDate && initialData.startDate !== '1970-01-01'
        ? initialData.startDate
        : '',
    endDate:
      initialData?.endDate && initialData.endDate !== '1970-01-01'
        ? initialData.endDate
        : '',
    recruitmentDeadline:
      initialData?.recruitmentDeadline && initialData.recruitmentDeadline !== '1970-01-01'
        ? initialData.recruitmentDeadline.slice(0, 10)
        : '',
    buildingType: initialData?.buildingType ?? '',
    constructionScopeNewOrRenovation:
      initialData?.constructionScopeNewOrRenovation ?? '',
    constructionScopePrivateOrPublic:
      initialData?.constructionScopePrivateOrPublic ?? '',
    paymentSchedule: initialData?.paymentSchedule ?? '',
    compensation: initialData?.compensation ?? '',
    requiredQualifications:
      initialData?.requiredQualifications?.join('、') ?? '',
    requiredExperienceYears:
      initialData?.requiredExperienceYears != null
        ? String(initialData.requiredExperienceYears)
        : '',
  })
  const [errors, setErrors] = useState<FormErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [draftProjectId, setDraftProjectId] = useState<string | null>(
    mode === 'edit' ? initialData?.id ?? null : null
  )
  const [attachments, setAttachments] = useState<ProjectAttachment[]>(
    initialData?.attachments ?? []
  )
  const [createSessionHydrated, setCreateSessionHydrated] = useState(
    mode !== 'create' || isAdminProxyCreate,
  )
  const skipNextCreateSessionSave = useRef(false)
  const [isGeneratingProjectTitle, setIsGeneratingProjectTitle] = useState(false)
  const [isGeneratingProjectDescription, setIsGeneratingProjectDescription] = useState(false)
  const [aiTitleNotice, setAiTitleNotice] = useState<string | null>(null)
  const [aiDescriptionNotice, setAiDescriptionNotice] = useState<string | null>(null)
  const [proxyPreviewOpen, setProxyPreviewOpen] = useState(false)
  const [proxyPublishing, setProxyPublishing] = useState(false)
  const [adminProxyInFlight, setAdminProxyInFlight] = useState<'none' | 'draft' | 'confirm'>('none')

  useEffect(() => {
    if (mode !== 'create' || isAdminProxyCreate) {
      setCreateSessionHydrated(true)
      return
    }
    const stored = loadProjectCreateForm()
    if (stored?.v === 1) {
      setFormData((prev) => ({
        ...prev,
        ...stored.formData,
        constructionScopeNewOrRenovation:
          stored.formData.constructionScopeNewOrRenovation ??
          prev.constructionScopeNewOrRenovation,
        constructionScopePrivateOrPublic:
          stored.formData.constructionScopePrivateOrPublic ??
          prev.constructionScopePrivateOrPublic,
        paymentSchedule: stored.formData.paymentSchedule ?? prev.paymentSchedule,
      }))
      if (stored.draftProjectId) {
        setDraftProjectId(stored.draftProjectId)
      }
      setAttachments(stored.attachments ?? [])
    }
    setCreateSessionHydrated(true)
  }, [isAdminProxyCreate, mode])

  useEffect(() => {
    if (mode !== 'create' || isAdminProxyCreate || !createSessionHydrated) {
      return
    }
    if (skipNextCreateSessionSave.current) {
      skipNextCreateSessionSave.current = false
      return
    }
    const t = window.setTimeout(() => {
      saveProjectCreateForm({
        v: 1,
        formData,
        draftProjectId,
        attachments,
      })
    }, 450)
    return () => window.clearTimeout(t)
  }, [attachments, createSessionHydrated, draftProjectId, formData, isAdminProxyCreate, mode])

  const validate = (isSubmit: boolean): boolean => {
    const newErrors: FormErrors = {}

    if (!formData.title.trim()) {
      newErrors.title = '案件名は必須です'
    } else if (formData.title.trim().length > 200) {
      newErrors.title = '案件名は200文字以下で入力してください'
    }

    if (isSubmit) {
      if (!formData.description.trim()) {
        newErrors.description = '作業内容は必須です'
      } else if (formData.description.trim().length > 5000) {
        newErrors.description = '作業内容は5000文字以下で入力してください'
      }

      if (!formData.requiredHeadcount.trim()) {
        newErrors.requiredHeadcount = '必要人数は必須です'
      } else {
        const n = Number.parseInt(formData.requiredHeadcount, 10)
        if (Number.isNaN(n) || n < 1 || n > 999) {
          newErrors.requiredHeadcount = '1〜999の整数を入力してください'
        }
      }

      if (!formData.location.trim()) {
        newErrors.location = '現場住所は必須です'
      } else if (formData.location.trim().length > 500) {
        newErrors.location = '現場住所は500文字以下で入力してください'
      }

      if (!formData.startDate) {
        newErrors.startDate = '作業開始日は必須です'
      }

      if (!formData.endDate) {
        newErrors.endDate = '作業終了日は必須です'
      }

      if (formData.startDate && formData.endDate && formData.endDate < formData.startDate) {
        newErrors.endDate = '終了日は開始日以降を指定してください'
      }

      if (formData.recruitmentDeadline.trim()) {
        const d = formData.recruitmentDeadline.trim()
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) {
          newErrors.recruitmentDeadline = '募集期日は YYYY-MM-DD で入力してください'
        } else {
          const parsed = new Date(`${d}T00:00:00Z`)
          if (isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== d) {
            newErrors.recruitmentDeadline = '募集期日が不正です'
          }
        }
      }

      if (formData.buildingType.trim().length > 200) {
        newErrors.buildingType = '建物種別は200文字以下で入力してください'
      }

      if (formData.paymentSchedule.trim().length > 2000) {
        newErrors.paymentSchedule = '支払いスケジュールは2000文字以下で入力してください'
      }

      if (!formData.compensation.trim()) {
        newErrors.compensation = '報酬条件は必須です'
      } else if (formData.compensation.trim().length > 1000) {
        newErrors.compensation = '報酬条件は1000文字以下で入力してください'
      }

      const jobCategories = parseCommaArray(formData.requiredJobCategories)
      if (jobCategories.length === 0) {
        newErrors.requiredJobCategories = '必要な職種は必須です'
      } else if (jobCategories.length > 20) {
        newErrors.requiredJobCategories = '職種は20件以下で入力してください'
      } else if (jobCategories.some((item) => item.length > 100)) {
        newErrors.requiredJobCategories = '各職種は100文字以下で入力してください'
      }
    } else {
      if (formData.description.trim().length > 5000) {
        newErrors.description = '作業内容は5000文字以下で入力してください'
      }
      if (formData.requiredHeadcount.trim()) {
        const n = Number.parseInt(formData.requiredHeadcount, 10)
        if (Number.isNaN(n) || n < 1 || n > 999) {
          newErrors.requiredHeadcount = '1〜999の整数を入力してください'
        }
      }
      if (formData.location.trim().length > 500) {
        newErrors.location = '現場住所は500文字以下で入力してください'
      }
      if (formData.startDate && formData.endDate && formData.endDate < formData.startDate) {
        newErrors.endDate = '終了日は開始日以降を指定してください'
      }
      if (formData.recruitmentDeadline.trim()) {
        const d = formData.recruitmentDeadline.trim()
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) {
          newErrors.recruitmentDeadline = '募集期日は YYYY-MM-DD で入力してください'
        } else {
          const parsed = new Date(`${d}T00:00:00Z`)
          if (isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== d) {
            newErrors.recruitmentDeadline = '募集期日が不正です'
          }
        }
      }
      if (formData.buildingType.trim().length > 200) {
        newErrors.buildingType = '建物種別は200文字以下で入力してください'
      }
      if (formData.paymentSchedule.trim().length > 2000) {
        newErrors.paymentSchedule = '支払いスケジュールは2000文字以下で入力してください'
      }
      if (formData.compensation.trim().length > 1000) {
        newErrors.compensation = '報酬条件は1000文字以下で入力してください'
      }
    }

    const qualifications = parseCommaArray(formData.requiredQualifications)
    if (qualifications.length > 20) {
      newErrors.requiredQualifications = '資格は20件以下で入力してください'
    } else if (qualifications.some((item) => item.length > 100)) {
      newErrors.requiredQualifications = '各資格は100文字以下で入力してください'
    }

    if (formData.requiredExperienceYears.trim()) {
      const n = Number.parseInt(formData.requiredExperienceYears, 10)
      if (Number.isNaN(n) || n < 0 || n > 99) {
        newErrors.requiredExperienceYears = '0〜99の整数を入力してください'
      }
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleChange = (field: keyof FormData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
    setErrors((prev) => ({ ...prev, [field]: undefined }))
    setServerError(null)
  }

  const buildRequestBody = () => {
    const jobCategories = parseCommaArray(formData.requiredJobCategories)
    const qualifications = parseCommaArray(formData.requiredQualifications)
    const headcount = formData.requiredHeadcount.trim()
      ? Number.parseInt(formData.requiredHeadcount, 10)
      : undefined
    const experienceYears = formData.requiredExperienceYears.trim()
      ? Number.parseInt(formData.requiredExperienceYears, 10)
      : undefined

    const body: Record<string, unknown> = {
      title: formData.title.trim(),
    }

    if (formData.description.trim()) body.description = formData.description.trim()
    if (jobCategories.length > 0) body.requiredJobCategories = jobCategories
    if (headcount !== undefined) body.requiredHeadcount = headcount
    if (formData.location.trim()) body.location = formData.location.trim()
    if (formData.startDate) body.startDate = formData.startDate
    if (formData.endDate) body.endDate = formData.endDate
    if (formData.recruitmentDeadline.trim()) {
      body.recruitmentDeadline = formData.recruitmentDeadline.trim()
    } else if (mode === 'edit' && initialData?.recruitmentDeadline) {
      body.recruitmentDeadline = null
    }
    if (formData.buildingType.trim()) {
      body.buildingType = formData.buildingType.trim()
    } else if (mode === 'edit' && initialData?.buildingType) {
      body.buildingType = null
    }
    if (formData.constructionScopeNewOrRenovation.trim()) {
      body.constructionScopeNewOrRenovation = formData.constructionScopeNewOrRenovation.trim()
    } else if (mode === 'edit' && initialData?.constructionScopeNewOrRenovation) {
      body.constructionScopeNewOrRenovation = null
    }
    if (formData.constructionScopePrivateOrPublic.trim()) {
      body.constructionScopePrivateOrPublic = formData.constructionScopePrivateOrPublic.trim()
    } else if (mode === 'edit' && initialData?.constructionScopePrivateOrPublic) {
      body.constructionScopePrivateOrPublic = null
    }
    if (formData.paymentSchedule.trim()) {
      body.paymentSchedule = formData.paymentSchedule.trim()
    } else if (mode === 'edit' && initialData?.paymentSchedule) {
      body.paymentSchedule = null
    }
    if (formData.compensation.trim()) body.compensation = formData.compensation.trim()
    if (qualifications.length > 0) body.requiredQualifications = qualifications
    if (
      mode === 'edit' &&
      initialData &&
      qualifications.length === 0 &&
      initialData.requiredQualifications.length > 0
    ) {
      body.requiredQualifications = []
    }
    if (experienceYears !== undefined) body.requiredExperienceYears = experienceYears
    if (
      mode === 'edit' &&
      initialData &&
      experienceYears === undefined &&
      initialData.requiredExperienceYears != null
    ) {
      body.requiredExperienceYears = null
    }

    return body
  }

  const parseErrorResponse = useCallback(async (res: Response) => {
    if (res.status === 401) {
      window.location.href = authRedirectPath
      return 'Unauthorized'
    }
    if (res.status === 400 || res.status === 403 || res.status === 409) {
      try {
        const data = await res.json()
        return data.error || 'バリデーションエラーが発生しました'
      } catch {
        return 'エラーが発生しました。再度お試しください'
      }
    }
    if (res.status === 502 || res.status === 503 || res.status === 429) {
      try {
        const data = await res.json()
        return data.error || '要求を処理できませんでした'
      } catch {
        return '要求を処理できませんでした'
      }
    }
    return 'エラーが発生しました。再度お試しください'
  }, [authRedirectPath])

  const buildProjectAiContextBody = useCallback(() => {
    if (!isAdminProxyCreate || !adminProxyConfig) {
      return null
    }
    return {
      companyName: adminProxyConfig.companyName,
      location: formData.location.trim() || undefined,
      requiredJobCategories: formData.requiredJobCategories.trim() || undefined,
      buildingType: formData.buildingType.trim() || undefined,
      compensation: formData.compensation.trim() || undefined,
      startDate: formData.startDate || undefined,
      endDate: formData.endDate || undefined,
    }
  }, [adminProxyConfig, formData, isAdminProxyCreate])

  const canGenerateProjectDescription = useCallback(() => {
    if (!isAdminProxyCreate) return false
    if (formData.title.trim()) return true
    if (formData.requiredJobCategories.trim()) return true
    if (formData.location.trim()) return true
    if (formData.compensation.trim()) return true
    return false
  }, [formData, isAdminProxyCreate])

  const handleGenerateProjectTitleDraft = useCallback(async () => {
    if (!isAdminProxyCreate || !adminProxyConfig) return
    setServerError(null)
    if (formData.title.trim() && !window.confirm('現在の案件名をAI案で置き換えますか？')) {
      return
    }
    setIsGeneratingProjectTitle(true)
    setAiTitleNotice(null)
    try {
      const body = buildProjectAiContextBody()
      if (!body) return
      const res = await fetch('/api/admin/projects/ai/title', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        setServerError(await parseErrorResponse(res))
        return
      }
      const data = (await res.json()) as { title?: string }
      if (data.title) {
        setFormData((p) => ({ ...p, title: data.title ?? p.title }))
        setErrors((prev) => ({ ...prev, title: undefined }))
        setAiTitleNotice('AI案を反映しました。公開前に必ず内容をご確認ください。')
      }
    } catch {
      setServerError('AI案件名案の生成に失敗しました')
    } finally {
      setIsGeneratingProjectTitle(false)
    }
  }, [adminProxyConfig, buildProjectAiContextBody, formData.title, isAdminProxyCreate, parseErrorResponse])

  const handleGenerateProjectDescriptionDraft = useCallback(async () => {
    if (!isAdminProxyCreate || !adminProxyConfig) return
    setServerError(null)
    if (!canGenerateProjectDescription()) {
      setServerError('案件名・職種・所在地・報酬条件のいずれかを入力してから利用してください')
      return
    }
    if (formData.description.trim() && !window.confirm('現在の作業内容をAI案で置き換えますか？')) {
      return
    }
    setIsGeneratingProjectDescription(true)
    setAiDescriptionNotice(null)
    try {
      const res = await fetch('/api/admin/projects/ai/description', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: adminProxyConfig.companyName,
          title: formData.title.trim() || undefined,
          requiredJobCategories: formData.requiredJobCategories.trim() || undefined,
          location: formData.location.trim() || undefined,
          buildingType: formData.buildingType.trim() || undefined,
          compensation: formData.compensation.trim() || undefined,
          startDate: formData.startDate || undefined,
          endDate: formData.endDate || undefined,
          recruitmentDeadline: formData.recruitmentDeadline.trim() || undefined,
          paymentSchedule: formData.paymentSchedule.trim() || undefined,
          requiredQualifications: formData.requiredQualifications.trim() || undefined,
          requiredExperienceYears: formData.requiredExperienceYears.trim() || undefined,
          constructionScopeNewOrRenovation: formData.constructionScopeNewOrRenovation.trim() || undefined,
          constructionScopePrivateOrPublic: formData.constructionScopePrivateOrPublic.trim() || undefined,
        }),
      })
      if (!res.ok) {
        setServerError(await parseErrorResponse(res))
        return
      }
      const data = (await res.json()) as { description?: string }
      if (data.description) {
        setFormData((p) => ({ ...p, description: data.description ?? p.description }))
        setErrors((prev) => ({ ...prev, description: undefined }))
        setAiDescriptionNotice('AI案を反映しました。公開前に必ず内容をご確認ください。')
      }
    } catch {
      setServerError('AI作業内容案の生成に失敗しました')
    } finally {
      setIsGeneratingProjectDescription(false)
    }
  }, [
    adminProxyConfig,
    canGenerateProjectDescription,
    formData,
    isAdminProxyCreate,
    parseErrorResponse,
  ])

  const persistDraft = useCallback(async (): Promise<ProjectResponse | null> => {
    const body = buildRequestBody()

    try {
      let res: Response

      if (mode === 'edit' || draftProjectId) {
        const targetId = mode === 'edit' ? initialData!.id : draftProjectId!
        const patchBody =
          isAdminProxyCreate && mode === 'create'
            ? { ...body, status: 'draft' }
            : body
        const pathSuffix = isAdminContentEdit ? '/content' : ''
        res = await fetch(`${apiBasePath}/${targetId}${pathSuffix}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patchBody),
        })
      } else {
        const createBody = isAdminProxyCreate
          ? { ...body, companyId: adminProxyConfig!.companyId, status: 'draft' }
          : { ...body, status: 'draft' }
        res = await fetch(apiBasePath, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(createBody),
        })
      }

      if (!res.ok) {
        setServerError(await parseErrorResponse(res))
        return null
      }

      const data = await res.json()
      const project = data.project as ProjectResponse
      setDraftProjectId(project.id)
      setAttachments(project.attachments ?? [])
      return project
    } catch {
      setServerError('通信エラーが発生しました')
      return null
    }
  }, [
    adminProxyConfig,
    apiBasePath,
    draftProjectId,
    initialData,
    isAdminContentEdit,
    isAdminProxyCreate,
    mode,
    parseErrorResponse,
  ])

  /** 添付用: フォーム全体のバリデーションが通らなくても、案件名だけで下書き行を作れるようにする */
  const persistMinimalDraftForAttachment = useCallback(async (): Promise<ProjectResponse | null> => {
    const title = formData.title.trim()
    const createBody: Record<string, unknown> = { title, status: 'draft' }
    if (isAdminProxyCreate) {
      createBody.companyId = adminProxyConfig!.companyId
    }
    try {
      const res = await fetch(apiBasePath, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(createBody),
      })
      if (!res.ok) {
        setServerError(await parseErrorResponse(res))
        return null
      }
      const data = await res.json()
      const project = data.project as ProjectResponse
      setDraftProjectId(project.id)
      setAttachments(project.attachments ?? [])
      return project
    } catch {
      setServerError('通信エラーが発生しました')
      return null
    }
  }, [
    adminProxyConfig,
    apiBasePath,
    formData.title,
    isAdminProxyCreate,
    parseErrorResponse,
  ])

  const requestProjectIdForAttachments = useCallback(async (): Promise<string | null> => {
    if (draftProjectId) return draftProjectId
    const title = formData.title.trim()
    if (!title) {
      setErrors((prev) => ({ ...prev, title: '案件名は必須です' }))
      return null
    }
    if (title.length > 200) {
      setErrors((prev) => ({
        ...prev,
        title: '案件名は200文字以下で入力してください',
      }))
      return null
    }
    setServerError(null)
    const project = validate(false)
      ? await persistDraft()
      : await persistMinimalDraftForAttachment()
    return project?.id ?? null
  }, [
    draftProjectId,
    formData.title,
    persistDraft,
    persistMinimalDraftForAttachment,
    validate,
  ])

  const handleDraftSave = useCallback(async () => {
    if (isSubmitting) return
    if (!validate(false)) return

    if (isAdminProxyCreate) {
      setAdminProxyInFlight('draft')
    }
    setIsSubmitting(true)
    setServerError(null)

    try {
      const draft = await persistDraft()
      if (!draft) return

      if (isAdminProxyCreate) {
        return
      }

      if (mode === 'create' && !isAdminProxyCreate) {
        clearProjectCreateForm()
        skipNextCreateSessionSave.current = true
      }
      router.push(`${detailBasePath}/${draft.id}`)
      if (mode === 'edit') {
        router.refresh()
      }
    } finally {
      setIsSubmitting(false)
      if (isAdminProxyCreate) {
        setAdminProxyInFlight('none')
      }
    }
  }, [detailBasePath, isAdminProxyCreate, isSubmitting, mode, persistDraft, router])

  const handleProxyConfirm = useCallback(async () => {
    if (isSubmitting) return
    if (!validate(true)) return

    setAdminProxyInFlight('confirm')
    setIsSubmitting(true)
    setServerError(null)

    try {
      const draft = await persistDraft()
      if (!draft) {
        return
      }
      setProxyPreviewOpen(true)
    } catch {
      setServerError('通信エラーが発生しました')
    } finally {
      setIsSubmitting(false)
      setAdminProxyInFlight('none')
    }
  }, [isSubmitting, persistDraft, validate])

  const handleProxyPublish = useCallback(async () => {
    if (!isAdminProxyCreate || !draftProjectId) {
      return
    }
    setServerError(null)
    setProxyPublishing(true)
    try {
      const res = await fetch(`${apiBasePath}/${draftProjectId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...buildRequestBody(), status: 'published' }),
      })
      if (!res.ok) {
        setServerError(await parseErrorResponse(res))
        return
      }
      if (mode === 'create' && isAdminProxyCreate) {
        clearProjectCreateForm()
        skipNextCreateSessionSave.current = true
      }
      setProxyPreviewOpen(false)
      router.push(`${detailBasePath}/${draftProjectId}`)
    } catch {
      setServerError('通信エラーが発生しました')
    } finally {
      setProxyPublishing(false)
    }
  }, [
    apiBasePath,
    buildRequestBody,
    detailBasePath,
    draftProjectId,
    isAdminProxyCreate,
    mode,
    parseErrorResponse,
    router,
  ])

  const handleReviewSubmit = useCallback(async () => {
    if (isSubmitting) return
    if (!validate(true)) return

    setIsSubmitting(true)
    setServerError(null)

    try {
      const draft = await persistDraft()
      if (!draft) return

      if (isAdminProxyCreate) {
        return
      }

      const submitRes = await fetch(`/api/projects/${draft.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })

      if (!submitRes.ok) {
        const data = await submitRes.json()
        setServerError(data.error || '審査提出に失敗しました')
        return
      }

      if (mode === 'create' && !isAdminProxyCreate) {
        clearProjectCreateForm()
        skipNextCreateSessionSave.current = true
      }
      router.push(`${detailBasePath}/${draft.id}`)
      if (mode === 'edit') {
        router.refresh()
      }
    } catch {
      setServerError('通信エラーが発生しました')
    } finally {
      setIsSubmitting(false)
    }
  }, [apiBasePath, detailBasePath, isAdminProxyCreate, isSubmitting, mode, persistDraft, router])

  const handlePublishedResubmit = useCallback(async () => {
    if (isSubmitting) return
    if (!validate(true)) return

    setIsSubmitting(true)
    setServerError(null)

    try {
      const updated = await persistDraft()
      if (!updated) return

      router.push(`${detailBasePath}/${updated.id}?notice=resubmitted`)
    } finally {
      setIsSubmitting(false)
    }
  }, [detailBasePath, isSubmitting, persistDraft, router])

  const handleAdminContentSave = useCallback(async () => {
    if (isSubmitting) return
    if (!validate(true)) return
    if (!initialData) return

    setIsSubmitting(true)
    setServerError(null)

    try {
      const res = await fetch(`${apiBasePath}/${initialData.id}/content`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildRequestBody()),
      })
      if (!res.ok) {
        setServerError(await parseErrorResponse(res))
        return
      }
      adminProxyConfig?.onContentSaved?.()
      onCancel?.()
      router.refresh()
    } catch {
      setServerError('通信エラーが発生しました')
    } finally {
      setIsSubmitting(false)
    }
  }, [
    adminProxyConfig,
    apiBasePath,
    initialData,
    isSubmitting,
    onCancel,
    parseErrorResponse,
    router,
  ])

  return (
    <div className="space-y-5">
      {serverError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3">
          <p className="text-sm text-red-700">{serverError}</p>
        </div>
      )}

      {isAdminProxyCreate && adminProxyConfig && (
        <div className="space-y-1 rounded-lg border border-stone-200 bg-stone-50 p-4">
          <p className="text-sm font-medium text-stone-900">代理作成対象企業</p>
          <p className="text-sm text-stone-600">{adminProxyConfig.companyName}</p>
          <p className="text-xs text-stone-500">
            下書き保存、または「確認」でプレビューし「公開」で掲載できます。審査中状態での一括作成は行いません。
          </p>
        </div>
      )}

      <TextField
        id="title"
        label="案件名"
        required
        value={formData.title}
        onChange={(value) => handleChange('title', value)}
        error={errors.title}
        maxLength={200}
        placeholder="例: 外壁塗装工事"
        labelAction={
          isAdminProxyCreate ? (
            <button
              type="button"
              onClick={() => {
                void handleGenerateProjectTitleDraft()
              }}
              disabled={isSubmitting || isGeneratingProjectTitle}
              className="shrink-0 rounded-md border border-stone-300 px-2 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isGeneratingProjectTitle ? 'AI生成中...' : 'AIで案件名案を作る'}
            </button>
          ) : undefined
        }
      />
      {isAdminProxyCreate && aiTitleNotice && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p className="text-sm text-amber-800">{aiTitleNotice}</p>
        </div>
      )}

      <TextAreaField
        id="description"
        label="作業内容"
        requiredOnSubmit
        value={formData.description}
        onChange={(value) => handleChange('description', value)}
        error={errors.description}
        maxLength={5000}
        placeholder="作業内容の詳細を記載してください"
        rows={6}
        labelAction={
          isAdminProxyCreate ? (
            <button
              type="button"
              onClick={() => {
                void handleGenerateProjectDescriptionDraft()
              }}
              disabled={
                isSubmitting || isGeneratingProjectDescription || !canGenerateProjectDescription()
              }
              className="shrink-0 rounded-md border border-stone-300 px-2 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isGeneratingProjectDescription ? 'AI生成中...' : 'AIで作業内容案を作る'}
            </button>
          ) : undefined
        }
      />
      {isAdminProxyCreate && !canGenerateProjectDescription() && (
        <p className="text-xs text-stone-500">
          AIで作業内容案を作るには、案件名・職種・所在地・報酬条件のいずれかを入れてください。
        </p>
      )}
      {isAdminProxyCreate && aiDescriptionNotice && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p className="text-sm text-amber-800">{aiDescriptionNotice}</p>
        </div>
      )}

      <TextField
        id="requiredJobCategories"
        label="必要な職種"
        requiredOnSubmit
        value={formData.requiredJobCategories}
        onChange={(value) => handleChange('requiredJobCategories', value)}
        error={errors.requiredJobCategories}
        maxLength={2100}
        placeholder="塗装工、足場工、大工（カンマ区切り）"
        hint="カンマ区切りで入力（最大20件）"
      />

      <NumberField
        id="requiredHeadcount"
        label="必要人数"
        requiredOnSubmit
        value={formData.requiredHeadcount}
        onChange={(value) => handleChange('requiredHeadcount', value)}
        error={errors.requiredHeadcount}
        min={1}
        max={999}
        placeholder="5"
        suffix="名"
        digitsOnly
      />

      <TextField
        id="location"
        label="現場住所"
        requiredOnSubmit
        value={formData.location}
        onChange={(value) => handleChange('location', value)}
        error={errors.location}
        maxLength={500}
        placeholder="東京都新宿区西新宿1-1-1"
      />

      <div className="grid grid-cols-2 gap-3">
        <DateField
          id="startDate"
          label="作業開始日"
          requiredOnSubmit
          value={formData.startDate}
          onChange={(value) => handleChange('startDate', value)}
          error={errors.startDate}
        />
        <DateField
          id="endDate"
          label="作業終了日"
          requiredOnSubmit
          value={formData.endDate}
          onChange={(value) => handleChange('endDate', value)}
          error={errors.endDate}
        />
      </div>

      <DateField
        id="recruitmentDeadline"
        label="募集期日"
        value={formData.recruitmentDeadline}
        onChange={(value) => handleChange('recruitmentDeadline', value)}
        error={errors.recruitmentDeadline}
      />

      <TextField
        id="buildingType"
        label="建物種別"
        value={formData.buildingType}
        onChange={(value) => handleChange('buildingType', value)}
        error={errors.buildingType}
        maxLength={200}
        placeholder="例: 木造2階建て、SRC造"
      />

      <SelectField
        id="constructionScopeNewOrRenovation"
        label="施工工事区分（新築 / 改修）"
        value={formData.constructionScopeNewOrRenovation}
        onChange={(value) => handleChange('constructionScopeNewOrRenovation', value)}
        error={errors.constructionScopeNewOrRenovation}
        options={[
          { value: '', label: '未選択' },
          { value: 'new_building', label: '新築' },
          { value: 'renovation', label: '改修' },
        ]}
      />

      <SelectField
        id="constructionScopePrivateOrPublic"
        label="施工工事区分（民間 / 公共）"
        value={formData.constructionScopePrivateOrPublic}
        onChange={(value) => handleChange('constructionScopePrivateOrPublic', value)}
        error={errors.constructionScopePrivateOrPublic}
        options={[
          { value: '', label: '未選択' },
          { value: 'private', label: '民間' },
          { value: 'public', label: '公共' },
        ]}
      />

      <TextAreaField
        id="paymentSchedule"
        label="支払いスケジュール"
        value={formData.paymentSchedule}
        onChange={(value) => handleChange('paymentSchedule', value)}
        error={errors.paymentSchedule}
        maxLength={2000}
        placeholder="例: 月末締め翌月25日払い"
        rows={3}
      />

      <TextAreaField
        id="compensation"
        label="報酬条件"
        requiredOnSubmit
        value={formData.compensation}
        onChange={(value) => handleChange('compensation', value)}
        error={errors.compensation}
        maxLength={1000}
        placeholder="日給18,000円〜25,000円（経験による）"
        rows={3}
      />

      <TextField
        id="requiredQualifications"
        label="必要な資格"
        value={formData.requiredQualifications}
        onChange={(value) => handleChange('requiredQualifications', value)}
        error={errors.requiredQualifications}
        maxLength={2100}
        placeholder="足場の組立て等作業主任者（カンマ区切り）"
        hint="カンマ区切りで入力（任意、最大20件）"
      />

      <NumberField
        id="requiredExperienceYears"
        label="経験年数"
        value={formData.requiredExperienceYears}
        onChange={(value) => handleChange('requiredExperienceYears', value)}
        error={errors.requiredExperienceYears}
        min={0}
        max={99}
        placeholder="3"
        suffix="年以上"
        digitsOnly
      />

      {isPublishedEdit ? (
        <div className="space-y-2 rounded-lg border border-stone-200 bg-stone-50 p-4">
          <p className="text-sm text-stone-700">
            公開中の案件添付は、この再審査フローでは変更できません。
          </p>
          <p className="text-xs text-stone-500">
            本文を保存すると案件は審査中に戻り、既存の添付はそのまま保持されます。
          </p>
        </div>
      ) : (
        <ProjectAttachmentUpload
          projectId={mode === 'edit' ? initialData!.id : draftProjectId}
          initialAttachments={attachments}
          apiBasePath={attachmentApiBase}
          authRedirectPath={authRedirectPath}
          onRequestProjectId={mode === 'create' ? requestProjectIdForAttachments : undefined}
          onAttachmentsChange={(nextAttachments) => {
            setAttachments(nextAttachments)
            setServerError(null)
          }}
        />
      )}

      <div className="flex flex-col gap-3 pt-2 sm:flex-row">
        {isAdminProxyCreate ? (
          <>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                disabled={isSubmitting || proxyPublishing}
                className="flex-1 rounded-lg border border-stone-300 px-4 py-3 text-base font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
              >
                キャンセル
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                void handleDraftSave()
              }}
              disabled={isSubmitting || proxyPublishing}
              className="flex-1 rounded-lg border border-stone-300 px-4 py-3 text-base font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
            >
              {adminProxyInFlight === 'draft' ? '保存中...' : '下書き保存'}
            </button>
            <button
              type="button"
              onClick={() => {
                void handleProxyConfirm()
              }}
              disabled={isSubmitting || proxyPublishing}
              className="flex-1 rounded-lg border border-stone-300 bg-white px-4 py-3 text-base font-medium text-stone-900 ring-1 ring-stone-300 hover:bg-stone-50 disabled:opacity-50"
            >
              {adminProxyInFlight === 'confirm' ? '処理中...' : '確認'}
            </button>
          </>
        ) : (
          <>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                disabled={isSubmitting}
                className="flex-1 rounded-lg border border-stone-300 px-4 py-3 text-base font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
              >
                キャンセル
              </button>
            )}
            {isAdminContentEdit ? (
              <button
                type="button"
                onClick={() => {
                  void handleAdminContentSave()
                }}
                disabled={isSubmitting}
                className="flex-1 rounded-lg bg-brand-primary px-4 py-3 text-base font-medium text-white hover:bg-brand-primary-hover disabled:bg-brand-primary/50"
              >
                {isSubmitting ? '保存中...' : '保存'}
              </button>
            ) : isPublishedEdit ? (
              <button
                type="button"
                onClick={() => {
                  void handlePublishedResubmit()
                }}
                disabled={isSubmitting}
                className="flex-1 rounded-lg bg-brand-primary px-4 py-3 text-base font-medium text-white hover:bg-brand-primary-hover disabled:bg-brand-primary/50"
              >
                {isSubmitting ? '保存中...' : '保存して再審査へ'}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    void handleDraftSave()
                  }}
                  disabled={isSubmitting}
                  className="flex-1 rounded-lg border border-stone-300 px-4 py-3 text-base font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
                >
                  {isSubmitting ? '保存中...' : '下書き保存'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleReviewSubmit()
                  }}
                  disabled={isSubmitting}
                  className="flex-1 rounded-lg bg-brand-primary px-4 py-3 text-base font-medium text-white hover:bg-brand-primary-hover disabled:bg-brand-primary/50"
                >
                  {isSubmitting ? '送信中...' : '審査に提出'}
                </button>
              </>
            )}
          </>
        )}
      </div>

      {!isPublishedEdit && !isAdminContentEdit && !isAdminProxyCreate && (
        <p className="text-xs text-stone-500">
          * 審査提出時に必須
        </p>
      )}

      {isAdminProxyCreate && adminProxyConfig && proxyPreviewOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-brand-primary/50 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal
          aria-labelledby="admin-proxy-preview-title"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
            <div className="sticky top-0 border-b border-stone-200 bg-white px-4 py-3 sm:px-6">
              <h2 id="admin-proxy-preview-title" className="font-serif text-lg font-semibold text-stone-900">
                公開前の確認
              </h2>
              <p className="mt-1 text-sm text-stone-600">以下の内容で公開します。下書きは `/admin/projects` から引き続き編集できます。</p>
            </div>
            <div className="space-y-4 px-4 py-4 sm:px-6">
              <div>
                <h3 className="text-sm font-medium text-stone-700">企業</h3>
                <p className="text-sm text-stone-900">{adminProxyConfig.companyName}</p>
              </div>
              <div>
                <h3 className="text-sm font-medium text-stone-700">案件名</h3>
                <p className="text-sm text-stone-900 break-words">{formData.title.trim() || '—'}</p>
              </div>
              <div>
                <h3 className="text-sm font-medium text-stone-700">作業内容</h3>
                <p className="whitespace-pre-wrap text-sm text-stone-800">{formData.description.trim() || '—'}</p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <PreviewRow k="職種" v={formData.requiredJobCategories.trim() || '—'} />
                <PreviewRow k="必要人数" v={formData.requiredHeadcount ? `${formData.requiredHeadcount}人` : '—'} />
                <PreviewRow k="現場住所" v={formData.location.trim() || '—'} />
                <PreviewRow k="作業期間" v={formData.startDate && formData.endDate ? `${formData.startDate} 〜 ${formData.endDate}` : '—'} />
                <PreviewRow k="報酬条件" v={formData.compensation.trim() || '—'} />
                <PreviewRow
                  k="募集期日"
                  v={formData.recruitmentDeadline.trim() || '—'}
                />
              </div>
              {attachments.length > 0 && (
                <div>
                  <h3 className="text-sm font-medium text-stone-700">添付</h3>
                  <ul className="mt-1 list-inside list-disc text-sm text-stone-800">
                    {attachments.map((a) => (
                      <li key={a.path}>{a.fileName}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <div className="flex flex-col gap-2 border-t border-stone-200 bg-stone-50 p-4 sm:flex-row sm:justify-end sm:px-6">
              <button
                type="button"
                onClick={() => setProxyPreviewOpen(false)}
                disabled={proxyPublishing}
                className="w-full min-h-11 rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-800 hover:bg-white disabled:opacity-50 sm:w-auto"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleProxyPublish()
                }}
                disabled={proxyPublishing}
                className="w-full min-h-11 rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50 sm:w-auto"
              >
                {proxyPublishing ? '公開中...' : '公開'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function PreviewRow({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <p className="text-xs text-stone-500">{k}</p>
      <p className="text-sm text-stone-900 break-words">{v}</p>
    </div>
  )
}

function SelectField({
  id,
  label,
  value,
  onChange,
  error,
  options,
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  error?: string
  options: { value: string; label: string }[]
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-stone-700">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full rounded-md border px-4 py-3 text-base focus:outline-none focus:ring-1 ${
          error
            ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
            : 'border-stone-300 focus:border-brand-primary focus:ring-brand-primary'
        }`}
      >
        {options.map((opt) => (
          <option key={opt.value || '__empty'} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  )
}

function TextField({
  id,
  label,
  required,
  requiredOnSubmit,
  value,
  onChange,
  error,
  maxLength,
  placeholder,
  hint,
  labelAction,
}: {
  id: string
  label: string
  required?: boolean
  requiredOnSubmit?: boolean
  value: string
  onChange: (v: string) => void
  error?: string
  maxLength: number
  placeholder?: string
  hint?: string
  labelAction?: ReactNode
}) {
  return (
    <div>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-stone-700">
          {label}
          {required && <span className="text-red-600"> *</span>}
          {requiredOnSubmit && <span className="text-red-600"> *</span>}
        </label>
        {labelAction}
      </div>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={maxLength}
        placeholder={placeholder}
        className={`w-full rounded-md border px-4 py-3 text-base focus:outline-none focus:ring-1 ${
          error
            ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
            : 'border-stone-300 focus:border-brand-primary focus:ring-brand-primary'
        }`}
      />
      {hint && !error && <p className="mt-1 text-xs text-stone-500">{hint}</p>}
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  )
}

function TextAreaField({
  id,
  label,
  requiredOnSubmit,
  value,
  onChange,
  error,
  maxLength,
  placeholder,
  rows,
  labelAction,
}: {
  id: string
  label: string
  requiredOnSubmit?: boolean
  value: string
  onChange: (v: string) => void
  error?: string
  maxLength: number
  placeholder?: string
  rows?: number
  labelAction?: ReactNode
}) {
  return (
    <div>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-stone-700">
          {label}
          {requiredOnSubmit && <span className="text-red-600"> *</span>}
        </label>
        {labelAction}
      </div>
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={maxLength}
        placeholder={placeholder}
        rows={rows ?? 4}
        className={`w-full rounded-md border px-4 py-3 text-base focus:outline-none focus:ring-1 ${
          error
            ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
            : 'border-stone-300 focus:border-brand-primary focus:ring-brand-primary'
        }`}
      />
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  )
}

function NumberField({
  id,
  label,
  requiredOnSubmit,
  value,
  onChange,
  error,
  min,
  max,
  placeholder,
  suffix,
  digitsOnly,
}: {
  id: string
  label: string
  requiredOnSubmit?: boolean
  value: string
  onChange: (v: string) => void
  error?: string
  min: number
  max?: number
  placeholder?: string
  suffix?: string
  /** 数字以外を入力できないようにする（type=number の e や小数点混入を防ぐ） */
  digitsOnly?: boolean
}) {
  const maxDigits = digitsOnly && max !== undefined ? String(max).length : undefined

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-stone-700">
        {label}
        {requiredOnSubmit && <span className="text-red-600"> *</span>}
      </label>
      <div className="relative">
        <input
          id={id}
          type={digitsOnly ? 'text' : 'number'}
          inputMode="numeric"
          autoComplete="off"
          {...(digitsOnly
            ? {
                maxLength: maxDigits,
                pattern: '[0-9]*',
              }
            : {
                min,
                max,
              })}
          value={value}
          onChange={(e) => {
            const raw = e.target.value
            if (digitsOnly) {
              let next = raw.replace(/\D/g, '')
              if (maxDigits != null && next.length > maxDigits) {
                next = next.slice(0, maxDigits)
              }
              onChange(next)
              return
            }
            onChange(raw)
          }}
          placeholder={placeholder}
          className={`w-full rounded-md border px-4 py-3 text-base focus:outline-none focus:ring-1 ${
            suffix ? 'pr-16' : ''
          } ${
            error
              ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
              : 'border-stone-300 focus:border-brand-primary focus:ring-brand-primary'
          }`}
        />
        {suffix && (
          <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm text-stone-500">
            {suffix}
          </span>
        )}
      </div>
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  )
}

function DateField({
  id,
  label,
  requiredOnSubmit,
  value,
  onChange,
  error,
}: {
  id: string
  label: string
  requiredOnSubmit?: boolean
  value: string
  onChange: (v: string) => void
  error?: string
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-stone-700">
        {label}
        {requiredOnSubmit && <span className="text-red-600"> *</span>}
      </label>
      <input
        id={id}
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full rounded-md border px-4 py-3 text-base focus:outline-none focus:ring-1 ${
          error
            ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
            : 'border-stone-300 focus:border-brand-primary focus:ring-brand-primary'
        }`}
      />
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  )
}
