export const INITIAL_CONSENT_ITEMS = [
  {
    key: 'jobMatching',
    label:
      '求人掲載企業・求職者への紹介のために、求職者情報または求人情報を提供すること',
  },
  {
    key: 'partnerServices',
    label:
      'ユーザーの興味のある他社サービスの案内のため、当該サービス提供会社にユーザー情報を提供すること',
  },
] as const

export type InitialConsentKey = (typeof INITIAL_CONSENT_ITEMS)[number]['key']

export type InitialConsentState = Record<InitialConsentKey, boolean>

export type InitialConsentErrors = Partial<Record<InitialConsentKey, string>>

export const INITIAL_CONSENT_SECTION_ERROR = '同意事項を確認してください'
export const INITIAL_CONSENT_REQUIRED_ERROR = 'この同意は必須です'

export function createInitialConsentState(): InitialConsentState {
  return {
    jobMatching: false,
    partnerServices: false,
  }
}

export function validateInitialConsents(
  consents: InitialConsentState,
): InitialConsentErrors {
  const errors: InitialConsentErrors = {}

  for (const item of INITIAL_CONSENT_ITEMS) {
    if (!consents[item.key]) {
      errors[item.key] = INITIAL_CONSENT_REQUIRED_ERROR
    }
  }

  return errors
}
