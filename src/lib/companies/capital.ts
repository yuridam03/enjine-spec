function trimTrailingZeros(value: string): string {
  return value.replace(/(?:\.0+|(\.\d*?[1-9])0+)$/, '$1')
}

export function yenToManYen(value: number | null | undefined): string {
  if (value == null) return ''
  const manYen = value / 10000
  if (Number.isInteger(manYen)) {
    return String(manYen)
  }
  return trimTrailingZeros(manYen.toFixed(2))
}

export function manYenToYen(value: string): number | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) {
    return null
  }
  return Math.round(Number(trimmed) * 10000)
}

export function formatCapitalAmountInManYen(value: number | null | undefined): string | null {
  if (value == null) return null
  return `${yenToManYen(value)}万円`
}
