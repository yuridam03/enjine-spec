import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { JobPostingForm } from '@/components/job-postings/JobPostingForm'

const mockPush = vi.fn()
const mockRefresh = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
}))

describe('JobPostingForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    global.fetch = vi.fn()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
  })

  it('renders create mode with all required fields', () => {
    render(<JobPostingForm mode="create" />)

    expect(screen.getByLabelText(/募集職種/)).toBeInTheDocument()
    expect(screen.getByLabelText(/仕事内容/)).toBeInTheDocument()
    expect(screen.getByLabelText(/都道府県/)).toBeInTheDocument()
    expect(screen.getByLabelText(/市区町村/)).toBeInTheDocument()
    expect(screen.getByLabelText(/給与/)).toBeInTheDocument()
    expect(screen.getByLabelText(/雇用形態/)).toBeInTheDocument()
    expect(screen.getByLabelText(/福利厚生/)).toBeInTheDocument()
    expect(screen.getByLabelText(/加入保険/)).toBeInTheDocument()
    expect(screen.getByLabelText(/受動喫煙防止措置/)).toBeInTheDocument()
    expect(screen.getByLabelText(/勤務時間/)).toBeInTheDocument()
    expect(screen.getByLabelText(/休日/)).toBeInTheDocument()
    expect(screen.getByLabelText(/契約期間/)).toBeInTheDocument()
    expect(
      screen.getByText((_, element) => element?.textContent === '求人画像 *'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('求人画像を追加するには、先に下書き求人を作成します。審査提出時は画像が1枚以上必要です。'),
    ).toBeInTheDocument()
  })

  it('renders optional fields', () => {
    render(<JobPostingForm mode="create" />)

    expect(screen.getByLabelText(/最寄り駅/)).toBeInTheDocument()
    expect(screen.getByLabelText(/応募条件/)).toBeInTheDocument()
    expect(screen.getByLabelText(/募集人数/)).toBeInTheDocument()
    expect(screen.getByLabelText(/学歴/)).toBeInTheDocument()
    expect(screen.getByLabelText(/試用期間/)).toBeInTheDocument()
    expect(screen.getByLabelText(/事業内容/)).toBeInTheDocument()
    expect(screen.getByLabelText(/職場情報/)).toBeInTheDocument()
  })

  it('prefills business contents from company summary in create mode only', () => {
    render(
      <JobPostingForm
        mode="create"
        companyBusinessSummary={'対応業種: 建築工事業\n得意分野: 木造住宅'}
      />
    )

    const businessContents = screen.getByLabelText(/事業内容/) as HTMLTextAreaElement
    expect(businessContents.value).toBe('対応業種: 建築工事業\n得意分野: 木造住宅')
    expect(screen.getByText('会社情報を再反映')).toBeInTheDocument()
  })

  it('shows draft save and submit buttons', () => {
    render(<JobPostingForm mode="create" />)

    expect(screen.getByText('下書き保存')).toBeInTheDocument()
    expect(screen.getByText('審査に提出')).toBeInTheDocument()
  })

  it('validates title is required for draft save', async () => {
    render(<JobPostingForm mode="create" />)

    fireEvent.click(screen.getByText('下書き保存'))

    await waitFor(() => {
      expect(screen.getByText('募集職種は必須です')).toBeInTheDocument()
    })
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('sends draft save request with only title', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => ({ jobPosting: { id: 'jpst_NEW' } }),
    })

    render(<JobPostingForm mode="create" />)

    fireEvent.change(screen.getByLabelText(/募集職種/), {
      target: { value: 'テスト職種' },
    })
    fireEvent.click(screen.getByText('下書き保存'))

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/job-postings',
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('"status":"draft"'),
        })
      )
    })
  })

  it('renders edit mode with initial data', () => {
    const initialData = {
      id: 'jpst_TEST001',
      companyId: 'cmp_TEST001',
      referenceNumber: 'JP-001',
      title: '既存求人',
      description: '説明文',
      state: '東京都',
      city: '新宿区',
      station: '新宿駅',
      salary: '月給30万',
      salaryType: 'monthly',
      salaryMinAmount: 300000,
      salaryMaxAmount: null,
      jobType: 'full_time',
      benefits: '社保完備',
      insurance: '雇用保険',
      preventSmoke: '屋内禁煙',
      workingHours: '9-18時',
      holiday: '土日祝',
      contractPeriod: '期間なし',
      requirements: null,
      headcount: null,
      education: null,
      trialPeriod: null,
      businessContents: null,
      jobInformation: null,
      imageUrls: [],
      status: 'draft',
      rejectionReason: null,
      publishedAt: null,
      expiresAt: null,
      createdAt: '2026-03-14T00:00:00Z',
      updatedAt: '2026-03-14T00:00:00Z',
    }

    render(<JobPostingForm mode="edit" initialData={initialData} />)

    expect(screen.getByDisplayValue('既存求人')).toBeInTheDocument()
    expect(screen.getByDisplayValue('説明文')).toBeInTheDocument()
    expect(screen.getByDisplayValue('新宿駅')).toBeInTheDocument()
    expect(screen.queryByText('会社情報を再反映')).not.toBeInTheDocument()
  })

  it('does not overwrite edit mode business contents with company summary', () => {
    const initialData = {
      id: 'jpst_TEST001',
      companyId: 'cmp_TEST001',
      referenceNumber: 'JP-001',
      title: '既存求人',
      description: '説明文',
      state: '東京都',
      city: '新宿区',
      station: '新宿駅',
      salary: '月給30万',
      salaryType: 'monthly',
      salaryMinAmount: 300000,
      salaryMaxAmount: null,
      jobType: 'full_time',
      benefits: '社保完備',
      insurance: '雇用保険',
      preventSmoke: '屋内禁煙',
      workingHours: '9-18時',
      holiday: '土日祝',
      contractPeriod: '期間なし',
      requirements: null,
      headcount: null,
      education: null,
      trialPeriod: null,
      businessContents: '求人固有の事業内容',
      jobInformation: null,
      imageUrls: [],
      status: 'draft',
      rejectionReason: null,
      publishedAt: null,
      expiresAt: null,
      createdAt: '2026-03-14T00:00:00Z',
      updatedAt: '2026-03-14T00:00:00Z',
    }

    render(
      <JobPostingForm
        mode="edit"
        initialData={initialData}
        companyBusinessSummary="対応業種: 建築工事業"
      />
    )

    expect(screen.getByDisplayValue('求人固有の事業内容')).toBeInTheDocument()
    expect(screen.queryByText('会社情報を再反映')).not.toBeInTheDocument()
  })

  it('reapplies company summary only when the button is clicked', () => {
    render(
      <JobPostingForm
        mode="create"
        companyBusinessSummary={'対応業種: 建築工事業\n得意分野: 木造住宅'}
      />
    )

    const businessContents = screen.getByLabelText(/事業内容/) as HTMLTextAreaElement
    fireEvent.change(businessContents, {
      target: { value: '手入力の事業内容' },
    })
    expect(businessContents.value).toBe('手入力の事業内容')

    fireEvent.click(screen.getByText('会社情報を再反映'))

    expect(businessContents.value).toBe('対応業種: 建築工事業\n得意分野: 木造住宅')
  })

  it('shows published resubmission UI in published edit mode', () => {
    const initialData = {
      id: 'jpst_TEST001',
      companyId: 'cmp_TEST001',
      referenceNumber: 'JP-001',
      title: '公開中求人',
      description: '説明文',
      state: '東京都',
      city: '新宿区',
      station: '新宿駅',
      salary: '月給30万',
      salaryType: 'monthly',
      salaryMinAmount: 300000,
      salaryMaxAmount: null,
      jobType: 'full_time',
      benefits: '社保完備',
      insurance: '雇用保険',
      preventSmoke: '屋内禁煙',
      workingHours: '9-18時',
      holiday: '土日祝',
      contractPeriod: '期間なし',
      requirements: '普通免許',
      headcount: 2,
      education: null,
      trialPeriod: null,
      businessContents: null,
      jobInformation: null,
      imageUrls: ['https://example.com/photo.jpg'],
      status: 'published',
      rejectionReason: null,
      publishedAt: '2026-04-01T00:00:00Z',
      expiresAt: null,
      createdAt: '2026-03-14T00:00:00Z',
      updatedAt: '2026-03-14T00:00:00Z',
    }

    render(<JobPostingForm mode="edit" initialData={initialData} />)

    expect(screen.getByText('保存して再審査へ')).toBeInTheDocument()
    expect(screen.queryByText('下書き保存')).not.toBeInTheDocument()
    expect(screen.queryByText('審査に提出')).not.toBeInTheDocument()
    expect(screen.getByText(/公開中の求人画像は、この再審査フローでは変更できません/)).toBeInTheDocument()
  })

  it('redirects published resubmission to detail with success notice', async () => {
    const initialData = {
      id: 'jpst_TEST001',
      companyId: 'cmp_TEST001',
      referenceNumber: 'JP-001',
      title: '公開中求人',
      description: '説明文',
      state: '東京都',
      city: '新宿区',
      station: '新宿駅',
      salary: '月給30万',
      salaryType: 'monthly',
      salaryMinAmount: 300000,
      salaryMaxAmount: null,
      jobType: 'full_time',
      benefits: '社保完備',
      insurance: '雇用保険',
      preventSmoke: '屋内禁煙',
      workingHours: '9-18時',
      holiday: '土日祝',
      contractPeriod: '期間なし',
      requirements: '普通免許',
      headcount: 2,
      education: null,
      trialPeriod: null,
      businessContents: null,
      jobInformation: null,
      imageUrls: ['https://example.com/photo.jpg'],
      status: 'published',
      rejectionReason: null,
      publishedAt: '2026-04-01T00:00:00Z',
      expiresAt: null,
      createdAt: '2026-03-14T00:00:00Z',
      updatedAt: '2026-03-14T00:00:00Z',
    }

    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => ({
        jobPosting: {
          ...initialData,
          status: 'under_review',
          updatedAt: '2026-04-10T10:00:00Z',
        },
      }),
    })

    render(<JobPostingForm mode="edit" initialData={initialData} />)

    fireEvent.click(screen.getByRole('button', { name: '保存して再審査へ' }))

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/job-postings/jpst_TEST001?notice=resubmitted')
    })
    expect(mockRefresh).not.toHaveBeenCalled()
  })

  it('shows cancel button when onCancel provided', () => {
    const onCancel = vi.fn()
    render(<JobPostingForm mode="create" onCancel={onCancel} />)

    const cancelButton = screen.getByText('キャンセル')
    expect(cancelButton).toBeInTheDocument()
    fireEvent.click(cancelButton)
    expect(onCancel).toHaveBeenCalled()
  })

  it('shows AI draft button only when enabled and keeps it disabled until title is entered', () => {
    render(<JobPostingForm mode="create" enableAiDescriptionDraft />)

    const button = screen.getByRole('button', { name: 'AIで下書き生成' })
    expect(button).toBeDisabled()
    expect(screen.getByText('AI下書き生成には、先に募集職種の入力が必要です。')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/募集職種/), {
      target: { value: '施工管理' },
    })

    expect(button).not.toBeDisabled()
  })

  it('shows the AI title button and keeps it disabled until seed fields are entered', () => {
    render(<JobPostingForm mode="create" enableAiDescriptionDraft />)

    const button = screen.getByRole('button', { name: 'AIでタイトル案を作る' })
    expect(button).toBeDisabled()
    expect(
      screen.getByText('AIタイトル生成には、仕事内容・事業内容・職場情報のいずれか、または雇用形態の入力が必要です。')
    ).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/仕事内容/), {
      target: { value: '施工管理・現場調整を担当します' },
    })

    expect(button).not.toBeDisabled()
  })

  it('fills the title with an AI-generated draft', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => ({ title: '施工管理スタッフ' }),
    })

    render(<JobPostingForm mode="create" enableAiDescriptionDraft />)

    fireEvent.change(screen.getByLabelText(/仕事内容/), {
      target: { value: '施工管理・現場調整を担当します' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'AIでタイトル案を作る' }))

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/job-postings/ai-title',
        expect.objectContaining({
          method: 'POST',
        }),
      )
    })

    expect(screen.getByDisplayValue('施工管理スタッフ')).toBeInTheDocument()
    expect(screen.getByText('AIタイトル案を反映しました。送信前に必ず確認してください。')).toBeInTheDocument()
  })

  it('does not replace an existing title when confirm is cancelled', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false)

    render(<JobPostingForm mode="create" enableAiDescriptionDraft />)

    fireEvent.change(screen.getByLabelText(/募集職種/), {
      target: { value: '既存タイトル' },
    })
    fireEvent.change(screen.getByLabelText(/仕事内容/), {
      target: { value: '施工管理・現場調整を担当します' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'AIでタイトル案を作る' }))

    expect(confirmSpy).toHaveBeenCalled()
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('fills the description with an AI-generated draft', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => ({ description: 'AI生成された仕事内容です。' }),
    })

    render(<JobPostingForm mode="create" enableAiDescriptionDraft />)

    fireEvent.change(screen.getByLabelText(/募集職種/), {
      target: { value: '施工管理' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'AIで下書き生成' }))

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/job-postings/ai-draft',
        expect.objectContaining({
          method: 'POST',
        }),
      )
    })

    expect(screen.getByDisplayValue('AI生成された仕事内容です。')).toBeInTheDocument()
    expect(screen.getByText('AI生成文です。送信前に必ず確認してください。')).toBeInTheDocument()
  })

  it('does not replace an existing description when confirm is cancelled', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false)

    render(<JobPostingForm mode="create" enableAiDescriptionDraft />)

    fireEvent.change(screen.getByLabelText(/募集職種/), {
      target: { value: '施工管理' },
    })
    fireEvent.change(screen.getByLabelText(/仕事内容/), {
      target: { value: '既存の説明文' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'AIで下書き生成' }))

    expect(confirmSpy).toHaveBeenCalled()
    expect(global.fetch).not.toHaveBeenCalled()
  })
})
