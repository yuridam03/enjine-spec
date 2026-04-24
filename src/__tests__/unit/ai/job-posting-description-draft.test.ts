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
  buildJobPostingDescriptionDraftPrompt,
  generateJobPostingDescriptionDraft,
  isJobPostingAiDraftConfigured,
} from '@/lib/ai/job-posting-description-draft'

describe('job-posting-description-draft', () => {
  beforeEach(() => {
    mockGenerateGeminiText.mockReset()
    mockGenerateOpenAiText.mockReset()
  })

  it('builds a prompt with company, title, location, and salary context', () => {
    const prompt = buildJobPostingDescriptionDraftPrompt({
      companyName: '円陣建設',
      title: '施工管理',
      salaryType: 'monthly',
      salaryMinAmount: 320000,
      salaryMaxAmount: 450000,
      state: '東京都',
      city: '渋谷区',
      benefits: '社会保険完備',
    })

    expect(prompt).toContain('会社名: 円陣建設')
    expect(prompt).toContain('募集職種: 施工管理')
    expect(prompt).toContain('勤務地: 東京都 渋谷区')
    expect(prompt).toContain('給与形態: monthly / 320,000円〜450,000円')
    expect(prompt).toContain('出力は仕事内容本文だけにしてください')
  })

  it('uses Gemini by default when configured', async () => {
    mockGenerateGeminiText.mockResolvedValue('生成された仕事内容です')

    const result = await generateJobPostingDescriptionDraft(
      {
        companyName: '円陣建設',
        title: '大工',
      },
      {
        env: {
          GEMINI_API_KEY: 'test-gemini-key',
        },
      },
    )

    expect(result).toBe('生成された仕事内容です')
    expect(mockGenerateGeminiText).toHaveBeenCalledTimes(1)
    expect(mockGenerateOpenAiText).not.toHaveBeenCalled()
  })

  it('uses OpenAI when AI_PROVIDER=openai', async () => {
    mockGenerateOpenAiText.mockResolvedValue('OpenAI generated body')

    const result = await generateJobPostingDescriptionDraft(
      {
        companyName: '円陣建設',
        title: '施工管理',
      },
      {
        env: {
          AI_PROVIDER: 'openai',
          OPENAI_API_KEY: 'test-openai-key',
          OPENAI_MODEL: 'gpt-4o-mini',
        },
      },
    )

    expect(result).toBe('OpenAI generated body')
    expect(mockGenerateOpenAiText).toHaveBeenCalledTimes(1)
    expect(mockGenerateGeminiText).not.toHaveBeenCalled()
  })

  it('rejects empty provider responses', async () => {
    mockGenerateGeminiText.mockResolvedValue('   ')

    await expect(
      generateJobPostingDescriptionDraft(
        {
          companyName: '円陣建設',
          title: '施工管理',
        },
        {
          env: {
            GEMINI_API_KEY: 'test-gemini-key',
          },
        },
      ),
    ).rejects.toThrow('AI draft response was empty')
  })

  it('rejects responses longer than 5000 characters', async () => {
    mockGenerateGeminiText.mockResolvedValue('あ'.repeat(5001))

    await expect(
      generateJobPostingDescriptionDraft(
        {
          companyName: '円陣建設',
          title: '施工管理',
        },
        {
          env: {
            GEMINI_API_KEY: 'test-gemini-key',
          },
        },
      ),
    ).rejects.toThrow('AI draft response exceeded the maximum length')
  })

  it('reports whether the current environment is configured', () => {
    expect(isJobPostingAiDraftConfigured({ GEMINI_API_KEY: 'x' })).toBe(true)
    expect(
      isJobPostingAiDraftConfigured({
        AI_PROVIDER: 'openai',
        OPENAI_API_KEY: 'x',
      }),
    ).toBe(true)
    expect(isJobPostingAiDraftConfigured({})).toBe(false)
  })
})
