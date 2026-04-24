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
let orderCounter = 0

beforeAll(() => {
  admin = createClient<Database>(SUPABASE_URL, SERVICE_ROLE_KEY)
})

function uniqueOrderNumber(): string {
  orderCounter += 1
  const prefix = new Date().toISOString().slice(0, 7).replace('-', '')
  const sequence = String((Date.now() + orderCounter) % 100000).padStart(5, '0')
  return `PO-${prefix}-${sequence}`
}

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

async function seedPurchaseOrderFixture() {
  const companySuffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`
  const referralA = `POA-${companySuffix}`
  const referralB = `POB-${companySuffix}`
  const referralC = `POC-${companySuffix}`

  const { data: orderingCompany, error: orderingCompanyError } = await admin
    .from('companies')
    .insert({
      name: `発注会社-${companySuffix}`,
      address: '東京都渋谷区1-1-1',
      contact_info: '03-1111-1111',
      referral_code: referralA,
      status: 'active',
    })
    .select()
    .single()
  expect(orderingCompanyError).toBeNull()

  const { data: receivingCompany, error: receivingCompanyError } = await admin
    .from('companies')
    .insert({
      name: `受注会社-${companySuffix}`,
      address: '東京都渋谷区2-2-2',
      contact_info: '03-2222-2222',
      referral_code: referralB,
      status: 'active',
    })
    .select()
    .single()
  expect(receivingCompanyError).toBeNull()

  const { data: outsiderCompany, error: outsiderCompanyError } = await admin
    .from('companies')
    .insert({
      name: `第三会社-${companySuffix}`,
      address: '東京都渋谷区3-3-3',
      contact_info: '03-3333-3333',
      referral_code: referralC,
      status: 'active',
    })
    .select()
    .single()
  expect(outsiderCompanyError).toBeNull()

  const { data: orderingUser, error: orderingUserError } = await admin
    .from('users')
    .insert({
      company_id: orderingCompany!.id,
      line_user_id: `U_po_order_${companySuffix}`,
      display_name: '発注担当',
      phone_number: `090${companySuffix.slice(-8)}`,
      phone_verified: true,
    })
    .select()
    .single()
  expect(orderingUserError).toBeNull()

  const { data: receivingUser, error: receivingUserError } = await admin
    .from('users')
    .insert({
      company_id: receivingCompany!.id,
      line_user_id: `U_po_receive_${companySuffix}`,
      display_name: '受注担当',
      phone_number: `080${companySuffix.slice(-8)}`,
      phone_verified: true,
    })
    .select()
    .single()
  expect(receivingUserError).toBeNull()

  const { data: outsiderUser, error: outsiderUserError } = await admin
    .from('users')
    .insert({
      company_id: outsiderCompany!.id,
      line_user_id: `U_po_out_${companySuffix}`,
      display_name: '第三者',
      phone_number: `070${companySuffix.slice(-8)}`,
      phone_verified: true,
    })
    .select()
    .single()
  expect(outsiderUserError).toBeNull()

  const { data: project, error: projectError } = await admin
    .from('projects')
    .insert({
      company_id: orderingCompany!.id,
      created_by_user_id: orderingUser!.id,
      title: `受発注案件-${companySuffix}`,
      description: '発注書テスト案件',
      required_job_categories: ['足場'],
      required_headcount: 1,
      location: '東京都',
      start_date: '2026-03-18',
      end_date: '2026-03-31',
      compensation: '日当制',
      required_qualifications: [],
      status: 'published',
    })
    .select()
    .single()
  expect(projectError).toBeNull()

  const { data: application, error: applicationError } = await admin
    .from('applications')
    .insert({
      project_id: project!.id,
      applicant_company_id: receivingCompany!.id,
      assigned_user_ids: [receivingUser!.id],
      status: 'approved',
    })
    .select()
    .single()
  expect(applicationError).toBeNull()

  return {
    orderingCompany: orderingCompany!,
    receivingCompany: receivingCompany!,
    outsiderCompany: outsiderCompany!,
    orderingUser: orderingUser!,
    receivingUser: receivingUser!,
    outsiderUser: outsiderUser!,
    project: project!,
    application: application!,
  }
}

describe('Purchase order tables', () => {
  it('purchase_orders table exists', async () => {
    const { error } = await admin.from('purchase_orders').select('*').limit(0)
    expect(error).toBeNull()
  })

  it('purchase_order_items table exists', async () => {
    const { error } = await admin.from('purchase_order_items').select('*').limit(0)
    expect(error).toBeNull()
  })
})

describe('Purchase order constraints', () => {
  it('rejects invalid status and negative amounts on purchase_orders', async () => {
    const fixture = await seedPurchaseOrderFixture()

    const { error } = await admin.from('purchase_orders').insert({
      application_id: fixture.application.id,
      project_id: fixture.project.id,
      ordering_company_id: fixture.orderingCompany.id,
      receiving_company_id: fixture.receivingCompany.id,
      created_by_user_id: fixture.orderingUser.id,
      order_number: uniqueOrderNumber(),
      title: '不正な発注書',
      status: 'bad-status',
      subtotal_amount: -1,
      tax_amount: 0,
      total_amount: 0,
    })

    expect(error).not.toBeNull()
  })

  it('rejects invalid tax_rate and non-positive quantity on purchase_order_items', async () => {
    const fixture = await seedPurchaseOrderFixture()

    const { data: order, error: orderError } = await admin.from('purchase_orders')
      .insert({
        application_id: fixture.application.id,
        project_id: fixture.project.id,
        ordering_company_id: fixture.orderingCompany.id,
        receiving_company_id: fixture.receivingCompany.id,
        created_by_user_id: fixture.orderingUser.id,
        order_number: uniqueOrderNumber(),
        title: 'テスト発注書',
        subtotal_amount: 10000,
        tax_amount: 1000,
        total_amount: 11000,
      })
      .select()
      .single()
    expect(orderError).toBeNull()

    const { error } = await admin.from('purchase_order_items').insert({
      purchase_order_id: order!.id,
      description: '足場工事',
      quantity: 0,
      unit: '式',
      unit_price: 10000,
      tax_rate: 5,
      amount: 10000,
    })

    expect(error).not.toBeNull()
  })
})

describe('Purchase order RLS', () => {
  it('allows only ordering/receiving companies to read purchase_orders', async () => {
    const fixture = await seedPurchaseOrderFixture()
    const { data: order, error: orderError } = await admin.from('purchase_orders')
      .insert({
        application_id: fixture.application.id,
        project_id: fixture.project.id,
        ordering_company_id: fixture.orderingCompany.id,
        receiving_company_id: fixture.receivingCompany.id,
        created_by_user_id: fixture.orderingUser.id,
        order_number: uniqueOrderNumber(),
        title: 'RLS確認発注書',
        subtotal_amount: 20000,
        tax_amount: 2000,
        total_amount: 22000,
      })
      .select()
      .single()
    expect(orderError).toBeNull()

    const orderingClient = await createAuthenticatedClient(fixture.orderingUser.id)
    const receivingClient = await createAuthenticatedClient(fixture.receivingUser.id)
    const outsiderClient = await createAuthenticatedClient(fixture.outsiderUser.id)

    const orderingResult = await orderingClient
      .from('purchase_orders')
      .select('id')
      .eq('id', order!.id)
      .single()
    expect(orderingResult.error).toBeNull()
    expect(orderingResult.data?.id).toBe(order!.id)

    const receivingResult = await receivingClient
      .from('purchase_orders')
      .select('id')
      .eq('id', order!.id)
      .single()
    expect(receivingResult.error).toBeNull()
    expect(receivingResult.data?.id).toBe(order!.id)

    const outsiderResult = await outsiderClient
      .from('purchase_orders')
      .select('id')
      .eq('id', order!.id)
    expect(outsiderResult.error).toBeNull()
    expect(outsiderResult.data).toEqual([])
  })

  it('prevents updating locked identifiers even for the ordering company', async () => {
    const fixture = await seedPurchaseOrderFixture()
    const { data: order, error: orderError } = await admin.from('purchase_orders')
      .insert({
        application_id: fixture.application.id,
        project_id: fixture.project.id,
        ordering_company_id: fixture.orderingCompany.id,
        receiving_company_id: fixture.receivingCompany.id,
        created_by_user_id: fixture.orderingUser.id,
        order_number: uniqueOrderNumber(),
        title: '更新制御確認発注書',
        subtotal_amount: 20000,
        tax_amount: 2000,
        total_amount: 22000,
      })
      .select()
      .single()
    expect(orderError).toBeNull()

    const orderingClient = await createAuthenticatedClient(fixture.orderingUser.id)
    const updateResult = await orderingClient
      .from('purchase_orders')
      .update({
        receiving_company_id: fixture.outsiderCompany.id,
      })
      .eq('id', order!.id)

    expect(updateResult.error).not.toBeNull()
  })
})

describe('Purchase order RPC', () => {
  it('generate_order_number returns sequential monthly numbers', async () => {
    const fixture = await seedPurchaseOrderFixture()

    const firstCall = await admin.rpc('generate_order_number')
    expect(firstCall.error).toBeNull()
    expect(firstCall.data).toMatch(/^PO-\d{6}-\d{5}$/)
    expect(firstCall.data).not.toBeNull()

    const { error: insertError } = await admin.from('purchase_orders').insert({
      application_id: fixture.application.id,
      project_id: fixture.project.id,
      ordering_company_id: fixture.orderingCompany.id,
      receiving_company_id: fixture.receivingCompany.id,
      created_by_user_id: fixture.orderingUser.id,
      order_number: firstCall.data!,
      title: '採番確認発注書',
      subtotal_amount: 30000,
      tax_amount: 3000,
      total_amount: 33000,
    })
    expect(insertError).toBeNull()

    const secondCall = await admin.rpc('generate_order_number')
    expect(secondCall.error).toBeNull()
    expect(secondCall.data).not.toBe(firstCall.data)
  })
})
