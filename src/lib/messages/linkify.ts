const URL_PATTERN = /https?:\/\/[^\s<>"']+/g
const TRAILING_PUNCTUATION = /[),.!?]+$/

export interface MessageContentPart {
  type: 'text' | 'link'
  value: string
}

function splitTrailingPunctuation(url: string): { url: string; trailing: string } {
  const match = url.match(TRAILING_PUNCTUATION)
  if (!match) {
    return { url, trailing: '' }
  }

  const trailing = match[0]
  return {
    url: url.slice(0, trailing.length * -1),
    trailing,
  }
}

export function linkifyMessageText(content: string): MessageContentPart[] {
  if (!content) {
    return []
  }

  const parts: MessageContentPart[] = []
  let lastIndex = 0

  for (const match of content.matchAll(URL_PATTERN)) {
    const rawUrl = match[0]
    const start = match.index ?? 0

    if (start > lastIndex) {
      parts.push({ type: 'text', value: content.slice(lastIndex, start) })
    }

    const { url, trailing } = splitTrailingPunctuation(rawUrl)
    parts.push({ type: 'link', value: url })
    if (trailing) {
      parts.push({ type: 'text', value: trailing })
    }

    lastIndex = start + rawUrl.length
  }

  if (lastIndex < content.length) {
    parts.push({ type: 'text', value: content.slice(lastIndex) })
  }

  return parts
}

function getAttachmentPathname(url: string): string {
  try {
    return new URL(url).pathname.toLowerCase()
  } catch {
    return url.toLowerCase()
  }
}

export function isMessageImageUrl(url: string): boolean {
  const pathname = getAttachmentPathname(url)
  return ['.jpg', '.jpeg', '.png'].some((extension) => pathname.endsWith(extension))
}
