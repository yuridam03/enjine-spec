export interface PurchaseOrderItemFormValue {
  description: string
  quantity: number
  unit: string
  unitPrice: number
  taxRate: number
  amount: number
  sortOrder: number
}

export interface ApprovedApplicationOption {
  id: string
  project: {
    id: string
    title: string
    description?: string | null
    location?: string | null
    startDate?: string | null
    endDate?: string | null
    compensation?: string | null
  }
  applicantCompany: {
    id: string
    name: string
  }
}

export interface PurchaseOrderListItem {
  id: string
  orderNumber: string
  title: string
  totalAmount: number
  status: string
  createdAt: string
  orderingCompany?: { id: string; name: string } | null
  receivingCompany?: { id: string; name: string } | null
  project?: { id: string; title: string } | null
}

export interface PurchaseOrderDetailData {
  id: string
  applicationId: string
  projectId: string
  orderingCompanyId: string
  receivingCompanyId: string
  orderNumber: string
  title: string
  description: string | null
  workLocation: string | null
  workPeriodStart: string | null
  workPeriodEnd: string | null
  paymentTerms: string | null
  paymentInformation: string | null
  deliveryConditions: string | null
  specialConditions: string | null
  subtotalAmount: number
  taxAmount: number
  totalAmount: number
  status: string
  pdfUrl: string | null
  rejectionReason: string | null
  createdAt: string
  updatedAt: string
  items: Array<PurchaseOrderItemFormValue & { id?: string }>
  orderingCompany?: {
    id: string
    name: string
    address?: string | null
    contactInfo?: string | null
  } | null
  receivingCompany?: {
    id: string
    name: string
    address?: string | null
    contactInfo?: string | null
  } | null
  project?: { id: string; title: string } | null
}
