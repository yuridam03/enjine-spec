import { generateGeminiText } from './providers/gemini'
import { generateOpenAiText } from './providers/openai'
import { isJobPostingTitleDraftConfigured } from './job-posting-title-draft'

const TITLE_MAX_LENGTH = 200
const DESCRIPTION_MAX_LENGTH = 5000
const DEFAULT_PROVIDER = 'gemini' as const

type AiEnv = Record<string, string | undefined>
type Provider = 'gemini' | 'openai'

function readProvider(env: AiEnv): Provider {
  return env.AI_PROVIDER === 'openai' ? 'openai' : DEFAULT_PROVIDER
}

function readProviderApiKey(provider: Provider, env: AiEnv): string | null {
  if (provider === 'openai') {
    return env.OPENAI_API_KEY?.trim() || null
  }
  return env.GEMINI_API_KEY?.trim() || null
}

function buildPromptField(label: string, value: string | null | undefined): string | null {
  if (!value) return null
  const n = value.trim()
  if (!n) return null
  return `${label}: ${n}`
}

function normalizeOneLineTitle(text: string): string {
  return (
    text
      .trim()
      .replace(/^```(?:markdown|md|text)?\s*/i, '')
      .replace(/\s*```$/, '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean)
      ?.replace(/^[-*・0-9.)\s]+/, '')
      .replace(/^「/, '')
      .replace(/」$/, '')
      .trim() ?? ''
  )
}

function normalizeDescription(text: string): string {
  return text
    .trim()
    .replace(/^```(?:markdown|md|text)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim()
}

export type ProjectTitleDraftInput = {
  companyName: string
  location?: string
  requiredJobCategoriesText?: string
  buildingType?: string
  compensation?: string
  startDate?: string
  endDate?: string
}

function buildProjectTitlePrompt(input: ProjectTitleDraftInput): string {
  const fields = [
    buildPromptField('企業名', input.companyName),
    buildPromptField('現場住所', input.location),
    buildPromptField('必要職種（候補）', input.requiredJobCategoriesText),
    buildPromptField('建物種別', input.buildingType),
    buildPromptField('報酬条件', input.compensation),
    buildPromptField('作業期間', input.startDate && input.endDate ? `${input.startDate}〜${input.endDate}` : undefined),
  ].filter((v): v is string => Boolean(v))

  return [
    '日本の建設現場向けの「案件名」を日本語で1行だけ作ってください（現場作業の募集の見出し）。',
    '誇大表現は禁止。入力にない事実は補わないでください。',
    `文字数は ${TITLE_MAX_LENGTH} 文字以内にしてください。`,
    '本文や箇条書き、句読点のみの行は出さないでください。',
    '',
    '参考情報:',
    ...fields,
  ].join('\n')
}

export async function generateProjectTitleDraft(
  input: ProjectTitleDraftInput,
  options: { env?: AiEnv } = {},
): Promise<string> {
  const env = options.env ?? process.env
  const provider = readProvider(env)
  const apiKey = readProviderApiKey(provider, env)
  if (!apiKey) {
    throw new Error('AI draft provider is not configured')
  }
  const prompt = buildProjectTitlePrompt(input)
  const rawText =
    provider === 'openai'
      ? await generateOpenAiText({ apiKey, prompt, model: env.OPENAI_MODEL?.trim() || undefined })
      : await generateGeminiText({ apiKey, prompt })
  const t = normalizeOneLineTitle(rawText)
  if (!t) {
    throw new Error('AI draft response was empty')
  }
  if (t.length > TITLE_MAX_LENGTH) {
    return t.slice(0, TITLE_MAX_LENGTH)
  }
  return t
}

export type ProjectDescriptionDraftInput = {
  companyName: string
  title?: string
  location?: string
  requiredJobCategoriesText?: string
  buildingType?: string
  compensation?: string
  startDate?: string
  endDate?: string
  recruitmentDeadline?: string
  paymentSchedule?: string
  requiredQualificationsText?: string
  requiredExperienceYears?: string
  constructionNewOrPublicNotes?: string
}

function buildProjectDescriptionPrompt(input: ProjectDescriptionDraftInput): string {
  const period =
    input.startDate && input.endDate ? `${input.startDate}〜${input.endDate}` : input.startDate || input.endDate
  const fields = [
    buildPromptField('企業名', input.companyName),
    buildPromptField('案件名', input.title),
    buildPromptField('現場住所', input.location),
    buildPromptField('必要職種', input.requiredJobCategoriesText),
    buildPromptField('建物種別', input.buildingType),
    buildPromptField('報酬条件', input.compensation),
    buildPromptField('作業期間', period),
    buildPromptField('募集期日', input.recruitmentDeadline),
    buildPromptField('支払いスケジュール', input.paymentSchedule),
    buildPromptField('必要な資格', input.requiredQualificationsText),
    buildPromptField('経験年数', input.requiredExperienceYears),
    buildPromptField('施工区分メモ', input.constructionNewOrPublicNotes),
  ].filter((v): v is string => Boolean(v))

  return [
    '日本の建設案件の「作業内容」欄用の文面を、日本語で作ってください。',
    '箇条書きでも段落でも可。誇大・虚偽は避け、入力の範囲内で建設案件として自然な文にしてください。',
    '入力にない作業手順の細部は、一般的な想定の範囲に留めて短く扱うこと。',
    `全角換算 ${DESCRIPTION_MAX_LENGTH} 文字以内。`,
    '',
    '参考情報:',
    ...fields,
  ].join('\n')
}

export async function generateProjectDescriptionDraft(
  input: ProjectDescriptionDraftInput,
  options: { env?: AiEnv } = {},
): Promise<string> {
  const env = options.env ?? process.env
  const provider = readProvider(env)
  const apiKey = readProviderApiKey(provider, env)
  if (!apiKey) {
    throw new Error('AI draft provider is not configured')
  }
  const prompt = buildProjectDescriptionPrompt(input)
  const rawText =
    provider === 'openai'
      ? await generateOpenAiText({ apiKey, prompt, model: env.OPENAI_MODEL?.trim() || undefined })
      : await generateGeminiText({ apiKey, prompt })
  const d = normalizeDescription(rawText)
  if (!d) {
    throw new Error('AI draft response was empty')
  }
  if (d.length > DESCRIPTION_MAX_LENGTH) {
    throw new Error('AI draft response exceeded the maximum length')
  }
  return d
}

export function isAdminProjectAiDraftConfigured(env: AiEnv = process.env): boolean {
  return isJobPostingTitleDraftConfigured(env)
}
