export interface JobCategoryOption {
  value: string
  label: string
}

export const JOB_CATEGORIES: JobCategoryOption[] = [
  { value: '大工', label: '大工' },
  { value: '電気工事', label: '電気工事' },
  { value: '配管工', label: '配管工' },
  { value: '塗装', label: '塗装' },
  { value: '鉄筋工', label: '鉄筋工' },
  { value: '型枠工', label: '型枠工' },
  { value: '内装工', label: '内装工' },
  { value: '土木工事', label: '土木工事' },
  { value: '足場工', label: '足場工' },
  { value: '解体工事', label: '解体工事' },
  { value: '設備工事', label: '設備工事' },
  { value: '左官', label: '左官' },
  { value: '防水工事', label: '防水工事' },
  { value: '外構工事', label: '外構工事' },
  { value: 'その他', label: 'その他' },
]

export const JOB_CATEGORY_VALUES = JOB_CATEGORIES.map((c) => c.value)
