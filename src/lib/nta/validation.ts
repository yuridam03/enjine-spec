/**
 * Corporate number (法人番号) validation
 *
 * 13-digit number where the first digit is a check digit.
 * Formula: checkDigit = 9 - (P mod 9)
 *   P = sum of Q_i * p_(n+1-i) for i=1..12
 *   Q_i = 1 if i is odd, 2 if i is even
 *   p_i = digit at position i (2nd to 13th digit of the corporate number)
 */

export function validateCorporateNumber(corporateNumber: string): {
  valid: boolean
  error?: string
} {
  if (!/^\d{13}$/.test(corporateNumber)) {
    return { valid: false, error: '法人番号は13桁の数字で入力してください' }
  }

  const digits = corporateNumber.split('').map(Number)
  const checkDigit = digits[0]
  const body = digits.slice(1) // 2nd to 13th digits

  let sum = 0
  for (let i = 0; i < 12; i++) {
    const qi = i % 2 === 0 ? 1 : 2
    sum += qi * body[11 - i]
  }

  const expected = 9 - (sum % 9)
  if (checkDigit !== expected) {
    return { valid: false, error: '法人番号のチェックディジットが不正です' }
  }

  return { valid: true }
}
