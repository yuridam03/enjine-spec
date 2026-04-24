/** 企業プロフィール写真の最大枚数 */
export const MAX_COMPANY_PHOTOS = 10

/** 画像アップロード制約（storage.ts の定数を re-export + 企業固有定数） */
export { MAX_FILE_SIZE, ALLOWED_IMAGE_TYPES } from '@/lib/supabase/storage'
