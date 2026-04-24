import { generateGeminiText } from './providers/gemini'
import { generateOpenAiText } from './providers/openai'

const DESCRIPTION_MAX_LENGTH = 5000
const DEFAULT_PROVIDER = 'gemini'

export type JobPostingAiProvider = 'gemini' | 'openai'

export type JobPostingAiDraftEnv = Record<string, string | undefined>

export type JobPostingDescriptionDraftInput = {
  companyName: string
  title: string
  jobType?: string
  salaryType?: string | null
  salaryMinAmount?: number | null
  salaryMaxAmount?: number | null
  state?: string
  city?: string
  station?: string
  benefits?: string
  workingHours?: string
  holiday?: string
  requirements?: string
  businessContents?: string
  jobInformation?: string
}

type GenerateJobPostingDescriptionDraftOptions = {
  env?: JobPostingAiDraftEnv
}

function readProvider(env: JobPostingAiDraftEnv): JobPostingAiProvider {
  return env.AI_PROVIDER === 'openai' ? 'openai' : DEFAULT_PROVIDER
}

function readProviderApiKey(
  provider: JobPostingAiProvider,
  env: JobPostingAiDraftEnv,
): string | null {
  if (provider === 'openai') {
    return env.OPENAI_API_KEY?.trim() || null
  }

  return env.GEMINI_API_KEY?.trim() || null
}

function formatSalary(input: JobPostingDescriptionDraftInput): string | null {
  if (!input.salaryType) {
    return null
  }

  if (input.salaryType === 'piecework') {
    return '給与形態: 出来高'
  }

  if (input.salaryType === 'negotiable') {
    return '給与形態: 応相談'
  }

  const amounts = [input.salaryMinAmount, input.salaryMaxAmount]
    .filter((value): value is number => typeof value === 'number')
    .map((value) => `${value.toLocaleString('ja-JP')}円`)

  if (amounts.length === 2) {
    return `給与形態: ${input.salaryType} / ${amounts[0]}〜${amounts[1]}`
  }

  if (amounts.length === 1) {
    return `給与形態: ${input.salaryType} / ${amounts[0]}`
  }

  return `給与形態: ${input.salaryType}`
}

function normalizeDraft(text: string): string {
  return text
    .trim()
    .replace(/^```(?:markdown|md|text)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim()
}

function buildPromptField(label: string, value: string | null | undefined): string | null {
  if (!value) {
    return null
  }

  const normalized = value.trim()
  if (!normalized) {
    return null
  }

  return `${label}: ${normalized}`
}

export function buildJobPostingDescriptionDraftPrompt(
  input: JobPostingDescriptionDraftInput,
): string {
  const fields = [
    buildPromptField('会社名', input.companyName),
    buildPromptField('募集職種', input.title),
    buildPromptField('雇用形態', input.jobType),
    formatSalary(input),
    buildPromptField(
      '勤務地',
      [input.state, input.city].filter(Boolean).join(' ') || undefined,
    ),
    buildPromptField('最寄り駅', input.station),
    buildPromptField('福利厚生', input.benefits),
    buildPromptField('勤務時間', input.workingHours),
    buildPromptField('休日', input.holiday),
    buildPromptField('応募条件', input.requirements),
    buildPromptField('事業内容', input.businessContents),
    buildPromptField('職場情報・PR', input.jobInformation),
  ].filter((value): value is string => Boolean(value))

  return [
    '日本の建設業向け求人票の「仕事内容」欄に入れる下書きを日本語で作成してください。',
    '誇大表現は禁止です。',
    '入力にない事実は補わないでください。',
    '箇条書きではなく自然な本文で、2〜4段落程度にまとめてください。',
    '出力は仕事内容本文だけにしてください。',
    '',
    '参考情報:',
    ...fields,
  ].join('\n')
}

export function isJobPostingAiDraftConfigured(
  env: JobPostingAiDraftEnv = process.env,
): boolean {
  const provider = readProvider(env)
  return Boolean(readProviderApiKey(provider, env))
}

export async function generateJobPostingDescriptionDraft(
  input: JobPostingDescriptionDraftInput,
  options: GenerateJobPostingDescriptionDraftOptions = {},
): Promise<string> {
  const env = options.env ?? process.env
  const provider = readProvider(env)
  const apiKey = readProviderApiKey(provider, env)

  if (!apiKey) {
    throw new Error('AI draft provider is not configured')
  }

  const prompt = buildJobPostingDescriptionDraftPrompt(input)
  const rawText =
    provider === 'openai'
      ? await generateOpenAiText({
          apiKey,
          prompt,
          model: env.OPENAI_MODEL?.trim() || undefined,
        })
      : await generateGeminiText({
          apiKey,
          prompt,
        })

  const description = normalizeDraft(rawText)

  if (!description) {
    throw new Error('AI draft response was empty')
  }

  if (description.length > DESCRIPTION_MAX_LENGTH) {
    throw new Error('AI draft response exceeded the maximum length')
  }

  return description
}
