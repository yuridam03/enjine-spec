/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

type QueryResponse = {
  count?: number | null
  data: unknown
  error: unknown
}

const mockSupabaseChain: Record<string, ReturnType<typeof vi.fn>> & {
  then?: (resolve: (value: QueryResponse) => unknown, reject?: (error: unknown) => unknown) => Promise<unknown>
} = {
  from: vi.fn(),
  select: vi.fn(),
  eq: vi.fn(),
  neq: vi.fn(),
}

let responseQueue: QueryResponse[] = []
let responseIndex = 0

function queueResponse(response: QueryResponse) {
  responseQueue.push(response)
}

mockSupabaseChain.from.mockReturnValue(mockSupabaseChain)
mockSupabaseChain.select.mockReturnValue(mockSupabaseChain)
mockSupabaseChain.eq.mockReturnValue(mockSupabaseChain)
mockSupabaseChain.neq.mockReturnValue(mockSupabaseChain)
mockSupabaseChain.then = function (
  resolve: (value: QueryResponse) => unknown,
  reject?: (error: unknown) => unknown,
) {
  const next = responseQueue[responseIndex++] ?? { data: null, error: null, count: 0 }
  return Promise.resolve(next).then(resolve, reject)
}

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => mockSupabaseChain,
}))

describe('admin count helpers', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    responseQueue = []
    responseIndex = 0
    mockSupabaseChain.from.mockReturnValue(mockSupabaseChain)
    mockSupabaseChain.select.mockReturnValue(mockSupabaseChain)
    mockSupabaseChain.eq.mockReturnValue(mockSupabaseChain)
    mockSupabaseChain.neq.mockReturnValue(mockSupabaseChain)
  })

  it('uses head count queries for project summary counts', async () => {
    queueResponse({ data: null, error: null, count: 3 })
    queueResponse({ data: null, error: null, count: 5 })
    queueResponse({ data: null, error: null, count: 1 })
    queueResponse({ data: null, error: null, count: 11 })

    const { getAdminProjectCounts } = await import('@/lib/admin/projects/list')
    const counts = await getAdminProjectCounts()

    expect(counts).toEqual({
      underReview: 3,
      published: 5,
      rejected: 1,
      total: 11,
    })
    expect(mockSupabaseChain.select).toHaveBeenCalledWith('id', { count: 'exact', head: true })
  })

  it('uses head count queries for job posting summary counts', async () => {
    queueResponse({ data: null, error: null, count: 2 })
    queueResponse({ data: null, error: null, count: 4 })
    queueResponse({ data: null, error: null, count: 1 })
    queueResponse({ data: null, error: null, count: 3 })
    queueResponse({ data: null, error: null, count: 10 })

    const { getAdminJobPostingCounts } = await import('@/lib/admin/job-postings/list')
    const counts = await getAdminJobPostingCounts()

    expect(counts).toEqual({
      underReview: 2,
      published: 4,
      rejected: 1,
      closed: 3,
      total: 10,
    })
    expect(mockSupabaseChain.select).toHaveBeenCalledWith('id', { count: 'exact', head: true })
    expect(mockSupabaseChain.neq).toHaveBeenCalledWith('status', 'draft')
  })
})
