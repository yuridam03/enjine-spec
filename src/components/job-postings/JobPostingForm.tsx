'use client'

import { useState, useCallback, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { JobPostingImageUpload } from './JobPostingImageUpload'
import type { JobPostingResponse } from '@/lib/job-postings/helpers'
import { JOB_TYPES } from '@/lib/job-postings/constants'
import {
  resolveStructuredSalaryValue,
  SALARY_TYPES,
  requiresSalaryAmounts,
  validateStructuredSalaryInput,
} from '@/lib/job-postings/salary'

interface JobPostingFormProps {
  mode: 'create' | 'edit'
  initialData?: JobPostingResponse
  onCancel?: () => void
  enableAiDescriptionDraft?: boolean
  companyBusinessSummary?: string
  adminProxyConfig?: {
    companyId: string
    companyName: string
    apiBasePath: string
    detailBasePath: string
    authRedirectPath: string
  }
}

const JOB_TYPE_OPTIONS = [
  { value: 'full_time', label: '正社員' },
  { value: 'contract', label: '契約社員' },
  { value: 'dispatch', label: '派遣社員' },
  { value: 'part_time', label: 'パート・アルバイト' },
  { value: 'freelance', label: '業務委託' },
] as const

const PREFECTURES = [
  '北海道', '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県',
  '茨城県', '栃木県', '群馬県', '埼玉県', '千葉県', '東京都', '神奈川県',
  '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県', '岐阜県',
  '静岡県', '愛知県', '三重県', '滋賀県', '京都府', '大阪府', '兵庫県',
  '奈良県', '和歌山県', '鳥取県', '島根県', '岡山県', '広島県', '山口県',
  '徳島県', '香川県', '愛媛県', '高知県', '福岡県', '佐賀県', '長崎県',
  '熊本県', '大分県', '宮崎県', '鹿児島県', '沖縄県',
] as const

interface FormData {
  title: string
  description: string
  state: string
  city: string
  station: string
  salaryType: string
  salaryMinAmount: string
  salaryMaxAmount: string
  jobType: string
  benefits: string
  insurance: string
  preventSmoke: string
  workingHours: string
  holiday: string
  contractPeriod: string
  requirements: string
  headcount: string
  education: string
  trialPeriod: string
  businessContents: string
  jobInformation: string
}

type FormErrors = Partial<Record<keyof FormData | 'imageUrls', string>>

function parseOptionalInteger(value: string): number | undefined {
  if (!value.trim()) return undefined
  const parsed = Number.parseInt(value, 10)
  return Number.isNaN(parsed) ? undefined : parsed
}

function getSalaryFieldError(error: string): keyof FormErrors {
  if (error.includes('salaryType')) return 'salaryType'
  if (error.includes('salaryMaxAmount')) return 'salaryMaxAmount'
  return 'salaryMinAmount'
}

const ADMIN_PROXY_STATUS_OPTIONS = [
  { value: 'draft', label: '下書き' },
  { value: 'under_review', label: '審査中で作成' },
  { value: 'published', label: '公開して作成' },
] as const

type AdminProxyStatus = (typeof ADMIN_PROXY_STATUS_OPTIONS)[number]['value']

function getAdminJobPostingPrimaryActionLabel(status: AdminProxyStatus): string {
  switch (status) {
    case 'draft':
      return '下書きで作成'
    case 'published':
      return '公開して作成'
    default:
      return '審査中で作成'
  }
}

export function JobPostingForm({
  mode,
  initialData,
  onCancel,
  enableAiDescriptionDraft = false,
  companyBusinessSummary,
  adminProxyConfig,
}: JobPostingFormProps) {
  const router = useRouter()
  const isAdminProxyCreate = mode === 'create' && Boolean(adminProxyConfig)
  const apiBasePath = adminProxyConfig?.apiBasePath ?? '/api/job-postings'
  const detailBasePath = adminProxyConfig?.detailBasePath ?? '/job-postings'
  const authRedirectPath = adminProxyConfig?.authRedirectPath ?? '/auth/login'
  const isPublishedEdit = mode === 'edit' && initialData?.status === 'published'
  const initialStructuredSalary = initialData
    ? resolveStructuredSalaryValue({
        salary: initialData.salary,
        salaryType: initialData.salaryType,
        salaryMinAmount: initialData.salaryMinAmount,
        salaryMaxAmount: initialData.salaryMaxAmount,
      })
    : null
  const defaultBusinessContents =
    mode === 'create' && !initialData?.businessContents
      ? companyBusinessSummary ?? ''
      : initialData?.businessContents ?? ''
  const [formData, setFormData] = useState<FormData>({
    title: initialData?.title ?? '',
    description: initialData?.description ?? '',
    state: initialData?.state ?? '',
    city: initialData?.city ?? '',
    station: initialData?.station ?? '',
    salaryType: initialStructuredSalary?.salaryType ?? '',
    salaryMinAmount:
      initialStructuredSalary?.salaryMinAmount != null
        ? String(initialStructuredSalary.salaryMinAmount)
        : '',
    salaryMaxAmount:
      initialStructuredSalary?.salaryMaxAmount != null
        ? String(initialStructuredSalary.salaryMaxAmount)
        : '',
    jobType: initialData?.jobType ?? '',
    benefits: initialData?.benefits ?? '',
    insurance: initialData?.insurance ?? '',
    preventSmoke: initialData?.preventSmoke ?? '',
    workingHours: initialData?.workingHours ?? '',
    holiday: initialData?.holiday ?? '',
    contractPeriod: initialData?.contractPeriod ?? '',
    requirements: initialData?.requirements ?? '',
    headcount: initialData?.headcount != null ? String(initialData.headcount) : '',
    education: initialData?.education ?? '',
    trialPeriod: initialData?.trialPeriod ?? '',
    businessContents: defaultBusinessContents,
    jobInformation: initialData?.jobInformation ?? '',
  })
  const [errors, setErrors] = useState<FormErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isGeneratingTitle, setIsGeneratingTitle] = useState(false)
  const [isGeneratingDescription, setIsGeneratingDescription] = useState(false)
  const [titleDraftNotice, setTitleDraftNotice] = useState<string | null>(null)
  const [descriptionDraftNotice, setDescriptionDraftNotice] = useState<string | null>(null)
  const [draftJobPostingId, setDraftJobPostingId] = useState<string | null>(
    mode === 'edit' ? initialData?.id ?? null : null
  )
  const [imageUrls, setImageUrls] = useState<string[]>(initialData?.imageUrls ?? [])
  const [adminTargetStatus, setAdminTargetStatus] = useState<AdminProxyStatus>('under_review')

  const salaryRequiresAmounts =
    formData.salaryType !== '' && requiresSalaryAmounts(formData.salaryType as typeof SALARY_TYPES[number]['value'])
  const legacySalaryNote =
    !initialStructuredSalary && initialData?.salary
      ? initialData.salary
      : null
  const canReapplyCompanyBusinessSummary = mode === 'create' && Boolean(companyBusinessSummary)
  const canGenerateTitleDraft =
    Boolean(formData.jobType.trim()) ||
    Boolean(formData.description.trim()) ||
    Boolean(formData.businessContents.trim()) ||
    Boolean(formData.jobInformation.trim())

  const validate = (isSubmit: boolean): boolean => {
    const newErrors: FormErrors = {}

    if (!formData.title.trim()) {
      newErrors.title = '募集職種は必須です'
    } else if (formData.title.trim().length > 200) {
      newErrors.title = '200文字以下で入力してください'
    }

    if (isSubmit) {
      if (!formData.description.trim()) newErrors.description = '仕事内容は必須です'
      if (!formData.state.trim()) newErrors.state = '都道府県は必須です'
      if (!formData.city.trim()) newErrors.city = '市区町村は必須です'
      if (!formData.jobType) newErrors.jobType = '雇用形態は必須です'
      if (!formData.benefits.trim()) newErrors.benefits = '福利厚生は必須です'
      if (!formData.insurance.trim()) newErrors.insurance = '加入保険は必須です'
      if (!formData.preventSmoke.trim()) newErrors.preventSmoke = '受動喫煙防止措置は必須です'
      if (!formData.workingHours.trim()) newErrors.workingHours = '勤務時間は必須です'
      if (!formData.holiday.trim()) newErrors.holiday = '休日は必須です'
      if (!formData.contractPeriod.trim()) newErrors.contractPeriod = '契約期間は必須です'
    }

    if (formData.description.length > 5000) {
      newErrors.description = '5000文字以下で入力してください'
    }

    if (formData.headcount.trim()) {
      const headcount = Number.parseInt(formData.headcount, 10)
      if (Number.isNaN(headcount) || headcount < 1 || headcount > 999) {
        newErrors.headcount = '1〜999の整数を入力してください'
      }
    }

    const hasAnySalaryInput =
      formData.salaryType !== '' ||
      formData.salaryMinAmount.trim() !== '' ||
      formData.salaryMaxAmount.trim() !== ''

    if (isSubmit || hasAnySalaryInput) {
      const salary = validateStructuredSalaryInput(
        {
          salaryType: formData.salaryType || undefined,
          salaryMinAmount: parseOptionalInteger(formData.salaryMinAmount),
          salaryMaxAmount: parseOptionalInteger(formData.salaryMaxAmount),
        },
        isSubmit
      )

      if ('error' in salary) {
        newErrors[getSalaryFieldError(salary.error)] =
          salary.error === 'salaryType is required'
            ? '給与形態は必須です'
            : salary.error === 'salaryMinAmount is required'
              ? '下限金額は必須です'
              : salary.error === 'salaryMaxAmount must be greater than or equal to salaryMinAmount'
                ? '上限金額は下限金額以上で入力してください'
                : salary.error.includes('must be null')
                  ? '出来高・応相談では金額を入力できません'
                  : '給与情報を確認してください'
      }
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleChange = (field: keyof FormData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
    setErrors((prev) => ({ ...prev, [field]: undefined }))
    setServerError(null)
    if (field === 'title') {
      setTitleDraftNotice(null)
    }
    if (field === 'description') {
      setDescriptionDraftNotice(null)
    }
  }

  const handleSalaryTypeChange = (value: string) => {
    setFormData((prev) => ({
      ...prev,
      salaryType: value,
      salaryMinAmount:
        value && requiresSalaryAmounts(value as typeof SALARY_TYPES[number]['value'])
          ? prev.salaryMinAmount
          : '',
      salaryMaxAmount:
        value && requiresSalaryAmounts(value as typeof SALARY_TYPES[number]['value'])
          ? prev.salaryMaxAmount
          : '',
    }))
    setErrors((prev) => ({
      ...prev,
      salaryType: undefined,
      salaryMinAmount: undefined,
      salaryMaxAmount: undefined,
      imageUrls: undefined,
    }))
    setServerError(null)
  }

  const handleReapplyCompanyBusinessSummary = useCallback(() => {
    if (!companyBusinessSummary) return
    setFormData((prev) => ({
      ...prev,
      businessContents: companyBusinessSummary,
    }))
    setErrors((prev) => ({ ...prev, businessContents: undefined }))
    setServerError(null)
  }, [companyBusinessSummary])

  const buildRequestBody = () => {
    const body: Record<string, unknown> = {
      title: formData.title.trim(),
    }

    if (formData.description.trim()) body.description = formData.description.trim()
    if (formData.state.trim()) body.state = formData.state.trim()
    if (formData.city.trim()) body.city = formData.city.trim()
    if (formData.station.trim()) body.station = formData.station.trim()
    if (mode === 'edit' && initialData?.station && !formData.station.trim()) {
      body.station = null
    }
    if (formData.jobType && (JOB_TYPES as readonly string[]).includes(formData.jobType)) {
      body.jobType = formData.jobType
    }
    if (formData.salaryType) {
      body.salaryType = formData.salaryType
      if (salaryRequiresAmounts) {
        body.salaryMinAmount = parseOptionalInteger(formData.salaryMinAmount) ?? null
        body.salaryMaxAmount = parseOptionalInteger(formData.salaryMaxAmount) ?? null
      } else {
        body.salaryMinAmount = null
        body.salaryMaxAmount = null
      }
    }
    if (formData.benefits.trim()) body.benefits = formData.benefits.trim()
    if (formData.insurance.trim()) body.insurance = formData.insurance.trim()
    if (formData.preventSmoke.trim()) body.preventSmoke = formData.preventSmoke.trim()
    if (formData.workingHours.trim()) body.workingHours = formData.workingHours.trim()
    if (formData.holiday.trim()) body.holiday = formData.holiday.trim()
    if (formData.contractPeriod.trim()) body.contractPeriod = formData.contractPeriod.trim()
    if (formData.requirements.trim()) body.requirements = formData.requirements.trim()
    if (mode === 'edit' && initialData?.requirements && !formData.requirements.trim()) {
      body.requirements = null
    }
    if (formData.headcount.trim()) body.headcount = Number.parseInt(formData.headcount, 10)
    if (mode === 'edit' && initialData?.headcount != null && !formData.headcount.trim()) {
      body.headcount = null
    }
    if (formData.education.trim()) body.education = formData.education.trim()
    if (mode === 'edit' && initialData?.education && !formData.education.trim()) {
      body.education = null
    }
    if (formData.trialPeriod.trim()) body.trialPeriod = formData.trialPeriod.trim()
    if (mode === 'edit' && initialData?.trialPeriod && !formData.trialPeriod.trim()) {
      body.trialPeriod = null
    }
    if (formData.businessContents.trim()) body.businessContents = formData.businessContents.trim()
    if (mode === 'edit' && initialData?.businessContents && !formData.businessContents.trim()) {
      body.businessContents = null
    }
    if (formData.jobInformation.trim()) body.jobInformation = formData.jobInformation.trim()
    if (mode === 'edit' && initialData?.jobInformation && !formData.jobInformation.trim()) {
      body.jobInformation = null
    }

    return body
  }

  const parseErrorResponse = useCallback(async (res: Response) => {
    if (res.status === 401) {
      window.location.href = authRedirectPath
      return 'Unauthorized'
    }

    if (
      res.status === 400 ||
      res.status === 403 ||
      res.status === 409 ||
      res.status === 429 ||
      res.status === 502 ||
      res.status === 503
    ) {
      try {
        const data = await res.json()
        return data.error || 'バリデーションエラーが発生しました'
      } catch {
        return 'エラーが発生しました。再度お試しください'
      }
    }

    return 'エラーが発生しました。再度お試しください'
  }, [authRedirectPath])

  const persistDraft = useCallback(async (): Promise<JobPostingResponse | null> => {
    const body = buildRequestBody()

    try {
      let res: Response

      if (mode === 'edit' || draftJobPostingId) {
        const targetId = mode === 'edit' ? initialData!.id : draftJobPostingId!
        const patchBody =
          isAdminProxyCreate && mode === 'create'
            ? { ...body, status: 'draft' }
            : body
        res = await fetch(`${apiBasePath}/${targetId}`, {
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
      const jobPosting = data.jobPosting as JobPostingResponse
      setDraftJobPostingId(jobPosting.id)
      setImageUrls(jobPosting.imageUrls ?? [])
      return jobPosting
    } catch {
      setServerError('通信エラーが発生しました')
      return null
    }
  }, [
    adminProxyConfig,
    apiBasePath,
    draftJobPostingId,
    initialData,
    isAdminProxyCreate,
    mode,
    parseErrorResponse,
    salaryRequiresAmounts,
  ])

  const ensureDraftForImages = useCallback(async () => {
    if (mode === 'edit') return initialData!.id
    if (draftJobPostingId) return draftJobPostingId
    if (!validate(false)) return null

    const draft = await persistDraft()
    return draft?.id ?? null
  }, [draftJobPostingId, initialData, mode, persistDraft])

  const handleGenerateDescriptionDraft = useCallback(async () => {
    if (!enableAiDescriptionDraft || isSubmitting || isGeneratingDescription) return

    const title = formData.title.trim()
    if (!title) {
      setErrors((prev) => ({ ...prev, title: '募集職種は必須です' }))
      setServerError('AI下書きを生成する前に募集職種を入力してください')
      return
    }

    if (
      formData.description.trim() &&
      !window.confirm('現在の仕事内容をAI生成文で置き換えますか？')
    ) {
      return
    }

    setIsGeneratingDescription(true)
    setServerError(null)
    setDescriptionDraftNotice(null)

    try {
      const res = await fetch('/api/job-postings/ai-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          jobType: formData.jobType || undefined,
          salaryType: formData.salaryType || undefined,
          salaryMinAmount: parseOptionalInteger(formData.salaryMinAmount) ?? null,
          salaryMaxAmount: parseOptionalInteger(formData.salaryMaxAmount) ?? null,
          state: formData.state || undefined,
          city: formData.city || undefined,
          station: formData.station || undefined,
          benefits: formData.benefits || undefined,
          workingHours: formData.workingHours || undefined,
          holiday: formData.holiday || undefined,
          requirements: formData.requirements || undefined,
          businessContents: formData.businessContents || undefined,
          jobInformation: formData.jobInformation || undefined,
        }),
      })

      if (!res.ok) {
        setServerError(await parseErrorResponse(res))
        return
      }

      const data = (await res.json()) as { description?: string }
      if (!data.description) {
        setServerError('AI下書きの生成に失敗しました')
        return
      }

      setFormData((prev) => ({ ...prev, description: data.description ?? '' }))
      setErrors((prev) => ({ ...prev, description: undefined }))
      setDescriptionDraftNotice('AI生成文です。送信前に必ず確認してください。')
    } catch {
      setServerError('通信エラーが発生しました')
    } finally {
      setIsGeneratingDescription(false)
    }
  }, [enableAiDescriptionDraft, formData, isGeneratingDescription, isSubmitting, parseErrorResponse])

  const handleGenerateTitleDraft = useCallback(async () => {
    if (!enableAiDescriptionDraft || isSubmitting || isGeneratingTitle) return

    if (!canGenerateTitleDraft) {
      setServerError('AIタイトル生成には、仕事内容・事業内容・職場情報のいずれかを入力してください')
      return
    }

    if (formData.title.trim() && !window.confirm('現在の募集職種をAIタイトル案で置き換えますか？')) {
      return
    }

    setIsGeneratingTitle(true)
    setServerError(null)
    setTitleDraftNotice(null)

    try {
      const res = await fetch('/api/job-postings/ai-title', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobType: formData.jobType || undefined,
          businessContents: formData.businessContents || undefined,
          jobInformation: formData.jobInformation || undefined,
          description: formData.description || undefined,
        }),
      })

      if (!res.ok) {
        setServerError(await parseErrorResponse(res))
        return
      }

      const data = (await res.json()) as { title?: string }
      if (!data.title) {
        setServerError('AIタイトル案の生成に失敗しました')
        return
      }

      setFormData((prev) => ({ ...prev, title: data.title ?? '' }))
      setErrors((prev) => ({ ...prev, title: undefined }))
      setTitleDraftNotice('AIタイトル案を反映しました。送信前に必ず確認してください。')
    } catch {
      setServerError('通信エラーが発生しました')
    } finally {
      setIsGeneratingTitle(false)
    }
  }, [
    canGenerateTitleDraft,
    enableAiDescriptionDraft,
    formData.businessContents,
    formData.description,
    formData.jobInformation,
    formData.jobType,
    formData.title,
    isGeneratingTitle,
    isSubmitting,
    parseErrorResponse,
  ])

  const handleDraftSave = useCallback(async () => {
    if (isSubmitting) return
    if (!validate(false)) return

    setIsSubmitting(true)
    setServerError(null)

    try {
      const draft = await persistDraft()
      if (!draft) return

      router.push(`${detailBasePath}/${draft.id}`)
      if (mode === 'edit') {
        router.refresh()
      }
    } finally {
      setIsSubmitting(false)
    }
  }, [detailBasePath, isSubmitting, mode, persistDraft, router])

  const handleReviewSubmit = useCallback(async () => {
    if (isSubmitting) return
    if (!validate(true)) return

    setIsSubmitting(true)
    setServerError(null)

    try {
      const draft = await persistDraft()
      if (!draft) return

      const requiresImages = !isAdminProxyCreate || adminTargetStatus !== 'draft'
      if (requiresImages && (draft.imageUrls ?? []).length < 1) {
        setErrors((prev) => ({ ...prev, imageUrls: '求人画像を1枚以上追加してください' }))
        setServerError('審査提出前に求人画像を1枚以上追加してください')
        return
      }

      if (isAdminProxyCreate) {
        const submitRes = await fetch(`${apiBasePath}/${draft.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: adminTargetStatus }),
        })

        if (!submitRes.ok) {
          const data = await submitRes.json()
          setServerError(data.error || '求人の代理作成に失敗しました')
          return
        }

        router.push(`${detailBasePath}/${draft.id}`)
        return
      }

      const submitRes = await fetch(`/api/job-postings/${draft.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })

      if (!submitRes.ok) {
        const data = await submitRes.json()
        setServerError(data.error || '審査提出に失敗しました')
        return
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
  }, [
    adminTargetStatus,
    apiBasePath,
    detailBasePath,
    isAdminProxyCreate,
    isSubmitting,
    mode,
    persistDraft,
    router,
  ])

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

  return (
    <div className="space-y-5">
      {serverError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3">
          <p className="text-sm text-red-700">{serverError}</p>
        </div>
      )}

      {isAdminProxyCreate && adminProxyConfig && (
        <div className="space-y-3 rounded-lg border border-stone-200 bg-stone-50 p-4">
          <div>
            <p className="text-sm font-medium text-stone-900">代理作成対象企業</p>
            <p className="mt-1 text-sm text-stone-600">{adminProxyConfig.companyName}</p>
          </div>
          <div>
            <label
              htmlFor="adminTargetStatus"
              className="mb-1 block text-sm font-medium text-stone-700"
            >
              作成ステータス
            </label>
            <select
              id="adminTargetStatus"
              value={adminTargetStatus}
              onChange={(event) =>
                setAdminTargetStatus(event.target.value as AdminProxyStatus)
              }
              className="w-full rounded-md border border-stone-300 px-4 py-3 text-base focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
            >
              {ADMIN_PROXY_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      <SectionTitle title="基本情報" />

      <TextField
        id="title"
        label="募集職種"
        required
        value={formData.title}
        onChange={(value) => handleChange('title', value)}
        error={errors.title}
        maxLength={200}
        placeholder="例: 大工職人"
        labelAction={
          enableAiDescriptionDraft ? (
            <button
              type="button"
              onClick={() => {
                void handleGenerateTitleDraft()
              }}
              disabled={isSubmitting || isGeneratingTitle || !canGenerateTitleDraft}
              className="rounded-md border border-stone-300 px-3 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isGeneratingTitle ? 'AI生成中...' : 'AIでタイトル案を作る'}
            </button>
          ) : null
        }
      />
      {enableAiDescriptionDraft && !canGenerateTitleDraft && (
        <p className="text-xs text-stone-500">
          AIタイトル生成には、仕事内容・事業内容・職場情報のいずれか、または雇用形態の入力が必要です。
        </p>
      )}
      {titleDraftNotice && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p className="text-sm text-amber-800">{titleDraftNotice}</p>
        </div>
      )}

      <TextAreaField
        id="description"
        label="仕事内容"
        requiredOnSubmit
        value={formData.description}
        onChange={(value) => handleChange('description', value)}
        error={errors.description}
        maxLength={5000}
        placeholder="仕事内容の詳細を記載してください"
        rows={6}
        labelAction={
          enableAiDescriptionDraft ? (
            <button
              type="button"
              onClick={() => {
                void handleGenerateDescriptionDraft()
              }}
              disabled={isSubmitting || isGeneratingDescription || !formData.title.trim()}
              className="rounded-md border border-stone-300 px-3 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isGeneratingDescription ? 'AI生成中...' : 'AIで下書き生成'}
            </button>
          ) : null
        }
      />
      {enableAiDescriptionDraft && !formData.title.trim() && (
        <p className="text-xs text-stone-500">AI下書き生成には、先に募集職種の入力が必要です。</p>
      )}
      {descriptionDraftNotice && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p className="text-sm text-amber-800">{descriptionDraftNotice}</p>
        </div>
      )}

      <SectionTitle title="勤務地" />

      <SelectField
        id="state"
        label="都道府県"
        requiredOnSubmit
        value={formData.state}
        onChange={(value) => handleChange('state', value)}
        error={errors.state}
        options={PREFECTURES.map((prefecture) => ({ value: prefecture, label: prefecture }))}
        placeholder="選択してください"
      />

      <TextField
        id="city"
        label="市区町村以下"
        requiredOnSubmit
        value={formData.city}
        onChange={(value) => handleChange('city', value)}
        error={errors.city}
        maxLength={1000}
        placeholder="例: 新宿区西新宿1-1-1"
      />

      <TextField
        id="station"
        label="最寄り駅"
        value={formData.station}
        onChange={(value) => handleChange('station', value)}
        maxLength={1000}
        placeholder="例: JR新宿駅 徒歩5分"
      />

      <SectionTitle title="雇用条件" />

      <SelectField
        id="salaryType"
        label="給与形態"
        requiredOnSubmit
        value={formData.salaryType}
        onChange={handleSalaryTypeChange}
        error={errors.salaryType}
        options={SALARY_TYPES.map((option) => ({
          value: option.value,
          label: option.label,
        }))}
        placeholder="選択してください"
      />

      {legacySalaryNote && (
        <div className="rounded-lg border border-stone-200 bg-stone-50 p-3">
          <p className="text-sm font-medium text-stone-700">既存の給与表記</p>
          <p className="mt-1 text-sm text-stone-600">{legacySalaryNote}</p>
          <p className="mt-1 text-xs text-stone-500">
            再保存または審査提出する前に、下の structured 入力へ移し替えてください。
          </p>
        </div>
      )}

      {salaryRequiresAmounts && (
        <div className="grid gap-3 md:grid-cols-2">
          <NumberField
            id="salaryMinAmount"
            label="下限金額"
            requiredOnSubmit
            value={formData.salaryMinAmount}
            onChange={(value) => handleChange('salaryMinAmount', value)}
            error={errors.salaryMinAmount}
            min={0}
            placeholder="250000"
            suffix="円"
          />
          <NumberField
            id="salaryMaxAmount"
            label="上限金額"
            value={formData.salaryMaxAmount}
            onChange={(value) => handleChange('salaryMaxAmount', value)}
            error={errors.salaryMaxAmount}
            min={0}
            placeholder="350000"
            suffix="円"
          />
        </div>
      )}

      {!salaryRequiresAmounts && formData.salaryType && (
        <p className="text-xs text-stone-500">
          {formData.salaryType === 'piecework'
            ? '出来高を選択した場合、金額は入力しません。'
            : '応相談を選択した場合、金額は入力しません。'}
        </p>
      )}

      <SelectField
        id="jobType"
        label="雇用形態"
        requiredOnSubmit
        value={formData.jobType}
        onChange={(value) => handleChange('jobType', value)}
        error={errors.jobType}
        options={JOB_TYPE_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
        placeholder="選択してください"
      />

      <TextAreaField
        id="benefits"
        label="福利厚生"
        requiredOnSubmit
        value={formData.benefits}
        onChange={(value) => handleChange('benefits', value)}
        error={errors.benefits}
        maxLength={1000}
        placeholder="例: 社会保険完備、交通費支給、退職金制度"
        rows={3}
      />

      <TextField
        id="insurance"
        label="加入保険"
        requiredOnSubmit
        value={formData.insurance}
        onChange={(value) => handleChange('insurance', value)}
        error={errors.insurance}
        maxLength={1000}
        placeholder="例: 雇用保険、労災保険、健康保険、厚生年金"
      />

      <TextField
        id="preventSmoke"
        label="受動喫煙防止措置"
        requiredOnSubmit
        value={formData.preventSmoke}
        onChange={(value) => handleChange('preventSmoke', value)}
        error={errors.preventSmoke}
        maxLength={1000}
        placeholder="例: 屋内原則禁煙（喫煙室あり）"
      />

      <TextField
        id="workingHours"
        label="勤務時間"
        requiredOnSubmit
        value={formData.workingHours}
        onChange={(value) => handleChange('workingHours', value)}
        error={errors.workingHours}
        maxLength={1000}
        placeholder="例: 8:00〜17:00（休憩1時間）"
      />

      <TextField
        id="holiday"
        label="休日"
        requiredOnSubmit
        value={formData.holiday}
        onChange={(value) => handleChange('holiday', value)}
        error={errors.holiday}
        maxLength={1000}
        placeholder="例: 日曜日、祝日、GW、年末年始"
      />

      <TextField
        id="contractPeriod"
        label="契約期間"
        requiredOnSubmit
        value={formData.contractPeriod}
        onChange={(value) => handleChange('contractPeriod', value)}
        error={errors.contractPeriod}
        maxLength={1000}
        placeholder="例: 期間の定めなし"
      />

      <SectionTitle title="求人画像" requiredOnSubmit />

      {isPublishedEdit ? (
        <div className="space-y-2 rounded-lg border border-stone-200 bg-stone-50 p-4">
          <p className="text-sm text-stone-700">
            公開中の求人画像は、この再審査フローでは変更できません。
          </p>
          <p className="text-xs text-stone-500">
            本文を保存すると求人は審査中に戻り、既存画像はそのまま保持されます。
          </p>
        </div>
      ) : mode === 'create' && !draftJobPostingId ? (
        <div className="space-y-3 rounded-lg border border-stone-200 bg-stone-50 p-4">
          <p className="text-sm text-stone-600">
            求人画像を追加するには、先に下書き求人を作成します。審査提出時は画像が1枚以上必要です。
          </p>
          <button
            type="button"
            onClick={() => {
              void ensureDraftForImages()
            }}
            disabled={isSubmitting || isGeneratingDescription}
            className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-white disabled:opacity-50"
          >
            下書きを作成して求人画像を追加
          </button>
        </div>
      ) : (
        <JobPostingImageUpload
          jobPostingId={draftJobPostingId ?? initialData!.id}
          initialImages={imageUrls}
          apiBasePath={apiBasePath}
          authRedirectPath={authRedirectPath}
          onImagesChange={(nextImages) => {
            setImageUrls(nextImages)
            setErrors((prev) => ({ ...prev, imageUrls: undefined }))
            setServerError(null)
          }}
        />
      )}

      {errors.imageUrls && <p className="text-sm text-red-600">{errors.imageUrls}</p>}

      <SectionTitle title="任意項目" />

      <TextAreaField
        id="requirements"
        label="応募条件"
        value={formData.requirements}
        onChange={(value) => handleChange('requirements', value)}
        maxLength={1000}
        placeholder="例: 普通自動車免許、建築施工管理技士"
        rows={3}
      />

      <NumberField
        id="headcount"
        label="募集人数"
        value={formData.headcount}
        onChange={(value) => handleChange('headcount', value)}
        error={errors.headcount}
        min={1}
        max={999}
        placeholder="5"
        suffix="名"
      />

      <TextField
        id="education"
        label="学歴"
        value={formData.education}
        onChange={(value) => handleChange('education', value)}
        maxLength={1000}
        placeholder="例: 不問"
      />

      <TextField
        id="trialPeriod"
        label="試用期間"
        value={formData.trialPeriod}
        onChange={(value) => handleChange('trialPeriod', value)}
        maxLength={1000}
        placeholder="例: 3ヶ月（条件変更なし）"
      />

      <TextAreaField
        id="businessContents"
        label="事業内容"
        value={formData.businessContents}
        onChange={(value) => handleChange('businessContents', value)}
        maxLength={1000}
        placeholder="会社の事業内容を記載してください"
        rows={3}
      />
      {canReapplyCompanyBusinessSummary && (
        <div className="space-y-2 rounded-lg border border-stone-200 bg-stone-50 p-3">
          <p className="text-sm text-stone-600">
            会社情報の対応業種・得意分野・強みをもとに初期入力しています。
          </p>
          <button
            type="button"
            onClick={handleReapplyCompanyBusinessSummary}
            disabled={isSubmitting || isGeneratingDescription}
            className="inline-flex rounded-md border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-50"
          >
            会社情報を再反映
          </button>
        </div>
      )}

      <TextAreaField
        id="jobInformation"
        label="職場情報・PR"
        value={formData.jobInformation}
        onChange={(value) => handleChange('jobInformation', value)}
        maxLength={1000}
        placeholder="職場の雰囲気やPRポイントを記載してください"
        rows={3}
      />

      <div className="flex gap-3 pt-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting || isGeneratingDescription}
            className="flex-1 rounded-lg border border-stone-300 px-4 py-3 text-base font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
          >
            キャンセル
          </button>
        )}
        {isPublishedEdit ? (
          <button
            type="button"
            onClick={() => {
              void handlePublishedResubmit()
            }}
            disabled={isSubmitting || isGeneratingDescription}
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
              disabled={isSubmitting || isGeneratingDescription}
              className="flex-1 rounded-lg border border-stone-300 px-4 py-3 text-base font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
            >
              {isSubmitting ? '保存中...' : '下書き保存'}
            </button>
            <button
              type="button"
              onClick={() => {
                void handleReviewSubmit()
              }}
              disabled={isSubmitting || isGeneratingDescription}
              className="flex-1 rounded-lg bg-brand-primary px-4 py-3 text-base font-medium text-white hover:bg-brand-primary-hover disabled:bg-brand-primary/50"
            >
              {isSubmitting
                ? '送信中...'
                : isAdminProxyCreate
                  ? getAdminJobPostingPrimaryActionLabel(adminTargetStatus)
                  : '審査に提出'}
            </button>
          </>
        )}
      </div>

      {!isPublishedEdit && (
        <p className="text-xs text-stone-500">
          * 審査提出時に必須
        </p>
      )}
    </div>
  )
}

function SectionTitle({ title, requiredOnSubmit = false }: { title: string; requiredOnSubmit?: boolean }) {
  return (
    <h2 className="border-b border-stone-200 pb-2 text-base font-bold text-stone-800">
      {title}
      {requiredOnSubmit && <span className="text-red-600"> *</span>}
    </h2>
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
  labelAction?: ReactNode
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-3">
        <label htmlFor={id} className="block text-sm font-medium text-stone-700">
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
      <div className="mb-1 flex items-center justify-between gap-3">
        <label htmlFor={id} className="block text-sm font-medium text-stone-700">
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

function SelectField({
  id,
  label,
  requiredOnSubmit,
  value,
  onChange,
  error,
  options,
  placeholder,
}: {
  id: string
  label: string
  requiredOnSubmit?: boolean
  value: string
  onChange: (v: string) => void
  error?: string
  options: { value: string; label: string }[]
  placeholder?: string
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-stone-700">
        {label}
        {requiredOnSubmit && <span className="text-red-600"> *</span>}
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
        <option value="">{placeholder ?? '選択してください'}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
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
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-stone-700">
        {label}
        {requiredOnSubmit && <span className="text-red-600"> *</span>}
      </label>
      <div className="relative">
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={`w-full rounded-md border px-4 py-3 text-base focus:outline-none focus:ring-1 ${
            suffix ? 'pr-14' : ''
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
