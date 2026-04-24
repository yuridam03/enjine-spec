import { generateGeminiText } from './providers/gemini'
import { generateOpenAiText } from './providers/openai'

const TITLE_MAX_LENGTH = 40
const DEFAULT_PROVIDER = 'gemini'

export type JobPostingAiProvider = 'gemini' | 'openai'

export type JobPostingAiDraftEnv = Record<string, string | undefined>

export type JobPostingTitleDraftInput = {
  companyName: string
  jobType?: string
  businessContents?: string
  jobInformation?: string
  description?: string
}

type GenerateJobPostingTitleDraftOptions = {
  env?: JobPostingAiDraftEnv
}

function readProvider(env: JobPostingAiDraftEnv): JobPostingAiProvider {
  return env.AI_PROVIDER === 'openai' ? 'openai' : DEFAULT_PROVIDER
}

function readProviderApiKey(provider: JobPostingAiProvider, env: JobPostingAiDraftEnv): string | null {
  if (provider === 'openai') {
    return env.OPENAI_API_KEY?.trim() || null
  }

  return env.GEMINI_API_KEY?.trim() || null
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

function normalizeTitle(text: string): string {
  const normalized = text
    .trim()
    .replace(/^```(?:markdown|md|text)?\s*/i, '')
    .replace(/\s*```$/, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean)
    ?.replace(/^[-*・0-9.)\s]+/, '')
    .replace(/^「/, '')
    .replace(/」$/, '')
    .trim()

  return normalized ?? ''
}

export function buildJobPostingTitleDraftPrompt(input: JobPostingTitleDraftInput): string {
  const fields = [
    buildPromptField('会社名', input.companyName),
    buildPromptField('雇用形態', input.jobType),
    buildPromptField('事業内容', input.businessContents),
    buildPromptField('職場情報・PR', input.jobInformation),
    buildPromptField('仕事内容', input.description),
  ].filter((value): value is string => Boolean(value))

  return [
    '日本の建設業向け求人票に掲載する「募集職種タイトル」を日本語で1件だけ作成してください。',
    '誇大表現は禁止です。',
    '入力にない事実は補わないでください。',
    `出力は ${TITLE_MAX_LENGTH} 文字以内のタイトル1件だけにしてください。`,
    '説明文や箇条書き、引用符は不要です。',
    '',
    '参考情報:',
    ...fields,
  ].join('\n')
}

export function isJobPostingTitleDraftConfigured(
  env: JobPostingAiDraftEnv = process.env,
): boolean {
  const provider = readProvider(env)
  return Boolean(readProviderApiKey(provider, env))
}

export async function generateJobPostingTitleDraft(
  input: JobPostingTitleDraftInput,
  options: GenerateJobPostingTitleDraftOptions = {},
): Promise<string> {
  const env = options.env ?? process.env
  const provider = readProvider(env)
  const apiKey = readProviderApiKey(provider, env)

  if (!apiKey) {
    throw new Error('AI draft provider is not configured')
  }

  const prompt = buildJobPostingTitleDraftPrompt(input)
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

  const title = normalizeTitle(rawText)

  if (!title) {
    throw new Error('AI draft response was empty')
  }

  if (title.length > TITLE_MAX_LENGTH) {
    throw new Error('AI draft response exceeded the maximum length')
  }

  return title
}
