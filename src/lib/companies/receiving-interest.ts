export type ReceivingInterest = 'urgent' | 'soon' | 'if_timing'

export const RECEIVING_INTEREST_LABELS: Record<ReceivingInterest, string> = {
  urgent: '今すぐ欲しい',
  soon: '少し先で欲しい',
  if_timing: 'タイミング合えば',
}

export const RECEIVING_INTEREST_OPTIONS = [
  { value: 'urgent', label: RECEIVING_INTEREST_LABELS.urgent },
  { value: 'soon', label: RECEIVING_INTEREST_LABELS.soon },
  { value: 'if_timing', label: RECEIVING_INTEREST_LABELS.if_timing },
] as const

export function getReceivingInterestLabel(value: string | null | undefined): string | null {
  if (!value) return null
  return RECEIVING_INTEREST_LABELS[value as ReceivingInterest] ?? null
}
