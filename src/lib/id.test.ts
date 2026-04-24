import { describe, it, expect } from 'vitest'
import { generatePrefixedId, isValidPrefixedId, getIdPrefix, ID_PREFIXES } from './id'

describe('ID_PREFIXES', () => {
  it('should have correct prefix values', () => {
    expect(ID_PREFIXES.company).toBe('cmp')
    expect(ID_PREFIXES.user).toBe('usr')
    expect(ID_PREFIXES.constructionRecord).toBe('crec')
    expect(ID_PREFIXES.userAvailability).toBe('uavl')
    expect(ID_PREFIXES.project).toBe('prj')
    expect(ID_PREFIXES.application).toBe('apl')
    expect(ID_PREFIXES.chatRoom).toBe('chrm')
    expect(ID_PREFIXES.message).toBe('msg')
    expect(ID_PREFIXES.notification).toBe('ntf')
    expect(ID_PREFIXES.review).toBe('rev')
    expect(ID_PREFIXES.jobPosting).toBe('jpst')
    expect(ID_PREFIXES.referral).toBe('rfrl')
    expect(ID_PREFIXES.smsVerificationCode).toBe('sms')
    expect(ID_PREFIXES.companyBadge).toBe('cbdg')
    expect(ID_PREFIXES.badgeApplication).toBe('bapp')
    expect(ID_PREFIXES.invoice).toBe('inv')
    expect(ID_PREFIXES.invoiceItem).toBe('invitm')
    expect(ID_PREFIXES.paymentRecord).toBe('pymnt')
    expect(ID_PREFIXES.attribution).toBe('attr')
    expect(ID_PREFIXES.attributionUserLink).toBe('atul')
  })
})

describe('generatePrefixedId', () => {
  it('should generate an ID with the correct prefix', () => {
    const id = generatePrefixedId('cmp')
    expect(id).toMatch(/^cmp_[A-Za-z0-9]{22}$/)
  })

  it('should generate an ID with 4-char prefix', () => {
    const id = generatePrefixedId('crec')
    expect(id).toMatch(/^crec_[A-Za-z0-9]{22}$/)
  })

  it('should generate badge IDs with correct prefixes', () => {
    const cbdgId = generatePrefixedId('cbdg')
    expect(cbdgId).toMatch(/^cbdg_[A-Za-z0-9]{22}$/)
    const bappId = generatePrefixedId('bapp')
    expect(bappId).toMatch(/^bapp_[A-Za-z0-9]{22}$/)
  })

  it('should generate invoice IDs with correct prefixes', () => {
    const invoiceId = generatePrefixedId('inv')
    expect(invoiceId).toMatch(/^inv_[A-Za-z0-9]{22}$/)
    const invoiceItemId = generatePrefixedId('invitm')
    expect(invoiceItemId).toMatch(/^invitm_[A-Za-z0-9]{22}$/)
    const paymentRecordId = generatePrefixedId('pymnt')
    expect(paymentRecordId).toMatch(/^pymnt_[A-Za-z0-9]{22}$/)
  })

  it('should generate attribution IDs with correct prefixes', () => {
    const attributionId = generatePrefixedId('attr')
    expect(attributionId).toMatch(/^attr_[A-Za-z0-9]{22}$/)
    const attributionUserLinkId = generatePrefixedId('atul')
    expect(attributionUserLinkId).toMatch(/^atul_[A-Za-z0-9]{22}$/)
  })

  it('should generate unique IDs', () => {
    const ids = new Set(Array.from({ length: 100 }, () => generatePrefixedId('usr')))
    expect(ids.size).toBe(100)
  })

  it('should only use base62 characters in random part', () => {
    for (let i = 0; i < 50; i++) {
      const id = generatePrefixedId('usr')
      const randomPart = id.split('_')[1]
      expect(randomPart).toMatch(/^[A-Za-z0-9]{22}$/)
    }
  })
})

