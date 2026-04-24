'use client'

import { useState } from 'react'
import { BadgeApplicationForm } from './BadgeApplicationForm'
import { getInsuranceFormConfig } from '@/lib/badges/form-configs'

interface InsuranceFormProps {
  onSubmitSuccess?: () => void
}

type InsuranceStep = 'select' | 'corporate' | 'sole_proprietor'

/**
 * Insurance badge application form with 2-path selection:
 * 1. Select: Corporate or Sole Proprietor
 * 2. Show the appropriate form based on selection
 *
 * The generic BadgeApplicationForm is reused for both paths,
 * with different configs (corporate = no docs, sole_proprietor = docs required).
 * verificationType is injected into formData automatically.
 */
export function InsuranceForm({ onSubmitSuccess }: InsuranceFormProps) {
  const [step, setStep] = useState<InsuranceStep>('select')

  if (step === 'select') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-stone-900">保険加入バッジの申請</h2>
          <p className="mt-1 text-sm text-stone-600">
            申請区分を選択してください。法人と一人親方では確認方法が異なります。
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Corporate card */}
          <button
            type="button"
            onClick={() => setStep('corporate')}
            className="text-left p-6 bg-white border-2 border-stone-200 rounded-lg hover:border-brand-primary hover:shadow-md transition-all group"
          >
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
                <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                </svg>
              </div>
              <h3 className="text-base font-bold text-stone-900 group-hover:text-brand-primary">
                法人として申請
              </h3>
            </div>
            <p className="text-sm text-stone-600">
              社会保険（厚生年金・健康保険）および労働保険（労災・雇用）の適用事業所として確認します。
              運営が政府検索システムで照合します。
            </p>
            <p className="mt-2 text-xs text-stone-400">書類アップロード不要</p>
          </button>

          {/* Sole proprietor card */}
          <button
            type="button"
            onClick={() => setStep('sole_proprietor')}
            className="text-left p-6 bg-white border-2 border-stone-200 rounded-lg hover:border-brand-primary hover:shadow-md transition-all group"
          >
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center">
                <svg className="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              </div>
              <h3 className="text-base font-bold text-stone-900 group-hover:text-brand-primary">
                一人親方として申請
              </h3>
            </div>
            <p className="text-sm text-stone-600">
              労災保険特別加入の証明書を提出します。
              特別加入団体が発行する加入証明書をアップロードしてください。
            </p>
            <p className="mt-2 text-xs text-stone-400">証明書のアップロードが必要</p>
          </button>
        </div>
      </div>
    )
  }

  const isSoleProprietor = step === 'sole_proprietor'
  const config = getInsuranceFormConfig(isSoleProprietor)

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => setStep('select')}
        className="text-sm text-stone-600 hover:text-stone-900"
      >
        &larr; 申請区分の選択に戻る
      </button>

      <InsuranceFormWrapper
        config={config}
        verificationType={step}
        onSubmitSuccess={onSubmitSuccess}
      />
    </div>
  )
}

/**
 * Wraps BadgeApplicationForm to inject verificationType into formData on submit.
 * This ensures the API receives the correct path identifier.
 */
function InsuranceFormWrapper({
  config,
  verificationType,
  onSubmitSuccess,
}: {
  config: ReturnType<typeof getInsuranceFormConfig>
  verificationType: 'corporate' | 'sole_proprietor'
  onSubmitSuccess?: () => void
}) {
  return (
    <BadgeApplicationForm
      config={config}
      onSubmitSuccess={onSubmitSuccess}
      extraFormData={{ verificationType }}
    />
  )
}
