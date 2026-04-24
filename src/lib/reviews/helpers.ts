export interface ReviewResponse {
  id: string
  projectId: string
  reviewerCompanyId: string
  targetCompanyId: string
  rating: number
  comment: string | null
  createdAt: string
}

export interface ReviewListItemResponse {
  id: string
  projectId: string
  projectTitle: string
  reviewerCompanyId: string
  reviewerCompanyName: string
  reviewerCompanyLogoUrl: string | null
  targetCompanyId: string
  rating: number
  comment: string | null
  createdAt: string
}

export function reviewRowToResponse(row: Record<string, unknown>): ReviewResponse {
  return {
    id: row.id as string,
    projectId: row.project_id as string,
    reviewerCompanyId: row.reviewer_company_id as string,
    targetCompanyId: row.target_company_id as string,
    rating: row.rating as number,
    comment: (row.comment as string) ?? null,
    createdAt: row.created_at as string,
  }
}