describe('isValidPrefixedId', () => {
  it('should accept valid 3-char prefix IDs', () => {
    expect(isValidPrefixedId('cmp_7Ks9mRtXvL2nQpW4jH6bYa')).toBe(true)
    expect(isValidPrefixedId('usr_3Fp8qNwZ1kM5xTgD9cE0Rb')).toBe(true)
    expect(isValidPrefixedId('msg_6Hb3rNwY4kM8xSfE1cD0Tb')).toBe(true)
  })

  it('should accept valid 4-char prefix IDs', () => {
    expect(isValidPrefixedId('crec_5Hj2pLmN8wQ4rTgV1xYb0a')).toBe(true)
    expect(isValidPrefixedId('uavl_9Kd4sRtX6vL1nQpW3jH8Ya')).toBe(true)
    expect(isValidPrefixedId('jpst_7Mc6sQvY8wL1nPgW4jH0Za')).toBe(true)
    expect(isValidPrefixedId('cbdg_7Mc6sQvY8wL1nPgW4jH0Za')).toBe(true)
    expect(isValidPrefixedId('bapp_7Mc6sQvY8wL1nPgW4jH0Za')).toBe(true)
    expect(isValidPrefixedId('attr_7Mc6sQvY8wL1nPgW4jH0Za')).toBe(true)
    expect(isValidPrefixedId('atul_7Mc6sQvY8wL1nPgW4jH0Za')).toBe(true)
    expect(isValidPrefixedId('pymnt_7Mc6sQvY8wL1nPgW4jH0Za')).toBe(true)
    expect(isValidPrefixedId('invitm_7Mc6sQvY8wL1nPgW4jH0Za')).toBe(true)
  })

  it('should accept seed-style IDs', () => {
    expect(isValidPrefixedId('cmp_SEED000000000000000001')).toBe(true)
    expect(isValidPrefixedId('usr_SEED000000000000000001')).toBe(true)
  })

  it('should reject invalid formats', () => {
    expect(isValidPrefixedId('')).toBe(false)
    expect(isValidPrefixedId('invalid')).toBe(false)
    expect(isValidPrefixedId('cmp_')).toBe(false)
    expect(isValidPrefixedId('cmp_short')).toBe(false)
    expect(isValidPrefixedId('cmp_7Ks9mRtXvL2nQpW4jH6bYa!')).toBe(false) // special char
    expect(isValidPrefixedId('ab_7Ks9mRtXvL2nQpW4jH6bYaX')).toBe(false) // 2-char prefix
    expect(isValidPrefixedId('abcde_7Ks9mRtXvL2nQpW4jH6b')).toBe(false) // 5-char prefix
    expect(isValidPrefixedId('550e8400-e29b-41d4-a716-446655440000')).toBe(false) // UUID
  })

  it('should validate prefix when expectedPrefix is provided', () => {
    expect(isValidPrefixedId('cmp_7Ks9mRtXvL2nQpW4jH6bYa', 'cmp')).toBe(true)
    expect(isValidPrefixedId('cmp_7Ks9mRtXvL2nQpW4jH6bYa', 'usr')).toBe(false)
    expect(isValidPrefixedId('crec_5Hj2pLmN8wQ4rTgV1xYb0a', 'crec')).toBe(true)
    expect(isValidPrefixedId('crec_5Hj2pLmN8wQ4rTgV1xYb0a', 'cmp')).toBe(false)
  })
})

describe('getIdPrefix', () => {
  it('should extract prefix from valid IDs', () => {
    expect(getIdPrefix('cmp_7Ks9mRtXvL2nQpW4jH6bYa')).toBe('cmp')
    expect(getIdPrefix('usr_3Fp8qNwZ1kM5xTgD9cE0Rb')).toBe('usr')
    expect(getIdPrefix('crec_5Hj2pLmN8wQ4rTgV1xYb0a')).toBe('crec')
    expect(getIdPrefix('jpst_7Mc6sQvY8wL1nPgW4jH0Za')).toBe('jpst')
    expect(getIdPrefix('inv_7Ks9mRtXvL2nQpW4jH6bYa')).toBe('inv')
    expect(getIdPrefix('attr_7Ks9mRtXvL2nQpW4jH6bYa')).toBe('attr')
    expect(getIdPrefix('atul_7Ks9mRtXvL2nQpW4jH6bYa')).toBe('atul')
  })

  it('should return null for invalid IDs', () => {
    expect(getIdPrefix('')).toBeNull()
    expect(getIdPrefix('invalid')).toBeNull()
    expect(getIdPrefix('550e8400-e29b-41d4-a716-446655440000')).toBeNull()
  })
})
