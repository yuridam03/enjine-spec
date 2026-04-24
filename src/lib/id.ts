import { customAlphabet } from 'nanoid'

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
const generateRandom = customAlphabet(alphabet, 22)

export const ID_PREFIXES = {
  company: 'cmp',
  user: 'usr',
  constructionRecord: 'crec',
  userAvailability: 'uavl',
  project: 'prj',
  application: 'apl',
  chatRoom: 'chrm',
  message: 'msg',
  notification: 'ntf',
  review: 'rev',
  jobPosting: 'jpst',
  referral: 'rfrl',
  smsVerificationCode: 'sms',
  antiSocialCheck: 'asc',
  companyBadge: 'cbdg',
  badgeApplication: 'bapp',
  invoice: 'inv',
  invoiceItem: 'invitm',
  paymentRecord: 'pymnt',
  attribution: 'attr',
  attributionUserLink: 'atul',
  chatRoomReport: 'crpt',
  chatRoomClosureRequest: 'clsr',
} as const

type IdPrefix = (typeof ID_PREFIXES)[keyof typeof ID_PREFIXES]

export function generatePrefixedId(prefix: IdPrefix): string {
  return `${prefix}_${generateRandom()}`
}

const PREFIXED_ID_REGEX = /^[a-z]{3,6}_[A-Za-z0-9]{22}$/

export function isValidPrefixedId(value: string, expectedPrefix?: string): boolean {
  if (!PREFIXED_ID_REGEX.test(value)) return false
  if (expectedPrefix && !value.startsWith(expectedPrefix + '_')) return false
  return true
}

export function getIdPrefix(id: string): string | null {
  const match = id.match(/^([a-z]{3,6})_/)
  return match ? match[1] : null
}
