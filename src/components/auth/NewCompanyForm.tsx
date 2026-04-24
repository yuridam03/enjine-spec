'use client'

import { useCallback, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { InitialConsentSection } from './InitialConsentSection'
import {
  formatCompanyAddress,
  formatCompanyContactInfo,
} from '@/lib/companies/contact-address'
import {
  applyPostalCodeLookupAutofill,
  fetchPostalCodeLookup,
  normalizePostalCodeDigits,
  type PostalCodeAutofillFields,
} from '@/lib/companies/postal-code'
import {
  createInitialConsentState,
  validateInitialConsents,
  type InitialConsentErrors,
  type InitialConsentKey,
} from './initialConsent'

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
}

interface FormErrors {
  name?: string
  prefecture?: string
  city?: string
  streetAddress?: string
  contactPhone?: string
  contactEmail?: string
}

interface NewCompanyFormProps {
  referralCode?: string
}

type PostalCodeNoticeTone = 'default' | 'warning' | 'error'

const EMPTY_AUTOFILLED_ADDRESS: PostalCodeAutofillFields = {
  prefecture: '',
  city: '',
  streetAddress: '',
}

export function NewCompanyForm({ referralCode }: NewCompanyFormProps) {
  const router = useRouter()
  const [formData, setFormData] = useState<FormData>({
    name: '',
    postalCode: '',
    prefecture: '',
    city: '',
    streetAddress: '',
    building: '',
    contactPhone: '',
    contactEmail: '',
    contactPerson: '',
    contactNotes: '',
    constructionLicenseNumber: '',
  })
  const [consents, setConsents] = useState(createInitialConsentState)
  const [consentErrors, setConsentErrors] = useState<InitialConsentErrors>({})
  const [errors, setErrors] = useState<FormErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isPostalCodeLookupLoading, setIsPostalCodeLookupLoading] = useState(false)
  const [postalCodeNotice, setPostalCodeNotice] = useState<{
    tone: PostalCodeNoticeTone
    text: string
  } | null>(null)
  const postalCodeLookupRef = useRef<string | null>(null)
  const postalCodeLookupRequestIdRef = useRef(0)
  const lastAutofilledAddressRef =
    useRef<PostalCodeAutofillFields>(EMPTY_AUTOFILLED_ADDRESS)

  const validate = useCallback((): boolean => {
    const newErrors: FormErrors = {}
    const newConsentErrors = validateInitialConsents(consents)
    if (!formData.name.trim()) newErrors.name = '企業名を入力してください'
    if (!formData.prefecture.trim()) newErrors.prefecture = '都道府県を入力してください'
    if (!formData.city.trim()) newErrors.city = '市区町村を入力してください'
    if (!formData.streetAddress.trim())
      newErrors.streetAddress = '町名・番地を入力してください'
    if (!formData.contactPhone.trim() && !formData.contactEmail.trim()) {
      newErrors.contactPhone = '電話番号またはメールアドレスを入力してください'
      newErrors.contactEmail = '電話番号またはメールアドレスを入力してください'
    }

    setErrors(newErrors)
    setConsentErrors(newConsentErrors)
    return (
      Object.keys(newErrors).length === 0 &&
      Object.keys(newConsentErrors).length === 0
    )
  }, [consents, formData])

  const lookupPostalCode = useCallback(
    async (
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

          return {
            ...prev,
            postalCode: lookup.postalCode,
            prefecture: next.prefecture,
            city: next.city,
            streetAddress: next.streetAddress,
          }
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
    },
    [],
  )

  const handleChange = (field: keyof FormData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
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

  const handleConsentToggle = (key: InitialConsentKey, checked: boolean) => {
    setConsents((prev) => ({ ...prev, [key]: checked }))
    setConsentErrors((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
    setServerError(null)
  }

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault()
      if (isSubmitting) return
      if (!validate()) return

      setIsSubmitting(true)
      setServerError(null)

      try {
        const res = await fetch('/api/companies', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: formData.name.trim(),
            address: formatCompanyAddress({
              prefecture: formData.prefecture,
              city: formData.city,
              streetAddress: formData.streetAddress,
              building: formData.building,
            }),
            contactInfo: formatCompanyContactInfo({
              contactPhone: formData.contactPhone,
              contactEmail: formData.contactEmail,
              contactPerson: formData.contactPerson,
              contactNotes: formData.contactNotes,
            }),
            postalCode: formData.postalCode.trim() || undefined,
            prefecture: formData.prefecture.trim() || undefined,
            city: formData.city.trim() || undefined,
            streetAddress: formData.streetAddress.trim() || undefined,
            building: formData.building.trim() || undefined,
            contactPhone: formData.contactPhone.trim() || undefined,
            contactEmail: formData.contactEmail.trim() || undefined,
            contactPerson: formData.contactPerson.trim() || undefined,
            contactNotes: formData.contactNotes.trim() || undefined,
            constructionLicenseNumber:
              formData.constructionLicenseNumber.trim() || undefined,
            referralCode: referralCode || undefined,
          }),
        })

        if (res.ok) {
          router.refresh()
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
            setErrors(fieldErrors)
          } else {
            setServerError(data.error || 'バリデーションエラーが発生しました')
          }
        } else if (res.status === 401 || res.status === 403) {
          window.location.href = '/auth/login'
        } else {
          setServerError('エラーが発生しました。再度お試しください')
        }
      } catch {
        setServerError('通信エラーが発生しました')
      } finally {
        setIsSubmitting(false)
      }
    },
    [formData, isSubmitting, referralCode, router, validate],
  )

  return (
    <div className="space-y-4">
      <h2 className="text-center text-lg font-bold text-stone-900">
        企業情報を入力
      </h2>
      <p className="text-center text-sm text-stone-600">
        企業の基本情報を入力してください
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="companyName"
            className="mb-1 block text-sm font-medium text-stone-700"
          >
            企業名 <span className="text-red-500">*</span>
          </label>
          <input
            id="companyName"
            type="text"
            value={formData.name}
            onChange={(e) => handleChange('name', e.target.value)}
            maxLength={100}
            placeholder="株式会社〇〇建設"
            className={`w-full rounded-md border px-4 py-3 text-base focus:ring-1 focus:outline-none ${
              errors.name
                ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
                : 'border-stone-300 focus:border-brand-primary focus:ring-brand-primary'
            }`}
          />
          {errors.name && (
            <p className="mt-1 text-sm text-red-600">{errors.name}</p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="postalCode"
              className="mb-1 block text-sm font-medium text-stone-700"
            >
              郵便番号
            </label>
            <input
              id="postalCode"
              type="text"
              inputMode="numeric"
              value={formData.postalCode}
              onChange={(e) => handleChange('postalCode', e.target.value)}
              onBlur={() =>
                void lookupPostalCode(formData.postalCode, {
                  showInvalidMessage: true,
                })
              }
              maxLength={8}
              placeholder="150-0001"
              className="w-full rounded-md border border-stone-300 px-4 py-3 text-base focus:border-brand-primary focus:ring-1 focus:ring-brand-primary focus:outline-none"
            />
            <p
              className={`mt-1 text-sm ${
                postalCodeNotice?.tone === 'error'
                  ? 'text-red-600'
                  : postalCodeNotice?.tone === 'warning'
                    ? 'text-amber-700'
                    : 'text-stone-500'
              }`}
            >
              {isPostalCodeLookupLoading
                ? '郵便番号から住所を検索しています'
                : postalCodeNotice?.text ??
                  '入力すると都道府県・市区町村・町域を補完します'}
            </p>
          </div>
        </div>

        <div>
          <label
            htmlFor="prefecture"
            className="mb-1 block text-sm font-medium text-stone-700"
          >
            都道府県 <span className="text-red-500">*</span>
          </label>
          <input
            id="prefecture"
            type="text"
            value={formData.prefecture}
            onChange={(e) => handleChange('prefecture', e.target.value)}
            maxLength={10}
            placeholder="東京都"
            className={`w-full rounded-md border px-4 py-3 text-base focus:ring-1 focus:outline-none ${
              errors.prefecture
                ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
                : 'border-stone-300 focus:border-brand-primary focus:ring-brand-primary'
            }`}
          />
          {errors.prefecture && (
            <p className="mt-1 text-sm text-red-600">{errors.prefecture}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="city"
            className="mb-1 block text-sm font-medium text-stone-700"
          >
            市区町村 <span className="text-red-500">*</span>
          </label>
          <input
            id="city"
            type="text"
            value={formData.city}
            onChange={(e) => handleChange('city', e.target.value)}
            maxLength={100}
            placeholder="渋谷区"
            className={`w-full rounded-md border px-4 py-3 text-base focus:ring-1 focus:outline-none ${
              errors.city
                ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
                : 'border-stone-300 focus:border-brand-primary focus:ring-brand-primary'
            }`}
          />
          {errors.city && (
            <p className="mt-1 text-sm text-red-600">{errors.city}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="streetAddress"
            className="mb-1 block text-sm font-medium text-stone-700"
          >
            町名・番地 <span className="text-red-500">*</span>
          </label>
          <input
            id="streetAddress"
            type="text"
            value={formData.streetAddress}
            onChange={(e) => handleChange('streetAddress', e.target.value)}
            maxLength={300}
            placeholder="神宮前1-2-3"
            className={`w-full rounded-md border px-4 py-3 text-base focus:ring-1 focus:outline-none ${
              errors.streetAddress
                ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
                : 'border-stone-300 focus:border-brand-primary focus:ring-brand-primary'
            }`}
          />
          {errors.streetAddress && (
            <p className="mt-1 text-sm text-red-600">{errors.streetAddress}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="building"
            className="mb-1 block text-sm font-medium text-stone-700"
          >
            建物名
          </label>
          <input
            id="building"
            type="text"
            value={formData.building}
            onChange={(e) => handleChange('building', e.target.value)}
            maxLength={200}
            placeholder="○○ビル 5F"
            className="w-full rounded-md border border-stone-300 px-4 py-3 text-base focus:border-brand-primary focus:ring-1 focus:ring-brand-primary focus:outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="contactPhone"
              className="mb-1 block text-sm font-medium text-stone-700"
            >
              電話番号
            </label>
            <input
              id="contactPhone"
              type="text"
              value={formData.contactPhone}
              onChange={(e) => handleChange('contactPhone', e.target.value)}
              placeholder="03-1234-5678"
              className={`w-full rounded-md border px-4 py-3 text-base focus:ring-1 focus:outline-none ${
                errors.contactPhone
                  ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
                  : 'border-stone-300 focus:border-brand-primary focus:ring-brand-primary'
              }`}
            />
            {errors.contactPhone && (
              <p className="mt-1 text-sm text-red-600">{errors.contactPhone}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="contactEmail"
              className="mb-1 block text-sm font-medium text-stone-700"
            >
              メールアドレス
            </label>
            <input
              id="contactEmail"
              type="email"
              value={formData.contactEmail}
              onChange={(e) => handleChange('contactEmail', e.target.value)}
              placeholder="example@company.jp"
              className={`w-full rounded-md border px-4 py-3 text-base focus:ring-1 focus:outline-none ${
                errors.contactEmail
                  ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
                  : 'border-stone-300 focus:border-brand-primary focus:ring-brand-primary'
              }`}
            />
            {errors.contactEmail && (
              <p className="mt-1 text-sm text-red-600">{errors.contactEmail}</p>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor="contactPerson"
            className="mb-1 block text-sm font-medium text-stone-700"
          >
            担当者名
          </label>
          <input
            id="contactPerson"
            type="text"
            value={formData.contactPerson}
            onChange={(e) => handleChange('contactPerson', e.target.value)}
            maxLength={100}
            placeholder="山田 太郎"
            className="w-full rounded-md border border-stone-300 px-4 py-3 text-base focus:border-brand-primary focus:ring-1 focus:ring-brand-primary focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="contactNotes"
            className="mb-1 block text-sm font-medium text-stone-700"
          >
            連絡先備考
          </label>
          <textarea
            id="contactNotes"
            value={formData.contactNotes}
            onChange={(e) => handleChange('contactNotes', e.target.value)}
            maxLength={500}
            rows={3}
            placeholder="受付時間など"
            className="w-full rounded-md border border-stone-300 px-4 py-3 text-base focus:border-brand-primary focus:ring-1 focus:ring-brand-primary focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="licenseNumber"
            className="mb-1 block text-sm font-medium text-stone-700"
          >
            建設業許可番号（任意）
          </label>
          <input
            id="licenseNumber"
            type="text"
            value={formData.constructionLicenseNumber}
            onChange={(e) =>
              handleChange('constructionLicenseNumber', e.target.value)
            }
            maxLength={50}
            placeholder="例: 国土交通大臣許可 第〇〇号"
            className="w-full rounded-md border border-stone-300 px-4 py-3 text-base focus:border-brand-primary focus:ring-1 focus:ring-brand-primary focus:outline-none"
          />
        </div>

        <InitialConsentSection
          consents={consents}
          errors={consentErrors}
          onToggle={handleConsentToggle}
        />

        {serverError && (
          <p className="text-sm text-red-600">{serverError}</p>
        )}

        <div className="rounded-md border border-amber-200 bg-amber-50 p-3">
          <p className="text-sm text-amber-800">
            ※ 登録後、運営による審査があります（仮登録状態）
          </p>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-md bg-green-600 py-3 text-base font-semibold text-white transition-colors hover:bg-green-700 disabled:cursor-not-allowed disabled:bg-stone-400"
        >
          {isSubmitting ? '登録中...' : '登録する'}
        </button>
      </form>
    </div>
  )
}
