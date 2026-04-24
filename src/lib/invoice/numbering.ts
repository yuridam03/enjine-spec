import type { SupabaseClient } from '@supabase/supabase-js'

export async function generateInvoiceNumber(
  supabase: Pick<SupabaseClient, 'rpc'>,
  companyId: string
): Promise<string> {
  const { data, error } = await supabase.rpc('generate_invoice_number', {
    p_company_id: companyId,
  })

  if (error || typeof data !== 'string') {
    throw new Error('Failed to generate invoice number')
  }

  return data
}
