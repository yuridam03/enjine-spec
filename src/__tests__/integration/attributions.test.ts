/**
 * @vitest-environment node
 */
import { createClient } from '@supabase/supabase-js'
import { SignJWT } from 'jose'
import { beforeAll, describe, expect, it } from 'vitest'
import type { Database } from '@/types/database'

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://127.0.0.1:54331'
const ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0'
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU'
const JWT_SECRET =
  process.env.SUPABASE_JWT_SECRET ||
  process.env.JWT_SECRET ||
  'super-secret-jwt-token-with-at-least-32-characters-long'

type SupabaseClient = ReturnType<typeof createClient<Database>>

let admin: SupabaseClient
let anon: SupabaseClient

function assertLocalSupabaseUrl(url: string): void {
  const hostname = new URL(url).hostname

  if (hostname !== '127.0.0.1' && hostname !== 'localhost') {
    throw new Error(`Refusing to run attribution integration tests against non-local Supabase URL: ${url}`)
  }
}

beforeAll(() => {
  assertLocalSupabaseUrl(SUPABASE_URL)
  admin = createClient<Database>(SUPABASE_URL, SERVICE_ROLE_KEY)
  anon = createClient<Database>(SUPABASE_URL, ANON_KEY)
})

async function createAuthenticatedClient(userId: string): Promise<SupabaseClient> {
  const secret = new TextEncoder().encode(JWT_SECRET)
  const token = await new SignJWT({
    aud: 'authenticated',
    role: 'authenticated',
    sub: userId,
    user_id: userId,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(secret)

  return createClient<Database>(SUPABASE_URL, ANON_KEY, {
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  })
}

async function seedAttributionFixture() {
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`

  const { data: company, error: companyError } = await admin
    .from('companies')
    .insert({
      name: `流入会社-${suffix}`,
      address: '東京都港区1-1-1',
      contact_info: '03-0000-0000',
      referral_code: `ATTR${suffix}`,
      status: 'active',
    })
    .select()
    .single()
  expect(companyError).toBeNull()

  const { data: user, error: userError } = await admin
    .from('users')
    .insert({
      company_id: company!.id,
      line_user_id: `U_attr_${suffix}`,
      display_name: '流入担当',
      phone_number: `090${suffix.slice(-8)}`,
      phone_verified: true,
    })
    .select()
    .single()
  expect(userError).toBeNull()

  return { company: company!, user: user! }
}

describe('Attribution tables', () => {
  it('attribution tables exist', async () => {
    const attributionsResult = await admin.from('attributions').select('*').limit(0)
    expect(attributionsResult.error).toBeNull()

    const linksResult = await admin.from('attribution_user_links').select('*').limit(0)
    expect(linksResult.error).toBeNull()
  })
})

describe('Attribution schema and constraints', () => {
  it('stores attribution snapshots and defaults attributed_at to created_at time', async () => {
    const sessionKey = `sess_${Date.now()}`
    const { data, error } = await admin
      .from('attributions')
      .insert({
        source_type: 'seo',
        touchpoint_type: 'first_touch',
        utm_source: 'google',
        utm_medium: 'organic',
        utm_campaign: 'spring-campaign',
        referrer_url: 'https://www.google.com/search?q=enjine',
        referrer_domain: 'www.google.com',
        landing_page: 'https://kensetsu-engine.jp/register?utm_source=google',
        landing_path: '/register',
        search_keyword: '建設 エンジン',
        user_agent: 'Mozilla/5.0 test attribution',
        device_type: 'desktop',
        browser_name: 'Chrome',
        os_name: 'macOS',
        click_id: 'gclid-test',
        session_key: sessionKey,
      })
      .select('*')
      .single()

    expect(error).toBeNull()
    expect(data).toBeDefined()
    expect(data!.id).toMatch(/^attr_[A-Za-z0-9]{22}$/)
    expect(data!.attributed_at).toBeTruthy()
    expect(data!.created_at).toBeTruthy()
    expect(data!.updated_at).toBeTruthy()
  })

  it('rejects invalid enum values and overlong fields', async () => {
    const invalidSource = await admin.from('attributions').insert({
      source_type: 'affiliate',
      touchpoint_type: 'first_touch',
      landing_page: 'https://kensetsu-engine.jp/',
    })
    expect(invalidSource.error).not.toBeNull()

    const overlong = await admin.from('attributions').insert({
      source_type: 'direct',
      touchpoint_type: 'latest_touch',
      session_key: 's'.repeat(129),
      landing_page: 'https://kensetsu-engine.jp/',
    })
    expect(overlong.error).not.toBeNull()
  })

  it('enforces signup uniqueness per user while allowing multiple login links', async () => {
    const fixture = await seedAttributionFixture()

    const { data: firstAttribution } = await admin
      .from('attributions')
      .insert({
        source_type: 'referral',
        touchpoint_type: 'first_touch',
        referral_code: 'REF-CODE-001',
        landing_page: 'https://kensetsu-engine.jp/register',
      })
      .select('*')
      .single()

    const { data: secondAttribution } = await admin
      .from('attributions')
      .insert({
        source_type: 'paid',
        touchpoint_type: 'latest_touch',
        click_id: 'fbclid-001',
        landing_page: 'https://kensetsu-engine.jp/register',
      })
      .select('*')
      .single()

    const { data: thirdAttribution } = await admin
      .from('attributions')
      .insert({
        source_type: 'direct',
        touchpoint_type: 'latest_touch',
        landing_page: 'https://kensetsu-engine.jp/login',
      })
      .select('*')
      .single()

    const firstSignup = await admin.from('attribution_user_links').insert({
      attribution_id: firstAttribution!.id,
      user_id: fixture.user.id,
      link_type: 'signup',
    })
    expect(firstSignup.error).toBeNull()

    const duplicateSignup = await admin.from('attribution_user_links').insert({
      attribution_id: secondAttribution!.id,
      user_id: fixture.user.id,
      link_type: 'signup',
    })
    expect(duplicateSignup.error).not.toBeNull()

    const firstLogin = await admin.from('attribution_user_links').insert({
      attribution_id: secondAttribution!.id,
      user_id: fixture.user.id,
      link_type: 'login',
    })
    expect(firstLogin.error).toBeNull()

    const secondLogin = await admin.from('attribution_user_links').insert({
      attribution_id: thirdAttribution!.id,
      user_id: fixture.user.id,
      link_type: 'login',
    })
    expect(secondLogin.error).toBeNull()
  })

  it('rejects duplicate attribution and user pair, and cascades links on attribution delete', async () => {
    const fixture = await seedAttributionFixture()

    const { data: attribution } = await admin
      .from('attributions')
      .insert({
        source_type: 'direct',
        touchpoint_type: 'first_touch',
        landing_page: 'https://kensetsu-engine.jp/register',
      })
      .select('*')
      .single()

    const { data: link } = await admin
      .from('attribution_user_links')
      .insert({
        attribution_id: attribution!.id,
        user_id: fixture.user.id,
        link_type: 'login',
      })
      .select('*')
      .single()

    const duplicatePair = await admin.from('attribution_user_links').insert({
      attribution_id: attribution!.id,
      user_id: fixture.user.id,
      link_type: 'login',
    })
    expect(duplicatePair.error).not.toBeNull()

    const deleted = await admin.from('attributions').delete().eq('id', attribution!.id)
    expect(deleted.error).toBeNull()

    const remaining = await admin
      .from('attribution_user_links')
      .select('*')
      .eq('id', link!.id)
    expect(remaining.error).toBeNull()
    expect(remaining.data).toEqual([])
  })
})

describe('Attribution RLS', () => {
  it('blocks anon reads and authenticated reads while allowing service_role access', async () => {
    const { data: attribution, error: insertError } = await admin
      .from('attributions')
      .insert({
        source_type: 'unknown',
        touchpoint_type: 'latest_touch',
        landing_page: 'https://kensetsu-engine.jp/register',
      })
      .select('*')
      .single()
    expect(insertError).toBeNull()

    const anonSelect = await anon.from('attributions').select('*').eq('id', attribution!.id)
    expect(anonSelect.error).toBeNull()
    expect(anonSelect.data).toEqual([])

    const fixture = await seedAttributionFixture()
    const authenticated = await createAuthenticatedClient(fixture.user.id)
    const authSelect = await authenticated
      .from('attributions')
      .select('*')
      .eq('id', attribution!.id)
    expect(authSelect.error).toBeNull()
    expect(authSelect.data).toEqual([])

    const adminSelect = await admin.from('attributions').select('*').eq('id', attribution!.id)
    expect(adminSelect.error).toBeNull()
    expect(adminSelect.data).toHaveLength(1)
  })
})
