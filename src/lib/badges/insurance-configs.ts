import type { BadgeFormConfig } from '@/components/badges/BadgeApplicationForm'

/**
 * Insurance badge: Corporate form config
 * Corporate companies verify via government search systems (nenkin.go.jp / mhlw.go.jp)
 */
export const INSURANCE_CORPORATE_CONFIG: BadgeFormConfig = {
  badgeType: 'insurance',
  title: '保険加入バッジの申請（法人）',
  description:
    '社会保険（厚生年金保険・健康保険）および労働保険（労災保険・雇用保険）の' +
    '加入状況を確認します。法人番号と事業所情報を入力してください。' +
    '運営が日本年金機構・厚生労働省の検索システムで照合します。',
  fields: [
    {
      name: 'corporateNumber',
      label: '法人番号（13桁）',
      type: 'text',
      placeholder: '1234567890123',
      required: true,
      helpText: '国税庁の法人番号公表サイトで確認できます',
    },
    {
      name: 'businessName',
      label: '事業所名称（適用事業所名）',
      type: 'text',
      placeholder: '株式会社○○ △△事業所',
      required: true,
      helpText: '年金機構の適用事業所検索で使用する事業所名',
    },
    {
      name: 'businessAddress',
      label: '事業所所在地',
      type: 'text',
      placeholder: '東京都千代田区...',
      required: true,
    },
    {
      name: 'pensionNumber',
      label: '厚生年金保険 事業所整理記号・番号',
      type: 'text',
      placeholder: '例: 01-アイウ 123456',
      required: false,
      helpText: '不明な場合は空欄で構いません。年金事務所発行の通知書に記載されています',
    },
    {
      name: 'laborInsuranceNumber',
      label: '労働保険番号',
      type: 'text',
      placeholder: '例: 13-1-01-123456-000',
      required: false,
      helpText: '不明な場合は空欄で構いません。労働保険概算・確定保険料申告書に記載されています',
    },
  ],
  documentUpload: {
    enabled: false,
    maxFiles: 0,
    acceptedTypes: [],
    instructions: '',
  },
}

/**
 * Insurance badge: Sole proprietor form config
 * Sole proprietors upload a workers' comp special enrollment certificate
 */
export const INSURANCE_SOLE_PROPRIETOR_CONFIG: BadgeFormConfig = {
  badgeType: 'insurance',
  title: '保険加入バッジの申請（一人親方）',
  description:
    '労災保険特別加入の加入状況を確認します。' +
    '特別加入団体が発行する「労災保険加入証明書」をアップロードしてください。',
  fields: [
    {
      name: 'organizationName',
      label: '特別加入団体名',
      type: 'text',
      placeholder: '例: ○○建設組合',
      required: true,
      helpText: '労災保険に特別加入している団体の名称',
    },
    {
      name: 'insuranceNumber',
      label: '労災保険番号',
      type: 'text',
      placeholder: '加入証明書に記載されている番号',
      required: true,
    },
    {
      name: 'coveragePeriod',
      label: '加入期間',
      type: 'text',
      placeholder: '例: 2026年4月1日〜2027年3月31日',
      required: true,
      helpText: '加入証明書に記載されている保険期間',
    },
  ],
  documentUpload: {
    enabled: true,
    maxFiles: 3,
    acceptedTypes: ['image/jpeg', 'image/png', 'application/pdf'],
    instructions:
      '特別加入団体が発行する「労災保険加入証明書」をアップロードしてください。\n' +
      '加入証明書には保険番号・氏名・加入期間が記載されている必要があります。\n' +
      '書類は確認完了後に削除されます。',
  },
}
