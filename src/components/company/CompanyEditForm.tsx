'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { CompanyResponse } from '@/lib/companies/helpers'
import type { CompanyProfileRevisionSummary } from '@/lib/companies/profile-revisions'
import {
  formatCompanyAddress,
  formatCompanyContactInfo,
  parseLegacyAddressFallback,
} from '@/lib/companies/contact-address'
import {
  applyPostalCodeLookupAutofill,
  fetchPostalCodeLookup,
  normalizePostalCodeDigits,
  type PostalCodeAutofillFields,
} from '@/lib/companies/postal-code'
import {
  BUSINESS_CATEGORY_LARGE_OPTIONS,
  BUSINESS_CATEGORY_SMALL_OPTIONS_BY_LARGE,
} from '@/lib/companies/business-categories'
import { manYenToYen, yenToManYen } from '@/lib/companies/capital'
import { AREA_GROUPS } from '@/lib/constants/areas'

interface CompanyEditFormProps {
  company: CompanyResponse
  companyId: string
  profileRevisionSummary?: CompanyProfileRevisionSummary | null
  editableSnapshotVersion: string
}

interface FormData {
  name: string
  postalCode: string
  prefecture: string
  city: string
  streetAddress: string
  building: string
  contactPhone: string
  contactEmail: string
  contactPerson: string
  contactNotes: string
  constructionLicenseNumber: string
  invoiceRegistrationNumber: string
  websiteUrl: string
  instagramUrl: string
  xUrl: string
  facebookUrl: string
  capitalAmount: string
  foundedYear: string
  employeeCount: string
  serviceAreaPrefectures: string[]
  businessCategoryLargeCodes: string[]
  businessCategorySmallCodes: string[]
  specialties: string
  strengths: string
}

interface FormErrors {
  name?: string
  postalCode?: string
  prefecture?: string
  city?: string
  streetAddress?: string
  contactPhone?: string
  contactEmail?: string
  contactPerson?: string
  constructionLicenseNumber?: string
  invoiceRegistrationNumber?: string
  websiteUrl?: string
  instagramUrl?: string
  xUrl?: string
  facebookUrl?: string
  capitalAmount?: string
  foundedYear?: string
  employeeCount?: string
  specialties?: string
  strengths?: string
}

const INVOICE_REGISTRATION_NUMBER_REGEX = /^T\d{13}$/
const WEBSITE_PROTOCOLS = new Set(['http:', 'https:'])
const EMPTY_AUTOFILLED_ADDRESS: PostalCodeAutofillFields = {
  prefecture: '',
  city: '',
  streetAddress: '',
}

