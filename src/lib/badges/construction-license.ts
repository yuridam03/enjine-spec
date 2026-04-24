import type { BadgeFormConfig } from '@/components/badges/BadgeApplicationForm'
import type { ConstructionLicenseApplicationData } from '@/types/domain'

// ── 大臣知事コード（00: 大臣, 01-47: 各都道府県知事） ───────────────

export const AUTHORITY_CODES: Record<string, string> = {
  '00': '国土交通大臣',
  '01': '北海道知事',
  '02': '青森県知事',
  '03': '岩手県知事',
  '04': '宮城県知事',
  '05': '秋田県知事',
  '06': '山形県知事',
  '07': '福島県知事',
  '08': '茨城県知事',
  '09': '栃木県知事',
  '10': '群馬県知事',
  '11': '埼玉県知事',
  '12': '千葉県知事',
  '13': '東京都知事',
  '14': '神奈川県知事',
  '15': '新潟県知事',
  '16': '富山県知事',
  '17': '石川県知事',
  '18': '福井県知事',
  '19': '山梨県知事',
  '20': '長野県知事',
  '21': '岐阜県知事',
  '22': '静岡県知事',
  '23': '愛知県知事',
  '24': '三重県知事',
  '25': '滋賀県知事',
  '26': '京都府知事',
  '27': '大阪府知事',
  '28': '兵庫県知事',
  '29': '奈良県知事',
  '30': '和歌山県知事',
  '31': '鳥取県知事',
  '32': '島根県知事',
  '33': '岡山県知事',
  '34': '広島県知事',
  '35': '山口県知事',
  '36': '徳島県知事',
  '37': '香川県知事',
  '38': '愛媛県知事',
  '39': '高知県知事',
  '40': '福岡県知事',
  '41': '佐賀県知事',
  '42': '長崎県知事',
  '43': '熊本県知事',
  '44': '大分県知事',
  '45': '宮崎県知事',
  '46': '鹿児島県知事',
  '47': '沖縄県知事',
}

// ── 29種の許可業種 ───────────────────────────────────────

export const CONSTRUCTION_LICENSE_TYPES = [
  '土木一式', '建築一式', '大工', '左官',
  'とび・土工・コンクリート', '石', '屋根', '電気',
  '管', 'タイル・れんが・ブロック', '鋼構造物', '鉄筋',
  '舗装', 'しゅんせつ', '板金', 'ガラス',
  '塗装', '防水', '内装仕上', '機械器具設置',
  '熱絶縁', '電気通信', '造園', 'さく井',
  '建具', '水道施設', '消防施設', '清掃施設', '解体',
] as const

// ── 業種カテゴリ（UIのグループ表示用） ──────────────────────

export const LICENSE_TYPE_CATEGORIES: Record<string, string[]> = {
  '建築系': ['建築一式', '大工', '左官', '屋根', '内装仕上', '建具', 'ガラス', '塗装', '防水', 'タイル・れんが・ブロック'],
  '土木系': ['土木一式', 'とび・土工・コンクリート', '石', '舗装', 'しゅんせつ', '鋼構造物', '鉄筋', '板金', '解体'],
  '設備系': ['電気', '管', '機械器具設置', '熱絶縁', '電気通信', '水道施設', '消防施設'],
  'その他': ['造園', 'さく井', '清掃施設'],
}

// ── 全角→半角変換 ───────────────────────────────────────

function toHalfWidth(str: string): string {
  return str.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
}

// ── 入力正規化 ──────────────────────────────────────────

export function normalizeConstructionLicenseInput(
  input: ConstructionLicenseApplicationData,
): ConstructionLicenseApplicationData {
  const licenseNumber = toHalfWidth(input.licenseNumber.trim()).replace(/-/g, '')
  return {
    authorityCode: input.authorityCode.trim(),
    licenseCategory: input.licenseCategory,
    licenseYear: toHalfWidth(input.licenseYear.trim()),
    licenseNumber: licenseNumber.padStart(6, '0'),
    licensedTypes: input.licensedTypes,
  }
}

