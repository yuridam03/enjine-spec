export interface ConstructionRecordRow {
  id: string
  user_id: string
  content: string
  count: number
  years_of_experience: number
  created_at: string
  updated_at: string
}

export interface ConstructionRecordResponse {
  id: string
  userId: string
  content: string
  count: number
  yearsOfExperience: number
  createdAt: string
  updatedAt: string
}

export function constructionRecordRowToResponse(
  row: ConstructionRecordRow
): ConstructionRecordResponse {
  return {
    id: row.id,
    userId: row.user_id,
    content: row.content,
    count: row.count,
    yearsOfExperience: row.years_of_experience,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}
