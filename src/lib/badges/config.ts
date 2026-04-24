import type { BadgeType } from '@/types/domain'

export interface BadgeConfig {
  type: BadgeType
  label: string
  colors: {
    bg: string
    border: string
    text: string
    icon: string
  }
  expiredColors: {
    bg: string
    border: string
    text: string
    icon: string
  }
}

const EXPIRED_COLORS = {
  bg: '#f0f0f0',
  border: '#d0d0d0',
  text: '#808080',
  icon: '#a0a0a0',
} as const

export const BADGE_CONFIGS: Record<BadgeType, BadgeConfig> = {
  identity: {
    type: 'identity',
    label: '本人確認済',
    colors: { bg: '#e8f0f8', border: '#bed0e8', text: '#3d6b99', icon: '#5a8abb' },
    expiredColors: EXPIRED_COLORS,
  },
  corporate: {
    type: 'corporate',
    label: '法人確認済',
    colors: { bg: '#e6f3ec', border: '#b4d9c2', text: '#2d6b46', icon: '#48a06b' },
    expiredColors: EXPIRED_COLORS,
  },
  construction_license: {
    type: 'construction_license',
    label: '建設業許可',
    colors: { bg: '#f5f0e8', border: '#ddd0b0', text: '#7a6530', icon: '#a0883d' },
    expiredColors: EXPIRED_COLORS,
  },
  insurance: {
    type: 'insurance',
    label: '保険加入',
    colors: { bg: '#f0eaf8', border: '#cfc0e0', text: '#5a3d80', icon: '#7b58a8' },
    expiredColors: EXPIRED_COLORS,
  },
  ccus: {
    type: 'ccus',
    label: 'CCUS登録',
    colors: { bg: '#e8f4f8', border: '#b0d4e0', text: '#2d6070', icon: '#4890a8' },
    expiredColors: EXPIRED_COLORS,
  },
  greensite: {
    type: 'greensite',
    label: 'グリーンサイト',
    colors: { bg: '#ebf5eb', border: '#b8d8b8', text: '#3a6b3a', icon: '#58a058' },
    expiredColors: EXPIRED_COLORS,
  },
  antisocial: {
    type: 'antisocial',
    label: '反社チェック済',
    colors: { bg: '#fdeaea', border: '#f0c0c0', text: '#993d3d', icon: '#c05050' },
    expiredColors: EXPIRED_COLORS,
  },
}

export const BADGE_DISPLAY_ORDER: BadgeType[] = [
  'identity', 'corporate', 'construction_license',
  'insurance', 'ccus', 'greensite', 'antisocial',
]
