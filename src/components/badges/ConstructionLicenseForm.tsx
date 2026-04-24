'use client'

import { useState, useMemo } from 'react'
import { DocumentUpload } from './DocumentUpload'
import {
  AUTHORITY_CODES,
  LICENSE_TYPE_CATEGORIES,
  normalizeConstructionLicenseInput,
  validateConstructionLicenseInput,
  formatLicenseDisplay,
  constructionLicenseBadgeConfig,
} from '@/lib/badges/construction-license'
import type { ConstructionLicenseApplicationData } from '@/types/domain'

interface ConstructionLicenseFormProps {
  onSubmitSuccess?: () => void
}

export function ConstructionLicenseForm({ onSubmitSuccess }: ConstructionLicenseFormProps) {
  // ── Form state ──────────────────────────────────────
  const [authorityType, setAuthorityType] = useState<'minister' | 'governor' | ''>('')
  const [prefectureCode, setPrefectureCode] = useState('')
  const [licenseCategory, setLicenseCategory] = useState<'general' | 'special' | ''>('')
  const [licenseYear, setLicenseYear] = useState('')
  const [licenseNumber, setLicenseNumber] = useState('')
  const [selectedTypes, setSelectedTypes] = useState<string[]>([])
  const [typeFilter, setTypeFilter] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  // ── Derived values ──────────────────────────────────
  const authorityCode = authorityType === 'minister' ? '00' : prefectureCode

  const preview = useMemo(() => {
    if (!authorityCode || !licenseCategory || !licenseYear || !licenseNumber) return null
    try {
      const normalized = normalizeConstructionLicenseInput({
        authorityCode,
        licenseCategory: licenseCategory as 'general' | 'special',
        licenseYear,
        licenseNumber,
        licensedTypes: selectedTypes,
      })
      return formatLicenseDisplay(normalized)
    } catch {
      return null
    }
  }, [authorityCode, licenseCategory, licenseYear, licenseNumber, selectedTypes])

  const filteredCategories = useMemo(() => {
    if (!typeFilter.trim()) return LICENSE_TYPE_CATEGORIES
    const q = typeFilter.trim()
    const result: Record<string, string[]> = {}
    for (const [cat, types] of Object.entries(LICENSE_TYPE_CATEGORIES)) {
      const matched = types.filter((t) => t.includes(q))
      if (matched.length > 0) result[cat] = matched
    }
    return result
  }, [typeFilter])

  // ── Handlers ────────────────────────────────────────
  function toggleType(type: string) {
    setSelectedTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type],
    )
    setErrors((prev) => {
      const next = { ...prev }
      delete next['licensedTypes']
      return next
    })
  }

  function validate(): boolean {
    const newErrors: Record<string, string> = {}

    if (!authorityType) {
      newErrors['authorityType'] = '許可権者を選択してください'
    } else if (authorityType === 'governor' && !prefectureCode) {
      newErrors['prefectureCode'] = '都道府県を選択してください'
    }

    if (!licenseCategory) {
      newErrors['licenseCategory'] = '許可の種別を選択してください'
    }

    if (!licenseYear.trim()) {
      newErrors['licenseYear'] = '年度を入力してください'
    }

    if (!licenseNumber.trim()) {
      newErrors['licenseNumber'] = '許可番号を入力してください'
    }

    if (selectedTypes.length === 0) {
      newErrors['licensedTypes'] = '許可業種を1つ以上選択してください'
    }

    // Run validation on normalized data
    if (!newErrors['authorityType'] && !newErrors['prefectureCode'] &&
        !newErrors['licenseCategory'] && !newErrors['licenseYear'] &&
        !newErrors['licenseNumber'] && !newErrors['licensedTypes']) {
      const normalized = normalizeConstructionLicenseInput({
        authorityCode,
        licenseCategory: licenseCategory as 'general' | 'special',
        licenseYear,
        licenseNumber,
        licensedTypes: selectedTypes,
      })
      const result = validateConstructionLicenseInput(normalized)
      if (!result.valid) {
        for (const err of result.errors) {
          if (err.includes('許可権者')) newErrors['authorityType'] = err
          else if (err.includes('年度')) newErrors['licenseYear'] = err
          else if (err.includes('許可番号') || err.includes('6桁')) newErrors['licenseNumber'] = err
          else if (err.includes('業種')) newErrors['licensedTypes'] = err
          else newErrors['_general'] = err
        }
      }
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!validate()) return

    setSubmitting(true)
    setSubmitError(null)

    const normalized = normalizeConstructionLicenseInput({
      authorityCode,
      licenseCategory: licenseCategory as 'general' | 'special',
      licenseYear,
      licenseNumber,
      licensedTypes: selectedTypes,
    })

    const applicationData: ConstructionLicenseApplicationData = normalized

    const formData = new FormData()
    formData.append('badgeType', 'construction_license')
    formData.append('formData', JSON.stringify(applicationData))
    for (const file of files) {
      formData.append('documents', file)
    }

    try {
      const res = await fetch('/api/badge-applications', {
        method: 'POST',
        body: formData,
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || '申請に失敗しました')
      }

      setSubmitted(true)
      onSubmitSuccess?.()
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : '申請に失敗しました')
    } finally {
      setSubmitting(false)
    }
  }

  // ── Success state ──────────────────────────────────
  if (submitted) {
    return (
      <div className="text-center py-8">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-green-100 rounded-full mb-4">
          <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h3 className="text-lg font-bold text-stone-900">申請が完了しました</h3>
        <p className="mt-2 text-sm text-stone-600">
          管理者が国交省の検索システムで照合を行います。審査結果はアプリ内通知でお知らせします。
        </p>
      </div>
    )
  }

  // ── Form ───────────────────────────────────────────
  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-stone-900">
          {constructionLicenseBadgeConfig.title}
        </h2>
        <p className="mt-1 text-sm text-stone-600">
          {constructionLicenseBadgeConfig.description}
        </p>
      </div>

      {/* 許可権者 */}
      <div>
        <label className="block text-sm font-medium text-stone-700 mb-2">
          許可権者 <span className="text-red-500">*</span>
        </label>
        <div className="flex gap-4 mb-2">
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="radio"
              name="authorityType"
              value="minister"
              checked={authorityType === 'minister'}
              onChange={() => {
                setAuthorityType('minister')
                setPrefectureCode('')
                setErrors((prev) => {
                  const next = { ...prev }
                  delete next['authorityType']
                  delete next['prefectureCode']
                  return next
                })
              }}
              className="accent-brand-primary"
            />
            国土交通大臣
          </label>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="radio"
              name="authorityType"
              value="governor"
              checked={authorityType === 'governor'}
              onChange={() => {
                setAuthorityType('governor')
                setErrors((prev) => {
                  const next = { ...prev }
                  delete next['authorityType']
                  return next
                })
              }}
              className="accent-brand-primary"
            />
            都道府県知事
          </label>
        </div>

        {authorityType === 'governor' && (
          <select
            value={prefectureCode}
            onChange={(e) => {
              setPrefectureCode(e.target.value)
              setErrors((prev) => {
                const next = { ...prev }
                delete next['prefectureCode']
                return next
              })
            }}
            className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary"
          >
            <option value="">都道府県を選択</option>
            {Object.entries(AUTHORITY_CODES)
              .filter(([code]) => code !== '00')
              .map(([code, name]) => (
                <option key={code} value={code}>
                  {name.replace('知事', '')}
                </option>
              ))}
          </select>
        )}

        {(errors['authorityType'] || errors['prefectureCode']) && (
          <p className="mt-1 text-sm text-red-600">
            {errors['authorityType'] || errors['prefectureCode']}
          </p>
        )}
      </div>

      {/* 種別 */}
      <div>
        <label className="block text-sm font-medium text-stone-700 mb-2">
          許可の種別 <span className="text-red-500">*</span>
        </label>
        <div className="flex gap-4">
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="radio"
              name="licenseCategory"
              value="general"
              checked={licenseCategory === 'general'}
              onChange={() => {
                setLicenseCategory('general')
                setErrors((prev) => {
                  const next = { ...prev }
                  delete next['licenseCategory']
                  return next
                })
              }}
              className="accent-brand-primary"
            />
            一般建設業
          </label>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="radio"
              name="licenseCategory"
              value="special"
              checked={licenseCategory === 'special'}
              onChange={() => {
                setLicenseCategory('special')
                setErrors((prev) => {
                  const next = { ...prev }
                  delete next['licenseCategory']
                  return next
                })
              }}
              className="accent-brand-primary"
            />
            特定建設業
          </label>
        </div>
        {errors['licenseCategory'] && (
          <p className="mt-1 text-sm text-red-600">{errors['licenseCategory']}</p>
        )}
      </div>

      {/* 年度 */}
      <div>
        <label htmlFor="licenseYear" className="block text-sm font-medium text-stone-700 mb-1">
          年度（令和） <span className="text-red-500">*</span>
        </label>
        <input
          id="licenseYear"
          type="text"
          inputMode="numeric"
          maxLength={2}
          placeholder="例: 05"
          value={licenseYear}
          onChange={(e) => {
            setLicenseYear(e.target.value)
            setErrors((prev) => {
              const next = { ...prev }
              delete next['licenseYear']
              return next
            })
          }}
          className="w-32 px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary"
        />
        <p className="mt-1 text-xs text-stone-400">許可番号に記載の令和年号2桁</p>
        {errors['licenseYear'] && (
          <p className="mt-1 text-sm text-red-600">{errors['licenseYear']}</p>
        )}
      </div>

      {/* 許可番号 */}
      <div>
        <label htmlFor="licenseNumber" className="block text-sm font-medium text-stone-700 mb-1">
          許可番号 <span className="text-red-500">*</span>
        </label>
        <input
          id="licenseNumber"
          type="text"
          inputMode="numeric"
          maxLength={7}
          placeholder="例: 123456"
          value={licenseNumber}
          onChange={(e) => {
            setLicenseNumber(e.target.value)
            setErrors((prev) => {
              const next = { ...prev }
              delete next['licenseNumber']
              return next
            })
          }}
          className="w-48 px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary"
        />
        <p className="mt-1 text-xs text-stone-400">6桁の数字（全角数字は自動変換されます）</p>
        {errors['licenseNumber'] && (
          <p className="mt-1 text-sm text-red-600">{errors['licenseNumber']}</p>
        )}
      </div>

      {/* リアルタイムプレビュー */}
      {preview && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
          <p className="text-xs text-stone-500 mb-1">許可番号プレビュー</p>
          <p className="text-sm font-medium text-stone-900">{preview}</p>
        </div>
      )}

      {/* 許可業種 */}
      <div>
        <label className="block text-sm font-medium text-stone-700 mb-2">
          許可業種 <span className="text-red-500">*</span>
        </label>

        <input
          type="text"
          placeholder="業種を検索..."
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="w-full px-3 py-2 mb-3 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary"
        />

        <div className="border border-stone-200 rounded-lg p-3 max-h-64 overflow-y-auto space-y-4">
          {Object.entries(filteredCategories).map(([category, types]) => (
            <div key={category}>
              <p className="text-xs font-semibold text-stone-500 mb-1">{category}</p>
              <div className="flex flex-wrap gap-2">
                {types.map((type) => {
                  const isSelected = selectedTypes.includes(type)
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => toggleType(type)}
                      className={`px-2.5 py-1 text-xs rounded-full border transition-colors ${
                        isSelected
                          ? 'bg-brand-primary text-white border-brand-primary'
                          : 'bg-white text-stone-700 border-stone-300 hover:border-brand-primary'
                      }`}
                    >
                      {type}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
          {Object.keys(filteredCategories).length === 0 && (
            <p className="text-xs text-stone-400 text-center py-2">該当する業種がありません</p>
          )}
        </div>

        {selectedTypes.length > 0 && (
          <p className="mt-2 text-xs text-stone-600">
            選択中: {selectedTypes.join('、')}（{selectedTypes.length}種）
          </p>
        )}
        {errors['licensedTypes'] && (
          <p className="mt-1 text-sm text-red-600">{errors['licensedTypes']}</p>
        )}
      </div>

      {/* 許可証画像（任意） */}
      <div>
        <label className="block text-sm font-medium text-stone-700 mb-2">
          許可証の写し（任意）
        </label>
        <DocumentUpload
          maxFiles={constructionLicenseBadgeConfig.documentUpload.maxFiles}
          acceptedTypes={constructionLicenseBadgeConfig.documentUpload.acceptedTypes}
          instructions={constructionLicenseBadgeConfig.documentUpload.instructions}
          files={files}
          onFilesChange={setFiles}
          disabled={submitting}
        />
      </div>

      {/* Submit error */}
      {submitError && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3">
          <p className="text-sm text-red-700">{submitError}</p>
        </div>
      )}

      {/* General errors */}
      {errors['_general'] && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3">
          <p className="text-sm text-red-700">{errors['_general']}</p>
        </div>
      )}

      {/* Submit */}
      <button
        type="submit"
        disabled={submitting}
        className="w-full py-3 px-4 bg-brand-primary text-white font-medium rounded-lg hover:bg-brand-primary-dark transition-colors disabled:opacity-50"
      >
        {submitting ? '送信中...' : '申請する'}
      </button>
    </form>
  )
}