export function CompanyEditForm({
  company,
  companyId,
  profileRevisionSummary = null,
  editableSnapshotVersion,
}: CompanyEditFormProps) {
  const router = useRouter()
  const fallbackAddress = parseLegacyAddressFallback(
    company.address,
    company.prefecture ?? null
  )
  const initialFormData: FormData = {
    name: company.name,
    postalCode: company.postalCode ?? '',
    prefecture: company.prefecture ?? '',
    city: company.city ?? fallbackAddress.city ?? '',
    streetAddress: company.streetAddress ?? fallbackAddress.streetAddress ?? '',
    building: company.building ?? fallbackAddress.building ?? '',
    contactPhone: company.contactPhone ?? '',
    contactEmail: company.contactEmail ?? '',
    contactPerson: company.contactPerson ?? '',
    contactNotes: company.contactNotes ?? '',
    constructionLicenseNumber: company.constructionLicenseNumber ?? '',
    invoiceRegistrationNumber: company.invoiceRegistrationNumber ?? '',
    websiteUrl: company.websiteUrl ?? '',
    instagramUrl: company.instagramUrl ?? '',
    xUrl: company.xUrl ?? '',
    facebookUrl: company.facebookUrl ?? '',
    capitalAmount: yenToManYen(company.capitalAmount),
    foundedYear: company.foundedYear != null ? String(company.foundedYear) : '',
    employeeCount: company.employeeCount != null ? String(company.employeeCount) : '',
    serviceAreaPrefectures: company.serviceAreaPrefectures ?? [],
    businessCategoryLargeCodes: company.businessCategoryLargeCodes ?? [],
    businessCategorySmallCodes: company.businessCategorySmallCodes ?? [],
    specialties: company.specialties ?? '',
    strengths: company.strengths ?? '',
  }
  const [formData, setFormData] = useState<FormData>(initialFormData)
  const latestFormDataRef = useRef<FormData>(initialFormData)
  const [errors, setErrors] = useState<FormErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isPostalCodeLookupLoading, setIsPostalCodeLookupLoading] = useState(false)
  const [postalCodeNotice, setPostalCodeNotice] = useState<{
    tone: 'default' | 'warning' | 'error'
    text: string
  } | null>(null)
  const postalCodeLookupRef = useRef<string | null>(null)
  const postalCodeLookupRequestIdRef = useRef(0)
  const lastAutofilledAddressRef =
    useRef<PostalCodeAutofillFields>(EMPTY_AUTOFILLED_ADDRESS)

  const validate = (currentFormData: FormData): boolean => {
    const newErrors: FormErrors = {}
    const validateUrl = (value: string, field: keyof FormErrors, label: string) => {
      const trimmed = value.trim()
      if (!trimmed) return
      try {
        const url = new URL(trimmed)
        if (!WEBSITE_PROTOCOLS.has(url.protocol)) {
          newErrors[field] = `${label} は http:// または https:// で入力してください`
        }
      } catch {
        newErrors[field] = `${label} の URL 形式が不正です`
      }
    }

    if (!currentFormData.name.trim()) {
      newErrors.name = '企業名は必須です'
    } else if (currentFormData.name.trim().length > 200) {
      newErrors.name = '企業名は200文字以下で入力してください'
    }

    const postalDigits = normalizePostalCodeDigits(currentFormData.postalCode)
    if (!postalDigits || postalDigits.length !== 7) {
      newErrors.postalCode = '郵便番号は7桁で入力してください'
    }

    if (!currentFormData.prefecture.trim()) {
      newErrors.prefecture = '都道府県は必須です'
    } else if (currentFormData.prefecture.trim().length > 10) {
      newErrors.prefecture = '都道府県は10文字以下で入力してください'
    }

    if (!currentFormData.city.trim()) {
      newErrors.city = '市区町村は必須です'
    } else if (currentFormData.city.trim().length > 100) {
      newErrors.city = '市区町村は100文字以下で入力してください'
    }

    if (!currentFormData.streetAddress.trim()) {
      newErrors.streetAddress = '町名・番地は必須です'
    } else if (currentFormData.streetAddress.trim().length > 300) {
      newErrors.streetAddress = '町名・番地は300文字以下で入力してください'
    }

    if (!currentFormData.contactPhone.trim()) {
      newErrors.contactPhone = '電話番号は必須です'
    }
    if (!currentFormData.contactEmail.trim()) {
      newErrors.contactEmail = 'メールアドレスは必須です'
    }
    if (!currentFormData.contactPerson.trim()) {
      newErrors.contactPerson = '登録者名は必須です'
    }

    if (currentFormData.constructionLicenseNumber.trim().length > 50) {
      newErrors.constructionLicenseNumber =
        '建設業許可番号は50文字以下で入力してください'
    }

    const trimmedInvoiceRegistrationNumber =
      currentFormData.invoiceRegistrationNumber.trim()
    if (trimmedInvoiceRegistrationNumber.length > 14) {
      newErrors.invoiceRegistrationNumber =
        '適格請求書発行事業者登録番号は14文字以下で入力してください'
    } else if (
      trimmedInvoiceRegistrationNumber &&
      !INVOICE_REGISTRATION_NUMBER_REGEX.test(trimmedInvoiceRegistrationNumber)
    ) {
      newErrors.invoiceRegistrationNumber =
        '適格請求書発行事業者登録番号は T + 13桁で入力してください'
    }

    if (currentFormData.specialties.trim().length > 2000) {
      newErrors.specialties = '得意分野は2000文字以下で入力してください'
    }

    if (currentFormData.strengths.trim().length > 2000) {
      newErrors.strengths = '強み・こだわりは2000文字以下で入力してください'
    }

    validateUrl(currentFormData.websiteUrl, 'websiteUrl', 'ホームページ')
    validateUrl(currentFormData.instagramUrl, 'instagramUrl', 'Instagram')
    validateUrl(currentFormData.xUrl, 'xUrl', 'X')
    validateUrl(currentFormData.facebookUrl, 'facebookUrl', 'Facebook')

    if (currentFormData.capitalAmount.trim()) {
      const capitalYen = manYenToYen(currentFormData.capitalAmount)
      if (capitalYen == null || capitalYen < 0) {
        newErrors.capitalAmount = '資本金は0以上・小数2桁以内の数値で入力してください'
      }
    }

    if (currentFormData.foundedYear.trim()) {
      const foundedYear = Number(currentFormData.foundedYear)
      const currentYear = new Date().getFullYear()
      if (!Number.isInteger(foundedYear) || foundedYear < 1800 || foundedYear > currentYear) {
        newErrors.foundedYear = `設立年は1800〜${currentYear}の整数で入力してください`
      }
    }

    if (currentFormData.employeeCount.trim()) {
      const employeeCount = Number(currentFormData.employeeCount)
      if (!Number.isInteger(employeeCount) || employeeCount < 1) {
        newErrors.employeeCount = '従業員数は1以上の整数で入力してください'
      }
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const lookupPostalCode = async (
    postalCodeValue: string,
    options?: { showInvalidMessage?: boolean }
  ) => {
    if (!postalCodeValue.trim()) {
      postalCodeLookupRef.current = null
      setPostalCodeNotice(null)
      return
    }

    const postalCodeDigits = normalizePostalCodeDigits(postalCodeValue)
    if (!postalCodeDigits) {
      if (options?.showInvalidMessage) {
        setPostalCodeNotice({
          tone: 'error',
          text: '郵便番号は7桁で入力してください',
        })
      } else {
        setPostalCodeNotice(null)
      }
      return
    }

    if (postalCodeLookupRef.current === postalCodeDigits) {
      return
    }

    const requestId = postalCodeLookupRequestIdRef.current + 1
    postalCodeLookupRequestIdRef.current = requestId
    setIsPostalCodeLookupLoading(true)
    setPostalCodeNotice({
      tone: 'default',
      text: '郵便番号から住所を検索しています',
    })

    try {
      const lookup = await fetchPostalCodeLookup(postalCodeDigits)
      if (postalCodeLookupRequestIdRef.current !== requestId) return

      postalCodeLookupRef.current = postalCodeDigits

      setFormData((prev) => {
        const { next, autofilled } = applyPostalCodeLookupAutofill({
          current: {
            prefecture: prev.prefecture,
            city: prev.city,
            streetAddress: prev.streetAddress,
          },
          previousAutofilled: lastAutofilledAddressRef.current,
          lookup: {
            prefecture: lookup.prefecture,
            city: lookup.city,
            town: lookup.town,
          },
        })
        lastAutofilledAddressRef.current = autofilled

        const nextFormData = {
          ...prev,
          postalCode: lookup.postalCode,
          prefecture: next.prefecture,
          city: next.city,
          streetAddress: next.streetAddress,
        }
        latestFormDataRef.current = nextFormData
        return nextFormData
      })

      setErrors((prev) => {
        const nextErrors = { ...prev }
        if (lookup.prefecture) nextErrors.prefecture = undefined
        if (lookup.city) nextErrors.city = undefined
        if (lookup.town) nextErrors.streetAddress = undefined
        return nextErrors
      })

      setPostalCodeNotice(
        lookup.hasMultipleTowns
          ? {
              tone: 'warning',
              text:
                '都道府県・市区町村まで補完しました。町名・番地は候補が複数あるため手入力してください',
            }
          : {
              tone: 'default',
              text: '郵便番号から住所を補完しました',
            }
      )
    } catch (error) {
      if (postalCodeLookupRequestIdRef.current !== requestId) return

      setPostalCodeNotice({
        tone: 'error',
        text:
          error instanceof Error
            ? error.message
            : '郵便番号から住所を取得できませんでした',
      })
    } finally {
      if (postalCodeLookupRequestIdRef.current === requestId) {
        setIsPostalCodeLookupLoading(false)
      }
    }
  }

  const handleChange = (
    field: keyof FormData,
    value: string
  ) => {
    const nextFormData = { ...latestFormDataRef.current, [field]: value }
    latestFormDataRef.current = nextFormData
    setFormData(nextFormData)
    setErrors((prev) => ({ ...prev, [field]: undefined }))
    setServerError(null)

    if (field === 'postalCode') {
      const postalCodeDigits = normalizePostalCodeDigits(value)
      if (postalCodeDigits !== postalCodeLookupRef.current) {
        postalCodeLookupRef.current = null
      }

      if (!value.trim()) {
        setPostalCodeNotice(null)
        return
      }

      if (postalCodeDigits) {
        void lookupPostalCode(value)
        return
      }

      setPostalCodeNotice(null)
    }
  }

  const handleServiceAreaMultiSelect = (selected: string[]) => {
    const sorted = [...selected].sort((a, b) => a.localeCompare(b, 'ja'))
    setFormData((prev) => {
      const nextFormData = { ...prev, serviceAreaPrefectures: sorted }
      latestFormDataRef.current = nextFormData
      return nextFormData
    })
    setServerError(null)
  }

  const handleLargeCategoryMultiSelect = (selected: string[]) => {
    setFormData((prev) => {
      const nextLarge = [...selected].sort((a, b) => a.localeCompare(b, 'ja'))
      const allowedSmall = new Set(
        nextLarge.flatMap((lc) =>
          (BUSINESS_CATEGORY_SMALL_OPTIONS_BY_LARGE[lc] ?? []).map((o) => o.value),
        ),
      )
      const nextSmall = prev.businessCategorySmallCodes.filter((c) => allowedSmall.has(c))
      const nextFormData = {
        ...prev,
        businessCategoryLargeCodes: nextLarge,
        businessCategorySmallCodes: nextSmall,
      }
      latestFormDataRef.current = nextFormData
      return nextFormData
    })
    setServerError(null)
  }

  const handleSmallCategoryMultiSelectForLarge = (
    largeCode: string,
    selectedForLarge: string[],
  ) => {
    setFormData((prev) => {
      const allowed = new Set(
        (BUSINESS_CATEGORY_SMALL_OPTIONS_BY_LARGE[largeCode] ?? []).map((o) => o.value),
      )
      const otherSmall = prev.businessCategorySmallCodes.filter((c) => !allowed.has(c))
      const merged = [...otherSmall, ...selectedForLarge].sort((a, b) =>
        a.localeCompare(b, 'ja'),
      )
      const nextFormData = { ...prev, businessCategorySmallCodes: merged }
      latestFormDataRef.current = nextFormData
      return nextFormData
    })
    setServerError(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmitting) return

    const currentFormData = latestFormDataRef.current
    if (!validate(currentFormData)) return

    setIsSubmitting(true)
    setServerError(null)

    try {
      const body: Record<string, string | number | string[] | null> = {
        name: currentFormData.name.trim(),
        address: formatCompanyAddress({
          prefecture: currentFormData.prefecture,
          city: currentFormData.city,
          streetAddress: currentFormData.streetAddress,
          building: currentFormData.building,
        }),
        contactInfo: formatCompanyContactInfo({
          contactPhone: currentFormData.contactPhone,
          contactEmail: currentFormData.contactEmail,
          contactPerson: currentFormData.contactPerson,
          contactNotes: currentFormData.contactNotes,
        }),
        postalCode: currentFormData.postalCode.trim() || null,
        prefecture: currentFormData.prefecture.trim() || null,
        city: currentFormData.city.trim() || null,
        streetAddress: currentFormData.streetAddress.trim() || null,
        building: currentFormData.building.trim() || null,
        contactPhone: currentFormData.contactPhone.trim() || null,
        contactEmail: currentFormData.contactEmail.trim() || null,
        contactPerson: currentFormData.contactPerson.trim() || null,
        contactNotes: currentFormData.contactNotes.trim() || null,
        constructionLicenseNumber:
          currentFormData.constructionLicenseNumber.trim() || null,
        invoiceRegistrationNumber:
          currentFormData.invoiceRegistrationNumber.trim() || null,
        websiteUrl: currentFormData.websiteUrl.trim() || null,
        instagramUrl: currentFormData.instagramUrl.trim() || null,
        xUrl: currentFormData.xUrl.trim() || null,
        facebookUrl: currentFormData.facebookUrl.trim() || null,
        capitalAmount: manYenToYen(currentFormData.capitalAmount),
        foundedYear: currentFormData.foundedYear.trim()
          ? Number(currentFormData.foundedYear)
          : null,
        employeeCount: currentFormData.employeeCount.trim()
          ? Number(currentFormData.employeeCount)
          : null,
        serviceAreaPrefectures: currentFormData.serviceAreaPrefectures,
        businessCategoryLargeCodes: currentFormData.businessCategoryLargeCodes,
        businessCategorySmallCodes: currentFormData.businessCategorySmallCodes,
        specialties: currentFormData.specialties.trim() || null,
        strengths: currentFormData.strengths.trim() || null,
        editableSnapshotVersion,
      }

      const res = await fetch(`/api/companies/${companyId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

      if (res.ok) {
        await res.json()
        router.replace('/company?notice=profile_saved')
        return
      }

      if (res.status === 400) {
        const data = await res.json()
        if (data.details) {
          const fieldErrors: FormErrors = {}
          if (data.details.name) fieldErrors.name = data.details.name
          if (data.details.prefecture) fieldErrors.prefecture = data.details.prefecture
          if (data.details.city) fieldErrors.city = data.details.city
          if (data.details.streetAddress)
            fieldErrors.streetAddress = data.details.streetAddress
          if (data.details.contactPhone)
            fieldErrors.contactPhone = data.details.contactPhone
          if (data.details.contactEmail)
            fieldErrors.contactEmail = data.details.contactEmail
          if (data.details.websiteUrl) fieldErrors.websiteUrl = data.details.websiteUrl
          if (data.details.instagramUrl) fieldErrors.instagramUrl = data.details.instagramUrl
          if (data.details.xUrl) fieldErrors.xUrl = data.details.xUrl
          if (data.details.facebookUrl) fieldErrors.facebookUrl = data.details.facebookUrl
          if (data.details.capitalAmount) fieldErrors.capitalAmount = data.details.capitalAmount
          if (data.details.foundedYear) fieldErrors.foundedYear = data.details.foundedYear
          if (data.details.employeeCount) fieldErrors.employeeCount = data.details.employeeCount
          setErrors(fieldErrors)
        } else {
          setServerError(data.error || 'バリデーションエラーが発生しました')
        }
      } else if (res.status === 401 || res.status === 403) {
        window.location.href = '/auth/login'
      } else if (res.status === 409) {
        const data = await res.json()
        setServerError(
          data.error || '別の画面で変更が更新されました。画面を再読み込みしてやり直してください'
        )
      } else {
        setServerError('エラーが発生しました。再度お試しください')
      }
    } catch {
      setServerError('通信エラーが発生しました')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <h2 className="font-serif text-lg font-bold text-stone-900">基本情報</h2>

      {profileRevisionSummary && (
        <div
          className={`rounded-lg border p-4 text-sm ${
            profileRevisionSummary.status === 'rejected'
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <p className="font-medium">
            {profileRevisionSummary.status === 'rejected'
              ? '前回の変更申請は差し戻されています'
              : '現在、会社情報の変更申請が承認待ちです'}
          </p>
          <p className="mt-1">
            {profileRevisionSummary.status === 'rejected'
              ? '表示中の内容は差し戻し時点の編集内容です。修正して再送すると、同じ申請を上書きして再審査に回します。'
              : '表示中の内容は承認待ちの申請内容です。保存すると同じ申請を上書きします。'}
          </p>
          <p className="mt-1 text-xs opacity-80">
            最終提出: {new Date(profileRevisionSummary.submittedAt).toLocaleString('ja-JP')}
          </p>
          {profileRevisionSummary.rejectionReason && (
            <p className="mt-2 whitespace-pre-wrap rounded-md bg-white/70 px-3 py-2 text-xs">
              差し戻し理由: {profileRevisionSummary.rejectionReason}
            </p>
          )}
        </div>
      )}

      {serverError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3">
          <p className="text-sm text-red-700">{serverError}</p>
        </div>
      )}

      <TextField
        id="name"
        label="企業名"
        required
        value={formData.name}
        onChange={(v) => handleChange('name', v)}
        error={errors.name}
        maxLength={200}
        placeholder="株式会社〇〇建設"
      />

      <TextField
        id="postalCode"
        label="郵便番号"
        required
        value={formData.postalCode}
        onChange={(v) => handleChange('postalCode', v)}
        error={errors.postalCode}
        onBlur={() =>
          void lookupPostalCode(formData.postalCode, {
            showInvalidMessage: true,
          })
        }
        maxLength={8}
        inputMode="numeric"
        placeholder="150-0001"
        helpText={
          isPostalCodeLookupLoading
            ? '郵便番号から住所を検索しています'
            : postalCodeNotice?.text ??
              '入力すると都道府県・市区町村・町域を補完します'
        }
        helpTextTone={postalCodeNotice?.tone}
      />

      <TextField
        id="prefecture"
        label="都道府県"
        required
        value={formData.prefecture}
        onChange={(v) => handleChange('prefecture', v)}
        error={errors.prefecture}
        maxLength={10}
        placeholder="東京都"
      />

      <TextField
        id="city"
        label="市区町村"
        required
        value={formData.city}
        onChange={(v) => handleChange('city', v)}
        error={errors.city}
        maxLength={100}
        placeholder="渋谷区"
      />

      <TextField
        id="streetAddress"
        label="番地（町名・番地）"
        required
        value={formData.streetAddress}
        onChange={(v) => handleChange('streetAddress', v)}
        error={errors.streetAddress}
        maxLength={300}
        placeholder="神宮前1-2-3"
      />

      <TextField
        id="building"
        label="建物名"
        value={formData.building}
        onChange={(v) => handleChange('building', v)}
        maxLength={200}
        placeholder="○○ビル 5F"
      />

      <TextField
        id="contactPhone"
        label="電話番号"
        required
        value={formData.contactPhone}
        onChange={(v) => handleChange('contactPhone', v)}
        error={errors.contactPhone}
        maxLength={30}
        placeholder="03-1234-5678"
      />

      <TextField
        id="contactEmail"
        label="メールアドレス"
        required
        value={formData.contactEmail}
        onChange={(v) => handleChange('contactEmail', v)}
        error={errors.contactEmail}
        maxLength={255}
        placeholder="example@company.jp"
      />

      <TextField
        id="contactPerson"
        label="登録者名"
        required
        value={formData.contactPerson}
        onChange={(v) => handleChange('contactPerson', v)}
        error={errors.contactPerson}
        maxLength={100}
        placeholder="山田 太郎"
      />

      <TextAreaField
        id="contactNotes"
        label="連絡先備考"
        value={formData.contactNotes}
        onChange={(v) => handleChange('contactNotes', v)}
        maxLength={500}
        placeholder="受付時間など"
      />

      <TextField
        id="constructionLicenseNumber"
        label="建設業許可番号"
        value={formData.constructionLicenseNumber}
        onChange={(v) => handleChange('constructionLicenseNumber', v)}
        error={errors.constructionLicenseNumber}
        maxLength={50}
        placeholder="東京都知事許可第12345号"
      />

      <TextField
        id="invoiceRegistrationNumber"
        label="適格請求書発行事業者登録番号"
        value={formData.invoiceRegistrationNumber}
        onChange={(v) => handleChange('invoiceRegistrationNumber', v)}
        error={errors.invoiceRegistrationNumber}
        maxLength={14}
        placeholder="T1234567890123"
        helpText="国税庁から交付された登録番号（T+13桁の数字）を入力してください"
      />

      <SectionTitle title="会社プロフィール" />

      <TextField
        id="websiteUrl"
        label="ホームページ"
        value={formData.websiteUrl}
        onChange={(v) => handleChange('websiteUrl', v)}
        error={errors.websiteUrl}
        maxLength={500}
        placeholder="https://example.com"
      />

      <TextField
        id="instagramUrl"
        label="Instagram"
        value={formData.instagramUrl}
        onChange={(v) => handleChange('instagramUrl', v)}
        error={errors.instagramUrl}
        maxLength={500}
        placeholder="https://www.instagram.com/example/"
      />

      <TextField
        id="xUrl"
        label="X"
        value={formData.xUrl}
        onChange={(v) => handleChange('xUrl', v)}
        error={errors.xUrl}
        maxLength={500}
        placeholder="https://x.com/example"
      />

      <TextField
        id="facebookUrl"
        label="Facebook"
        value={formData.facebookUrl}
        onChange={(v) => handleChange('facebookUrl', v)}
        error={errors.facebookUrl}
        maxLength={500}
        placeholder="https://www.facebook.com/example"
      />

      <NumberTextField
        id="capitalAmount"
        label="資本金"
        value={formData.capitalAmount}
        onChange={(v) => handleChange('capitalAmount', v)}
        error={errors.capitalAmount}
        placeholder="100"
        suffix="万円"
        step="0.01"
      />

      <NumberTextField
        id="foundedYear"
        label="設立年"
        value={formData.foundedYear}
        onChange={(v) => handleChange('foundedYear', v)}
        error={errors.foundedYear}
        placeholder="2000"
        suffix="年"
      />

      <NumberTextField
        id="employeeCount"
        label="従業員数"
        value={formData.employeeCount}
        onChange={(v) => handleChange('employeeCount', v)}
        error={errors.employeeCount}
        placeholder="12"
        suffix="名"
      />

      <MultiSelectDropdownField
        label="対応可能エリア"
        helperText="Ctrl（Windows）または Command（Mac）を押したまま、複数の都道府県を選べます。"
        options={AREA_GROUPS.flatMap((group) => group.areas)}
        values={formData.serviceAreaPrefectures}
        onChange={handleServiceAreaMultiSelect}
      />

      <MultiSelectDropdownField
        label="対応業種（大カテゴリ）"
        helperText="複数選択可（Ctrl / Command + クリック）。"
        options={BUSINESS_CATEGORY_LARGE_OPTIONS}
        values={formData.businessCategoryLargeCodes}
        onChange={handleLargeCategoryMultiSelect}
      />

      {formData.businessCategoryLargeCodes.map((largeCode) => (
        <MultiSelectDropdownField
          key={largeCode}
          label={`対応業種（${BUSINESS_CATEGORY_LARGE_OPTIONS.find((option) => option.value === largeCode)?.label ?? largeCode}）`}
          helperText="複数選択可（Ctrl / Command + クリック）。"
          options={BUSINESS_CATEGORY_SMALL_OPTIONS_BY_LARGE[largeCode] ?? []}
          values={formData.businessCategorySmallCodes.filter((c) =>
            (BUSINESS_CATEGORY_SMALL_OPTIONS_BY_LARGE[largeCode] ?? []).some(
              (o) => o.value === c,
            ),
          )}
          onChange={(selected) =>
            handleSmallCategoryMultiSelectForLarge(largeCode, selected)
          }
        />
      ))}

      <TextAreaField
        id="specialties"
        label="得意分野"
        value={formData.specialties}
        onChange={(v) => handleChange('specialties', v)}
        error={errors.specialties}
        maxLength={2000}
        placeholder="住宅リフォーム、木造建築..."
      />

      <TextAreaField
        id="strengths"
        label="強み・こだわり"
        value={formData.strengths}
        onChange={(v) => handleChange('strengths', v)}
        error={errors.strengths}
        maxLength={2000}
        placeholder="創業50年の信頼と実績..."
      />

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full rounded-lg bg-brand-primary px-4 py-3 text-base font-medium text-white hover:bg-brand-primary-hover disabled:bg-brand-primary/50"
      >
        {isSubmitting ? '保存中...' : '保存'}
      </button>
    </form>
  )
}

function TextField({
  id,
  label,
  required,
  value,
  onChange,
  error,
  maxLength,
  placeholder,
  helpText,
  helpTextTone,
  onBlur,
  inputMode,
}: {
  id: string
  label: string
  required?: boolean
  value: string
  onChange: (v: string) => void
  error?: string
  maxLength: number
  placeholder?: string
  helpText?: string
  helpTextTone?: 'default' | 'warning' | 'error'
  onBlur?: () => void
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode']
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1 block text-sm font-medium text-stone-700"
      >
        {label}
        {required && <span className="text-red-500"> *</span>}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        inputMode={inputMode}
        maxLength={maxLength}
        placeholder={placeholder}
        className={`w-full rounded-md border px-4 py-3 text-base focus:outline-none focus:ring-1 ${
          error
            ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
            : 'border-stone-300 focus:border-brand-primary focus:ring-brand-primary'
        }`}
      />
      {helpText && (
        <p
          className={`mt-1 text-xs ${
            helpTextTone === 'error'
              ? 'text-red-600'
              : helpTextTone === 'warning'
                ? 'text-amber-700'
                : 'text-stone-500'
          }`}
        >
          {helpText}
        </p>
      )}
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  )
}

function NumberTextField({
  id,
  label,
  value,
  onChange,
  error,
  placeholder,
  suffix,
  step,
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  error?: string
  placeholder?: string
  suffix?: string
  step?: string
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-stone-700">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="number"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          step={step}
          placeholder={placeholder}
          className={`w-full rounded-md border px-4 py-3 text-base focus:outline-none focus:ring-1 ${
            error
              ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
              : 'border-stone-300 focus:border-brand-primary focus:ring-brand-primary'
          }`}
        />
        {suffix && <span className="whitespace-nowrap text-sm text-stone-600">{suffix}</span>}
      </div>
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  )
}

function TextAreaField({
  id,
  label,
  value,
  onChange,
  error,
  maxLength,
  placeholder,
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  error?: string
  maxLength: number
  placeholder?: string
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1 block text-sm font-medium text-stone-700"
      >
        {label}
      </label>
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={maxLength}
        placeholder={placeholder}
        rows={4}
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

function SectionTitle({ title }: { title: string }) {
  return <h3 className="border-t border-stone-200 pt-5 text-base font-bold text-stone-900">{title}</h3>
}

function MultiSelectDropdownField({
  label,
  helperText,
  options,
  values,
  onChange,
}: {
  label: string
  helperText?: string
  options: Array<{ value: string; label: string }>
  values: string[]
  onChange: (selected: string[]) => void
}) {
  if (options.length === 0) return null

  const size = Math.min(12, Math.max(4, options.length))

  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-stone-700">{label}</label>
      {helperText ? <p className="mb-2 text-xs text-stone-500">{helperText}</p> : null}
      <select
        multiple
        size={size}
        value={values}
        onChange={(e) => {
          const selected = Array.from(e.target.selectedOptions, (o) => o.value)
          onChange(selected)
        }}
        className="w-full rounded-md border border-stone-300 bg-white px-2 py-2 text-base text-stone-900 focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary min-h-[10rem]"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  )
}
