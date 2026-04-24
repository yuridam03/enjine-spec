import { createAdminClient } from '@/lib/supabase/admin'
import { generatePrefixedId, ID_PREFIXES } from '@/lib/id'
import { normalizeInviteCode } from '@/lib/companies/members'
import { createNotificationsForCompany } from '@/lib/notifications/service'
import { sendLineNotificationsForCompany } from '@/lib/notifications/line-messaging'
import type { ReferralBadge } from '@/types/domain'

/**
 * Pure function: determine badge level from referral count.
 */
export function calculateReferralBadge(count: number): ReferralBadge | null {
  if (count >= 30) return 'gold'
  if (count >= 10) return 'silver'
  if (count >= 3) return 'bronze'
  return null
}

/**
 * Record a referral when a new company is created with a referral code.
 * Silent on failure — never throws.
 */
export async function recordReferral(
  referralCode: string,
  newCompanyId: string,
): Promise<void> {
  try {
    const supabase = createAdminClient()
    const normalized = normalizeInviteCode(referralCode)

    // Find referrer company by referral_code
    const { data: referrer, error: findError } = await supabase
      .from('companies')
      .select('id')
      .eq('referral_code', normalized)
      .single()

    if (findError || !referrer) {
      console.warn('Referral code not found, skipping referral record:', { referralCode: normalized })
      return
    }

    // Self-referral check
    if (referrer.id === newCompanyId) {
      console.warn('Self-referral attempted, skipping:', { referralCode: normalized, newCompanyId })
      return
    }

    // Insert referral record (UNIQUE(referred_company_id) prevents duplicates)
    const { error: insertError } = await supabase
      .from('referrals')
      .insert({
        id: generatePrefixedId(ID_PREFIXES.referral),
        referrer_company_id: referrer.id,
        referred_company_id: newCompanyId,
      })

    if (insertError) {
      // Duplicate referral (UNIQUE constraint) — silently ignore
      const code = (insertError as { code?: string }).code
      if (code === '23505' || insertError.message?.includes('unique') || insertError.message?.includes('duplicate')) {
        console.warn('Duplicate referral, skipping:', { newCompanyId })
        return
      }
      console.error('Failed to record referral:', insertError.message, { newCompanyId })
    }
  } catch (err) {
    console.error('Unexpected error in recordReferral:', err)
  }
}

/**
 * On company approval: atomically increment referral count + update badge,
 * then send notifications to the referrer company.
 * Fire-and-forget safe — never throws.
 */
export async function processReferralOnApproval(
  approvedCompanyId: string,
): Promise<void> {
  try {
    const supabase = createAdminClient()

    // Find referral record for the approved company
    const { data: referral, error: refError } = await supabase
      .from('referrals')
      .select('referrer_company_id')
      .eq('referred_company_id', approvedCompanyId)
      .single()

    if (refError || !referral) {
      // No referral for this company — normal case
      return
    }

    const referrerCompanyId = referral.referrer_company_id

    // Atomic count + badge update via RPC (single UPDATE with CASE)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: updated, error: updateError } = await (supabase.rpc as any)(
      'increment_referral_count',
      { p_company_id: referrerCompanyId },
    )

    if (updateError) {
      console.error('Failed to increment referral count:', updateError.message, { referrerCompanyId })
      return
    }

    // Get referrer company status for notification decision
    const { data: referrerCompany, error: referrerError } = await supabase
      .from('companies')
      .select('status, name')
      .eq('id', referrerCompanyId)
      .single()

    if (referrerError || !referrerCompany) {
      console.error('Failed to fetch referrer company for notification:', { referrerCompanyId })
      return
    }

    // Get approved company name for notification
    const { data: approvedCompany, error: approvedError } = await supabase
      .from('companies')
      .select('name')
      .eq('id', approvedCompanyId)
      .single()

    if (approvedError || !approvedCompany) {
      console.error('Failed to fetch approved company for notification:', { approvedCompanyId })
      return
    }

    const approvedCompanyName = approvedCompany.name

    // Send notifications only if referrer is not suspended
    if (referrerCompany.status !== 'suspended') {
      // App notification (fire-and-forget)
      createNotificationsForCompany({
        companyId: referrerCompanyId,
        type: 'referral_success',
        title: '紹介実績のお知らせ',
        body: `紹介した企業「${approvedCompanyName}」が本登録されました。`,
        referenceId: referrerCompanyId,
      }).catch(() => {})

      // LINE notification (fire-and-forget)
      sendLineNotificationsForCompany(
        referrerCompanyId,
        'referral_success',
        { companyName: approvedCompanyName },
      ).catch(() => {})
    }
  } catch (err) {
    console.error('Unexpected error in processReferralOnApproval:', err)
  }
}

/**
 * Get referral list for a company (as referrer).
 */
export async function getReferralList(companyId: string) {
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('referrals')
    .select(`
      id,
      referred_company_id,
      created_at,
      companies!referrals_referred_company_id_fkey (
        id,
        name,
        status,
        created_at
      )
    `)
    .eq('referrer_company_id', companyId)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Failed to fetch referral list:', error.message, { companyId })
    throw new Error('Failed to fetch referral list')
  }

  return (data ?? []).map((row) => {
    const company = row.companies as unknown as {
      id: string
      name: string
      status: string
      created_at: string
    } | null
    return {
      id: row.id,
      referredCompanyId: row.referred_company_id,
      referredCompanyName: company?.name ?? '',
      referredCompanyStatus: company?.status ?? '',
      registeredAt: company?.created_at ?? row.created_at,
      createdAt: row.created_at,
    }
  })
}
