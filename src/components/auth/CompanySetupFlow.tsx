'use client'

import { useState } from 'react'
import { CompanySelectionStep } from './CompanySelectionStep'
import { InviteCodeForm } from './InviteCodeForm'
import { NewCompanyForm } from './NewCompanyForm'
import { CheckIcon } from '@/components/ui/icons'

type Step = 'selection' | 'invite' | 'new-company'

interface CompanySetupFlowProps {
  referralCode?: string
}

export function CompanySetupFlow({ referralCode }: CompanySetupFlowProps) {
  const [step, setStep] = useState<Step>('selection')

  return (
    <div className="space-y-6">
      {/* Step indicator */}
      <div className="flex items-center justify-center gap-2 text-sm text-stone-500">
        <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700">
          SMS認証 <CheckIcon className="w-3.5 h-3.5 inline" />
        </span>
        <span className="text-stone-300">→</span>
        <span className="rounded-full bg-brand-primary-light px-3 py-1 text-xs font-medium text-brand-primary">
          企業設定
        </span>
      </div>

      {step === 'selection' && (
        <CompanySelectionStep
          onSelectJoin={() => setStep('invite')}
          onSelectNew={() => setStep('new-company')}
        />
      )}

      {step === 'invite' && (
        <>
          <InviteCodeForm />
          <div className="text-center">
            <button
              onClick={() => setStep('selection')}
              className="text-sm text-stone-500 hover:text-stone-700 hover:underline"
            >
              戻る
            </button>
          </div>
        </>
      )}

      {step === 'new-company' && (
        <>
          <NewCompanyForm referralCode={referralCode} />
          <div className="text-center">
            <button
              onClick={() => setStep('selection')}
              className="text-sm text-stone-500 hover:text-stone-700 hover:underline"
            >
              戻る
            </button>
          </div>
        </>
      )}
    </div>
  )
}
