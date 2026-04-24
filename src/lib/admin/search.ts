function escapePostgrestLikeValue(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/[%_*]/g, '\\$&')
}

function buildOrGroup(filters: string[]): string {
  if (filters.length === 1) {
    return filters[0]
  }

  return `or(${filters.join(',')})`
}

function unwrapOrGroup(filter: string): string {
  if (filter.startsWith('or(') && filter.endsWith(')')) {
    return filter.slice(3, -1)
  }

  return filter
}

export function normalizeAdminCursorTimestamp(timestamp: string): string {
  const normalized = new Date(timestamp)
  if (Number.isNaN(normalized.getTime())) {
    return timestamp
  }

  return normalized.toISOString()
}

export function buildAdminListCursor(timestamp: string, id: string): string {
  return `${normalizeAdminCursorTimestamp(timestamp)}|${id}`
}

function buildAdminCursorFilter({
  cursor,
  ascending,
  timestampColumn = 'created_at',
  idColumn = 'id',
}: {
  cursor: string
  ascending: boolean
  timestampColumn?: string
  idColumn?: string
}): string | null {
  const separatorIndex = cursor.lastIndexOf('|')
  if (separatorIndex <= 0 || separatorIndex === cursor.length - 1) {
    return null
  }

  const cursorDate = cursor.slice(0, separatorIndex)
  const cursorId = cursor.slice(separatorIndex + 1)
  const timestampOperator = ascending ? 'gt' : 'lt'
  const idOperator = ascending ? 'gt' : 'lt'

  return buildOrGroup([
    `${timestampColumn}.${timestampOperator}.${cursorDate}`,
    `and(${timestampColumn}.eq.${cursorDate},${idColumn}.${idOperator}.${cursorId})`,
  ])
}

export function buildAdminOrIlikeFilter(columns: string[], query: string): string {
  const pattern = `%22*${escapePostgrestLikeValue(query)}*%22`
  return columns.map((column) => `${column}.ilike.${pattern}`).join(',')
}

export function buildAdminListOrFilter({
  searchColumns,
  query,
  cursor,
  ascending,
  timestampColumn = 'created_at',
  idColumn = 'id',
}: {
  searchColumns: string[]
  query: string | null
  cursor: string | null
  ascending: boolean
  timestampColumn?: string
  idColumn?: string
}): string | null {
  const groups: string[] = []

  if (query) {
    groups.push(buildOrGroup(buildAdminOrIlikeFilter(searchColumns, query).split(',')))
  }

  if (cursor) {
    const cursorFilter = buildAdminCursorFilter({
      cursor,
      ascending,
      timestampColumn,
      idColumn,
    })
    if (cursorFilter) {
      groups.push(cursorFilter)
    }
  }

  if (groups.length === 0) {
    return null
  }

  if (groups.length === 1) {
    return unwrapOrGroup(groups[0])
  }

  return `and(${groups.join(',')})`
}
