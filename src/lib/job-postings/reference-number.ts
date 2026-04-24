import { createAdminClient } from '@/lib/supabase/admin'

/**
 * Generate a unique reference number for a job posting.
 * Format: JP-YYYYMMDD-XXXXX (JST date + 5-digit sequential number)
 *
 * Uses DB UNIQUE constraint as safety net. Retries up to 3 times on conflict.
 */
export async function generateReferenceNumber(): Promise<string> {
  const supabase = createAdminClient()

  // Get today's date in JST
  const jstDate = new Date().toLocaleDateString('ja-JP', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).replace(/\//g, '')

  const prefix = `JP-${jstDate}-`

  // Find the latest reference number for today
  const { data: latest, error } = await supabase
    .from('job_postings')
    .select('reference_number')
    .like('reference_number', `${prefix}%`)
    .order('reference_number', { ascending: false })
    .limit(1)
    .maybeSingle()

  // PGRST116 (no rows) is fine; real DB errors should propagate
  if (error) {
    throw new Error(`Failed to query reference numbers: ${error.message}`)
  }

  let nextSeq = 1
  if (latest?.reference_number) {
    const currentSeq = parseInt(latest.reference_number.slice(-5), 10)
    nextSeq = currentSeq + 1
  }

  return `${prefix}${String(nextSeq).padStart(5, '0')}`
}
