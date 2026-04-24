import {
  parseAttributionCookie,
  toAttributionInsert,
} from '@/lib/attribution'
import { ATTRIBUTION_COOKIE_NAME, SIGNUP_ATTRIBUTION_TOUCHPOINT_PRIORITY } from '@/lib/attribution/constants'
import { generatePrefixedId } from '@/lib/id'
import { createAdminClient } from '@/lib/supabase/admin'

type CookieStoreLike = {
  get(name: string): { value: string } | undefined
}

type RegistrationLinkStatus = 'linked' | 'noop' | 'error'

export type SignupAttributionLinkResult = {
  status: RegistrationLinkStatus
  linkedAttributionId: string | null
  shouldClearCookie: boolean
  errorForLog: unknown | null
}

function noopResult(shouldClearCookie: boolean): SignupAttributionLinkResult {
  return {
    status: 'noop',
    linkedAttributionId: null,
    shouldClearCookie,
    errorForLog: null,
  }
}

function errorResult(errorForLog: unknown): SignupAttributionLinkResult {
  return {
    status: 'error',
    linkedAttributionId: null,
    shouldClearCookie: false,
    errorForLog,
  }
}

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false
  }

  const code = 'code' in error ? error.code : undefined
  const message = 'message' in error ? error.message : undefined

  return (
    code === '23505' ||
    (typeof message === 'string' &&
      (message.includes('unique') || message.includes('duplicate')))
  )
}

async function resolveAttributionId(
  supabase: ReturnType<typeof createAdminClient>,
  sessionKey: string
): Promise<{ attributionId: string | null; error: unknown | null }> {
  for (const touchpointType of SIGNUP_ATTRIBUTION_TOUCHPOINT_PRIORITY) {
    const { data, error } = await supabase
      .from('attributions')
      .select('id')
      .eq('session_key', sessionKey)
      .eq('touchpoint_type', touchpointType)
      .order('attributed_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (error) {
      return { attributionId: null, error }
    }

    if (data?.id) {
      return { attributionId: data.id, error: null }
    }
  }

  return { attributionId: null, error: null }
}

async function persistAttributionFromCookie(
  supabase: ReturnType<typeof createAdminClient>,
  cookieValue: string
): Promise<{ attributionId: string | null; error: unknown | null }> {
  const { request } = parseAttributionCookie(cookieValue)
  if (!request) {
    return { attributionId: null, error: null }
  }

  const attributionId = generatePrefixedId('attr')
  const { error } = await supabase.from('attributions').insert({
    id: attributionId,
    ...toAttributionInsert(request, request.touchpointCandidate),
  })

  if (error) {
    return { attributionId: null, error }
  }

  return {
    attributionId,
    error: null,
  }
}

export async function linkSignupAttribution({
  cookieStore,
  userId,
}: {
  cookieStore: CookieStoreLike
  userId: string
}): Promise<SignupAttributionLinkResult> {
  const cookieValue = cookieStore.get(ATTRIBUTION_COOKIE_NAME)?.value?.trim()
  const { sessionKey } = parseAttributionCookie(cookieValue)
  if (!sessionKey) {
    return noopResult(false)
  }

  try {
    const supabase = createAdminClient()
    const { data: existingSignupLink, error: existingSignupLinkError } = await supabase
      .from('attribution_user_links')
      .select('attribution_id')
      .eq('user_id', userId)
      .eq('link_type', 'signup')
      .maybeSingle()

    if (existingSignupLinkError) {
      return errorResult(existingSignupLinkError)
    }

    if (existingSignupLink) {
      return noopResult(true)
    }

    const { attributionId, error: attributionLookupError } = await resolveAttributionId(
      supabase,
      sessionKey
    )
    if (attributionLookupError) {
      return errorResult(attributionLookupError)
    }

    let linkedAttributionId = attributionId

    if (!linkedAttributionId && cookieValue) {
      const persistResult = await persistAttributionFromCookie(supabase, cookieValue)
      if (persistResult.error) {
        return errorResult(persistResult.error)
      }

      linkedAttributionId = persistResult.attributionId
    }

    if (!linkedAttributionId) {
      return noopResult(true)
    }

    const { error: insertError } = await supabase.from('attribution_user_links').insert({
      attribution_id: linkedAttributionId,
      user_id: userId,
      link_type: 'signup' satisfies 'signup',
    })

    if (!insertError) {
      return {
        status: 'linked',
        linkedAttributionId,
        shouldClearCookie: true,
        errorForLog: null,
      }
    }

    if (isUniqueViolation(insertError)) {
      return noopResult(true)
    }

    return errorResult(insertError)
  } catch (error) {
    return errorResult(error)
  }
}
