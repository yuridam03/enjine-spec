import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockGenerateGeminiText = vi.fn()
const mockGenerateOpenAiText = vi.fn()

vi.mock('@/lib/ai/providers/gemini', () => ({
  generateGeminiText: (...args: unknown[]) => mockGenerateGeminiText(...args),
}))

vi.mock('@/lib/ai/providers/openai', () => ({
  generateOpenAiText: (...args: unknown[]) => mockGenerateOpenAiText(...args),
}))

import {
  buildJobPostingTitleDraftPrompt,
  generateJobPostingTitleDraft,
  isJobPostingTitleDraftConfigured,
} from '@/lib/ai/job-posting-title-draft'

describe('job-posting-title-draft', () => {
  beforeEach(() => {
    mockGenerateGeminiText.mockReset()
    mockGenerateOpenAiText.mockReset()
  })

  it('builds a prompt with company and job context', () => {
    const prompt = buildJobPostingTitleDraftPrompt({
      companyName: '円陣建設',
      jobType: 'full_time',
      businessContents: 'マンション改修工事',
      description: '施工管理・現場調整を担当',
    })

    expect(prompt).toContain('会社名: 円陣建設')
    expect(prompt).toContain('雇用形態: full_time')
    expect(prompt).toContain('事業内容: マンション改修工事')
    expect(prompt).toContain('仕事内容: 施工管理・現場調整を担当')
    expect(prompt).toContain('40 文字以内')
  })

  it('uses Gemini by default when configured', async () => {
    mockGenerateGeminiText.mockResolvedValue('施工管理スタッフ')

    const result = await generateJobPostingTitleDraft(
      { companyName: '円陣建設', description: '施工管理・現場調整を担当' },
      { env: { GEMINI_API_KEY: 'test-gemini-key' } },
    )

    expect(result).toBe('施工管理スタッフ')
    expect(mockGenerateGeminiText).toHaveBeenCalledTimes(1)
    expect(mockGenerateOpenAiText).not.toHaveBeenCalled()
  })

  it('uses OpenAI when AI_PROVIDER=openai', async () => {
    mockGenerateOpenAiText.mockResolvedValue('現場管理スタッフ')

    const result = await generateJobPostingTitleDraft(
      { companyName: '円陣建設', description: '施工管理・現場調整を担当' },
      {
        env: {
          AI_PROVIDER: 'openai',
          OPENAI_API_KEY: 'test-openai-key',
          OPENAI_MODEL: 'gpt-4o-mini',
        },
      },
    )

    expect(result).toBe('現場管理スタッフ')
    expect(mockGenerateOpenAiText).toHaveBeenCalledTimes(1)
    expect(mockGenerateGeminiText).not.toHaveBeenCalled()
  })

  it('normalizes a quoted multi-line response', async () => {
    mockGenerateGeminiText.mockResolvedValue('「施工管理スタッフ」\n補足文')

    const result = await generateJobPostingTitleDraft(
      { companyName: '円陣建設', description: '施工管理・現場調整を担当' },
      { env: { GEMINI_API_KEY: 'test-gemini-key' } },
    )

    expect(result).toBe('施工管理スタッフ')
  })

  it('rejects empty provider responses', async () => {
    mockGenerateGeminiText.mockResolvedValue('   ')

    await expect(
      generateJobPostingTitleDraft(
        { companyName: '円陣建設', description: '施工管理・現場調整を担当' },
        { env: { GEMINI_API_KEY: 'test-gemini-key' } },
      ),
    ).rejects.toThrow('AI draft response was empty')
  })

  it('rejects responses longer than 40 characters', async () => {
    mockGenerateGeminiText.mockResolvedValue('あ'.repeat(41))

    await expect(
      generateJobPostingTitleDraft(
        { companyName: '円陣建設', description: '施工管理・現場調整を担当' },
        { env: { GEMINI_API_KEY: 'test-gemini-key' } },
      ),
    ).rejects.toThrow('AI draft response exceeded the maximum length')
  })

  it('reports whether the current environment is configured', () => {
    expect(isJobPostingTitleDraftConfigured({ GEMINI_API_KEY: 'x' })).toBe(true)
    expect(
      isJobPostingTitleDraftConfigured({
        AI_PROVIDER: 'openai',
        OPENAI_API_KEY: 'x',
      }),
    ).toBe(true)
    expect(isJobPostingTitleDraftConfigured({})).toBe(false)
  })
})