// ── バリデーション ──────────────────────────────────────

export function validateConstructionLicenseInput(
  input: ConstructionLicenseApplicationData,
): { valid: boolean; errors: string[] } {
  const errors: string[] = []

  // authorityCode
  if (!(input.authorityCode in AUTHORITY_CODES)) {
    errors.push('許可権者コードが不正です')
  }

  // licenseYear: 半角数字2桁 + 未来年チェック
  if (!/^\d{2}$/.test(input.licenseYear)) {
    errors.push('年度は半角数字2桁で入力してください')
  } else {
    const year = parseInt(input.licenseYear, 10)
    const currentReiwa = new Date().getFullYear() - 2018
    if (year > currentReiwa) {
      errors.push('年度が未来の値です')
    }
  }

  // licenseNumber: 半角数字6桁
  if (!/^\d{6}$/.test(input.licenseNumber)) {
    errors.push('許可番号は半角数字6桁で入力してください')
  }

  // licensedTypes: 1つ以上
  if (input.licensedTypes.length === 0) {
    errors.push('許可業種を1つ以上選択してください')
  }

  // licensedTypes: 有効な業種のみ
  const validTypes = new Set<string>(CONSTRUCTION_LICENSE_TYPES)
  for (const t of input.licensedTypes) {
    if (!validTypes.has(t)) {
      errors.push(`無効な業種が含まれています: ${t}`)
      break
    }
  }

  // licensedTypes: 重複チェック
  const uniqueTypes = new Set(input.licensedTypes)
  if (uniqueTypes.size !== input.licensedTypes.length) {
    errors.push('業種に重複があります')
  }

  return { valid: errors.length === 0, errors }
}

// ── 表示形式変換 ────────────────────────────────────────

export function formatLicenseDisplay(
  input: ConstructionLicenseApplicationData,
): string {
  const authorityName = AUTHORITY_CODES[input.authorityCode] ?? input.authorityCode
  const categoryLabel = input.licenseCategory === 'general' ? '般' : '特'
  return `${authorityName}許可（${categoryLabel}－${input.licenseYear}）第${input.licenseNumber}号`
}

// ── BadgeFormConfig 定義 ────────────────────────────────

export const constructionLicenseBadgeConfig: BadgeFormConfig = {
  badgeType: 'construction_license',
  title: '建設業許可バッジの申請',
  description:
    '建設業許可番号を入力し、許可証の写しをアップロードしてください。' +
    '管理者が国交省の検索システムで照合し、バッジを付与します。',
  fields: [
    {
      name: 'authorityCode',
      label: '許可権者',
      type: 'select',
      required: true,
      options: Object.entries(AUTHORITY_CODES).map(([code, name]) => ({
        value: code,
        label: name,
      })),
      helpText: '国土交通大臣または都道府県知事を選択してください',
    },
    {
      name: 'licenseCategory',
      label: '許可の種別',
      type: 'select',
      required: true,
      options: [
        { value: 'general', label: '一般建設業' },
        { value: 'special', label: '特定建設業' },
      ],
    },
    {
      name: 'licenseYear',
      label: '年度（令和）',
      type: 'text',
      required: true,
      placeholder: '例: 05',
      helpText: '許可番号に記載の令和年号2桁を入力してください',
    },
    {
      name: 'licenseNumber',
      label: '許可番号',
      type: 'text',
      required: true,
      placeholder: '例: 123456',
      helpText: '6桁の数字を入力してください（全角数字は自動変換されます）',
    },
  ],
  documentUpload: {
    enabled: true,
    maxFiles: 1,
    acceptedTypes: ['image/jpeg', 'image/png', 'application/pdf'],
    instructions: '建設業許可証の写し（JPEG, PNG, PDF / 8MB以下 / 任意）',
  },
}
