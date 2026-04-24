const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini'

type GenerateOpenAiTextArgs = {
  apiKey: string
  prompt: string
  model?: string
}

export async function generateOpenAiText({
  apiKey,
  prompt,
  model = DEFAULT_OPENAI_MODEL,
}: GenerateOpenAiTextArgs): Promise<string> {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.7,
      messages: [
        {
          role: 'system',
          content:
            'You write concise, factual Japanese job-description drafts. Do not invent facts and return only the body text.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
    }),
  })

  if (!response.ok) {
    throw new Error(`OpenAI request failed with status ${response.status}`)
  }

  const data = (await response.json()) as {
    choices?: Array<{
      message?: {
        content?: string
      }
    }>
  }

  const text = data.choices?.[0]?.message?.content?.trim()

  if (!text) {
    throw new Error('OpenAI returned an empty response')
  }

  return text
}
