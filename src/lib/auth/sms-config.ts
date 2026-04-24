export function isSmsVerificationBypassEnabled(): boolean {
  return process.env.SMS_VERIFICATION_BYPASS === 'true'
}

export function getSmsBypassCode(): string {
  return process.env.SMS_BYPASS_CODE?.trim() || '000000'
}
