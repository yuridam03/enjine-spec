/**
 * @vitest-environment node
 */
import { createClient } from '@supabase/supabase-js'
import { SignJWT } from 'jose'
import { beforeAll, describe, expect, it } from 'vitest'
import { calculateInvoiceTotals } from '@/lib/invoice/tax'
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
let invoiceCounter = 0

function assertLocalSupabaseUrl(url: string): void {
  const hostname = new URL(url).hostname

  if (hostname !== '127.0.0.1' && hostname !== 'localhost') {
    throw new Error(
      `Refusing to run invoice integration tests against non-local Supabase URL: ${url}`,
    )
  }
}

beforeAll(() => {
  assertLocalSupabaseUrl(SUPABASE_URL)
  admin = createClient<Database>(SUPABASE_URL, SERVICE_ROLE_KEY)
})

function uniqueInvoiceNumber(): string {
  invoiceCounter += 1
  const prefix = new Date().toISOString().slice(0, 7).replace('-', '')
  const sequence = String((Date.now() + invoiceCounter) % 100000).padStart(5, '0')
  return `INV-${prefix}-${sequence}`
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

async function seedInvoiceFixture() {
  const companySuffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`
  const referralA = `INVA-${companySuffix}`
  const referralB = `INVB-${companySuffix}`
  const referralC = `INVC-${companySuffix}`

  const { data: issuerCompany, error: issuerCompanyError } = await admin
    .from('companies')
    .insert({
      name: `請求元会社-${companySuffix}`,
      address: '東京都渋谷区1-1-1',
      contact_info: '03-1111-1111',
      referral_code: referralA,
      status: 'active',
    })
    .select()
    .single()
  expect(issuerCompanyError).toBeNull()

  const { data: clientCompany, error: clientCompanyError } = await admin
    .from('companies')
    .insert({
      name: `請求先会社-${companySuffix}`,
      address: '東京都渋谷区2-2-2',
      contact_info: '03-2222-2222',
      referral_code: referralB,
      status: 'active',
    })
    .select()
    .single()
  expect(clientCompanyError).toBeNull()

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

  const { data: issuerUser, error: issuerUserError } = await admin
    .from('users')
    .insert({
      company_id: issuerCompany!.id,
      line_user_id: `U_inv_issuer_${companySuffix}`,
      display_name: '請求元担当',
      phone_number: `090${companySuffix.slice(-8)}`,
      phone_verified: true,
    })
    .select()
    .single()
  expect(issuerUserError).toBeNull()

  const { data: clientUser, error: clientUserError } = await admin
    .from('users')
    .insert({
      company_id: clientCompany!.id,
      line_user_id: `U_inv_client_${companySuffix}`,
      display_name: '請求先担当',
      phone_number: `080${companySuffix.slice(-8)}`,
      phone_verified: true,
    })
    .select()
    .single()
  expect(clientUserError).toBeNull()

  const { data: outsiderUser, error: outsiderUserError } = await admin
    .from('users')
    .insert({
      company_id: outsiderCompany!.id,
      line_user_id: `U_inv_out_${companySuffix}`,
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
      company_id: issuerCompany!.id,
      created_by_user_id: issuerUser!.id,
      title: `請求案件-${companySuffix}`,
      description: 'インボイステスト案件',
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

  return {
    issuerCompany: issuerCompany!,
    clientCompany: clientCompany!,
    outsiderCompany: outsiderCompany!,
    issuerUser: issuerUser!,
    clientUser: clientUser!,
    outsiderUser: outsiderUser!,
    project: project!,
  }
}

describe('Invoice tables', () => {
  it('invoice tables exist', async () => {
    const invoicesResult = await admin.from('invoices').select('*').limit(0)
    expect(invoicesResult.error).toBeNull()

    const itemsResult = await admin.from('invoice_items').select('*').limit(0)
    expect(itemsResult.error).toBeNull()

    const paymentsResult = await admin.from('payment_records').select('*').limit(0)
    expect(paymentsResult.error).toBeNull()
  })
})

describe('Invoice schema and constraints', () => {
  it('adds invoice columns to companies with expected defaults', async () => {
    const { data, error } = await admin
      .from('companies')
      .insert({
        name: '請求設定テスト会社',
        address: '東京都港区1-1-1',
        contact_info: '03-4444-4444',
        referral_code: `INVDEF${Date.now()}`,
      })
      .select('id, invoice_registration_number, last_invoice_seq')
      .single()

    expect(error).toBeNull()
    expect(data?.invoice_registration_number).toBeNull()
    expect(data?.last_invoice_seq).toBe(0)
  })

  it('rejects invalid invoice registration number format', async () => {
    const { error } = await admin.from('companies').insert({
      name: '不正登録番号会社',
      address: '東京都新宿区1-1-1',
      contact_info: '03-5555-5555',
      referral_code: `INVREG${Date.now()}`,
      invoice_registration_number: '1234567890123',
    })

    expect(error).not.toBeNull()
  })

  it('rejects invalid tax rate on invoice_items', async () => {
    const fixture = await seedInvoiceFixture()
    const { data: invoice, error: invoiceError } = await admin
      .from('invoices')
      .insert({
        company_id: fixture.issuerCompany.id,
        client_company_id: fixture.clientCompany.id,
        client_name: fixture.clientCompany.name,
        client_address: fixture.clientCompany.address,
        project_id: fixture.project.id,
        created_by_user_id: fixture.issuerUser.id,
        invoice_number: uniqueInvoiceNumber(),
        issue_date: '2026-03-19',
        subtotal_amount: 10000,
        tax_amount_10: 1000,
        total_amount: 11000,
      })
      .select()
      .single()
    expect(invoiceError).toBeNull()

    const { error } = await admin.from('invoice_items').insert({
      invoice_id: invoice!.id,
      description: '足場工事',
      quantity: 1,
      unit: '式',
      unit_price: 10000,
      tax_rate: 5,
      amount: 10000,
    })

    expect(error).not.toBeNull()
  })

  it('rejects duplicate invoice_number within the same company', async () => {
    const fixture = await seedInvoiceFixture()
    const invoiceNumber = uniqueInvoiceNumber()

    const firstInsert = await admin.from('invoices').insert({
      company_id: fixture.issuerCompany.id,
      client_company_id: fixture.clientCompany.id,
      client_name: fixture.clientCompany.name,
      created_by_user_id: fixture.issuerUser.id,
      invoice_number: invoiceNumber,
      issue_date: '2026-03-19',
      subtotal_amount: 10000,
      tax_amount_10: 1000,
      total_amount: 11000,
    })
    expect(firstInsert.error).toBeNull()

    const duplicateInsert = await admin.from('invoices').insert({
      company_id: fixture.issuerCompany.id,
      client_company_id: fixture.clientCompany.id,
      client_name: fixture.clientCompany.name,
      created_by_user_id: fixture.issuerUser.id,
      invoice_number: invoiceNumber,
      issue_date: '2026-03-20',
      subtotal_amount: 20000,
      tax_amount_10: 2000,
      total_amount: 22000,
    })

    expect(duplicateInsert.error).not.toBeNull()
  })
})

describe('Invoice RLS', () => {
  it('allows only the issuer company to read draft invoices', async () => {
    const fixture = await seedInvoiceFixture()
    const { data: invoice, error: invoiceError } = await admin
      .from('invoices')
      .insert({
        company_id: fixture.issuerCompany.id,
        client_company_id: fixture.clientCompany.id,
        client_name: fixture.clientCompany.name,
        created_by_user_id: fixture.issuerUser.id,
        invoice_number: uniqueInvoiceNumber(),
        issue_date: '2026-03-19',
        subtotal_amount: 10000,
        tax_amount_10: 1000,
        total_amount: 11000,
      })
      .select()
      .single()
    expect(invoiceError).toBeNull()

    const issuerClient = await createAuthenticatedClient(fixture.issuerUser.id)
    const clientClient = await createAuthenticatedClient(fixture.clientUser.id)
    const outsiderClient = await createAuthenticatedClient(fixture.outsiderUser.id)

    const issuerResult = await issuerClient.from('invoices').select('id').eq('id', invoice!.id).single()
    expect(issuerResult.error).toBeNull()
    expect(issuerResult.data?.id).toBe(invoice!.id)

    const clientResult = await clientClient.from('invoices').select('id').eq('id', invoice!.id)
    expect(clientResult.error).toBeNull()
    expect(clientResult.data).toEqual([])

    const outsiderResult = await outsiderClient.from('invoices').select('id').eq('id', invoice!.id)
    expect(outsiderResult.error).toBeNull()
    expect(outsiderResult.data).toEqual([])
  })

  it('allows draft updates but blocks status changes through authenticated RLS', async () => {
    const fixture = await seedInvoiceFixture()
    const { data: invoice, error: invoiceError } = await admin
      .from('invoices')
      .insert({
        company_id: fixture.issuerCompany.id,
        client_company_id: fixture.clientCompany.id,
        client_name: fixture.clientCompany.name,
        created_by_user_id: fixture.issuerUser.id,
        invoice_number: uniqueInvoiceNumber(),
        issue_date: '2026-03-19',
        subtotal_amount: 10000,
        tax_amount_10: 1000,
        total_amount: 11000,
      })
      .select()
      .single()
    expect(invoiceError).toBeNull()

    const issuerClient = await createAuthenticatedClient(fixture.issuerUser.id)
    const noteUpdate = await issuerClient
      .from('invoices')
      .update({ notes: '下書きメモ' })
      .eq('id', invoice!.id)
      .select('id, notes, status')
      .single()

    expect(noteUpdate.error).toBeNull()
    expect(noteUpdate.data?.notes).toBe('下書きメモ')
    expect(noteUpdate.data?.status).toBe('draft')

    const statusUpdate = await issuerClient
      .from('invoices')
      .update({ status: 'issued' })
      .eq('id', invoice!.id)

    expect(statusUpdate.error).not.toBeNull()
  })
})

describe('Invoice calculation rules', () => {
  it('matches the tax utility for mixed tax rates', async () => {
    const fixture = await seedInvoiceFixture()
    const items = [
      {
        description: '通常工事',
        quantity: 1,
        unit: '式',
        unit_price: 999,
        tax_rate: 10,
      },
      {
        description: '軽減品目',
        quantity: 1,
        unit: '個',
        unit_price: 999,
        tax_rate: 8,
      },
    ]
    const totals = calculateInvoiceTotals(
      items.map((item) => ({
        quantity: item.quantity,
        unitPrice: item.unit_price,
        taxRate: item.tax_rate as 8 | 10,
      }))
    )

    const { data: invoice, error: invoiceError } = await admin
      .from('invoices')
      .insert({
        company_id: fixture.issuerCompany.id,
        client_company_id: fixture.clientCompany.id,
        client_name: fixture.clientCompany.name,
        created_by_user_id: fixture.issuerUser.id,
        invoice_number: uniqueInvoiceNumber(),
        issue_date: '2026-03-19',
        subtotal_amount: totals.subtotalAmount,
        tax_amount_8: totals.taxAmount8,
        tax_amount_10: totals.taxAmount10,
        total_amount: totals.totalAmount,
      })
      .select()
      .single()
    expect(invoiceError).toBeNull()

    const { error: itemInsertError } = await admin.from('invoice_items').insert(
      items.map((item, index) => ({
        invoice_id: invoice!.id,
        description: item.description,
        quantity: item.quantity,
        unit: item.unit,
        unit_price: item.unit_price,
        tax_rate: item.tax_rate,
        amount: Math.floor(item.quantity * item.unit_price),
        sort_order: index,
      }))
    )
    expect(itemInsertError).toBeNull()

    const { data: storedInvoice, error: storedInvoiceError } = await admin
      .from('invoices')
      .select('subtotal_amount, tax_amount_8, tax_amount_10, total_amount')
      .eq('id', invoice!.id)
      .single()

    expect(storedInvoiceError).toBeNull()
    expect(storedInvoice).toEqual({
      subtotal_amount: 1998,
      tax_amount_8: 79,
      tax_amount_10: 99,
      total_amount: 2176,
    })
  })
})
