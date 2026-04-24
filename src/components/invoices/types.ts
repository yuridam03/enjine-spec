export type InvoiceStatus = 'draft' | 'issued' | 'payment_confirmed' | 'cancelled'
export type PaymentMethod = 'bank_transfer' | 'cash' | 'other'

export interface InvoiceItemFormValue {
  id?: string
  invoiceId?: string
  description: string
  quantity: number
  unit: string
  unitPrice: number
  taxRate: 8 | 10
  amount: number
  sortOrder: number
  createdAt?: string
}

export interface PaymentRecordData {
  id: string
  invoiceId: string
  amount: number
  paymentDate: string
  paymentMethod: PaymentMethod
  notes: string | null
  recordedByUserId: string
  createdAt: string
}

export interface InvoiceDetailData {
  id: string
  companyId: string
  clientCompanyId: string | null
  clientName: string
  clientAddress: string | null
  projectId: string | null
  orderId: string | null
  invoiceNumber: string
  issueDate: string
  dueDate: string | null
  status: InvoiceStatus
  subtotalAmount: number
  taxAmount8: number
  taxAmount10: number
  totalAmount: number
  notes: string | null
  pdfUrl: string | null
  issuerName: string | null
  issuerAddress: string | null
  issuerRegistrationNumber: string | null
  clientNameSnapshot: string | null
  clientAddressSnapshot: string | null
  issuedAt: string | null
  paymentConfirmedAt: string | null
  createdByUserId: string
  createdAt: string
  updatedAt: string
  items: InvoiceItemFormValue[]
  paymentRecords: PaymentRecordData[]
}

export interface InvoiceListItem {
  id: string
  invoiceNumber: string
  clientName: string
  issueDate: string
  totalAmount: number
  status: InvoiceStatus
}

export interface InvoiceFormPayload {
  clientCompanyId?: string | null
  clientName: string
  clientAddress?: string | null
  projectId?: string | null
  issueDate: string
  dueDate?: string | null
  notes?: string | null
  items: Array<{
    description: string
    quantity: number
    unit: string
    unitPrice: number
    taxRate: 8 | 10
  }>
}
