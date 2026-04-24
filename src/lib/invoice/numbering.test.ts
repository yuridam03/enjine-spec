import { describe, expect, it, vi } from 'vitest'
import { generateInvoiceNumber } from '@/lib/invoice/numbering'

describe('generateInvoiceNumber', () => {
  it('calls rpc and returns the generated invoice number', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'INV-00042', error: null })
    const result = await generateInvoiceNumber({ rpc } as never, 'cmp_TEST000000000000000001')

    expect(result).toBe('INV-00042')
    expect(rpc).toHaveBeenCalledWith('generate_invoice_number', {
      p_company_id: 'cmp_TEST000000000000000001',
    })
  })

  it('throws when rpc fails', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: 'boom' } })

    await expect(
      generateInvoiceNumber({ rpc } as never, 'cmp_TEST000000000000000001')
    ).rejects.toThrow('Failed to generate invoice number')
  })
})
