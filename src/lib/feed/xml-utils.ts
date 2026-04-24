/** Escape XML special characters: &, <, >, ", ' */
export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/** Wrap text in a CDATA section, safely splitting any ]]> occurrences */
export function wrapCdata(text: string): string {
  const escaped = text.replace(/\]\]>/g, ']]]]><![CDATA[>')
  return `<![CDATA[${escaped}]]>`
}

/**
 * Wrap a value in an XML tag. Returns empty string if value is null/undefined.
 * When useCdata is true, the value is wrapped in a CDATA section instead of being escaped.
 */
export function wrapTag(
  name: string,
  value: string | null,
  useCdata?: boolean
): string {
  if (value == null) return ''
  const content = useCdata ? wrapCdata(value) : escapeXml(value)
  return `<${name}>${content}</${name}>`
}
