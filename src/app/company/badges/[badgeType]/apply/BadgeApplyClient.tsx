'use client'

import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { BadgeApplicationForm } from '@/components/badges/BadgeApplicationForm'
import { ConstructionLicenseForm } from '@/components/badges/ConstructionLicenseForm'
import { InsuranceForm } from '@/components/badges/InsuranceForm'
import { BADGE_FORM_CONFIGS } from '@/lib/badges/form-configs'
import type { NewBadgeType } from '@/types/domain'

interface BadgeApplyClientProps {
  badgeType: NewBadgeType
}

export function BadgeApplyClient({ badgeType }: BadgeApplyClientProps) {
  const router = useRouter()
  const config = BADGE_FORM_CONFIGS[badgeType]
  const handleSuccess = () => {
    setTimeout(() => router.push('/company/badges'), 2000)
  }

  return (
    <div>
      <div className="mb-6">
        <Link
          href="/company/badges"
          className="text-sm text-stone-600 hover:text-stone-900"
        >
          &larr; バッジ管理に戻る
        </Link>
      </div>

      {badgeType === 'construction_license' ? (
        <ConstructionLicenseForm onSubmitSuccess={handleSuccess} />
      ) : badgeType === 'insurance' ? (
        <InsuranceForm onSubmitSuccess={handleSuccess} />
      ) : (
        <BadgeApplicationForm config={config} onSubmitSuccess={handleSuccess} />
      )}
    </div>
  )
}
