import { asString, cleanText, stableId } from './core_migration_mapping.mjs'

export const CORE_ROOT_KINDS = new Set(['users', 'companies', 'jobs', 'collaborators', 'projects'])
export const ARCHIVE_ONLY_ROOT_KINDS = new Set([
  'changeLogs',
  'rooms',
  'broadcasts',
  'adminTemplates',
  'jobForms',
  'tags',
  'matchingLogs',
  'notifications',
  'topics',
  'promotions',
])
export const IGNORE_ROOT_KINDS = new Set([
  'logs',
  'searchLogs',
  'btnClicks',
  'urlClicks',
  'dailyAnalysis',
  'config',
  'tikTokProfile',
])

export function classifyRootKind(rootKind) {
  if (CORE_ROOT_KINDS.has(rootKind)) return 'core_migration'
  if (ARCHIVE_ONLY_ROOT_KINDS.has(rootKind)) return 'archive_only'
  if (IGNORE_ROOT_KINDS.has(rootKind)) return 'ignore'
  return 'ignore'
}

export function defaultIncludedRootKinds() {
  return [...CORE_ROOT_KINDS, ...ARCHIVE_ONLY_ROOT_KINDS].sort()
}

function pathString(pathSegments) {
  return pathSegments.flatMap((segment) => [segment.kind, segment.id]).join('/')
}

function pickFirstFilled(properties, keys) {
  for (const key of keys) {
    const value = properties?.[key]
    const normalized = asString(value) ?? cleanText(value)
    if (normalized) {
      return normalized
    }
  }
  return null
}

export function resolveCurrentEntityLink(record, linkSets) {
  if (record.rootKind === 'companies') {
    const currentId = stableId('cmp', `legacy-company:${record.rootId}`)
    if (linkSets.companyIds.has(currentId)) {
      return { currentEntityType: 'company', currentEntityId: currentId }
    }
    return { currentEntityType: null, currentEntityId: null }
  }

  if (record.rootKind === 'collaborators') {
    const currentId = stableId('prj', `legacy-collaborators:${record.rootId}`)
    if (linkSets.projectIds.has(currentId)) {
      return { currentEntityType: 'project', currentEntityId: currentId }
    }
    return { currentEntityType: null, currentEntityId: null }
  }

  if (record.rootKind === 'projects') {
    const currentId = stableId('prj', `legacy-projects:${record.rootId}`)
    if (linkSets.projectIds.has(currentId)) {
      return { currentEntityType: 'project', currentEntityId: currentId }
    }
    return { currentEntityType: null, currentEntityId: null }
  }

  if (record.rootKind === 'jobs') {
    const currentId = stableId('jpst', `legacy-job:${record.rootId}`)
    if (linkSets.jobPostingIds.has(currentId)) {
      return { currentEntityType: 'job_posting', currentEntityId: currentId }
    }
    return { currentEntityType: null, currentEntityId: null }
  }

  return { currentEntityType: null, currentEntityId: null }
}

export function buildArchiveEntityRow(record, { importRunId, linkSets }) {
  const classification = classifyRootKind(record.rootKind)
  if (classification === 'ignore') {
    return null
  }

  const properties = record.payload ?? {}
  const { currentEntityType, currentEntityId } = resolveCurrentEntityLink(record, linkSets)
  const now = new Date().toISOString()

  return {
    id: stableId('lgy', pathString(record.pathSegments)),
    import_run_id: importRunId,
    classification,
    root_kind: record.rootKind,
    root_id: record.rootId,
    entity_kind: record.entityKind,
    entity_id: record.entityId,
    path: pathString(record.pathSegments),
    path_segments: record.pathSegments,
    depth: record.depth,
    is_root: record.isRoot,
    source_shard: record.source?.shard ?? null,
    source_offset: Number.isFinite(record.source?.offset) ? record.source.offset : null,
    payload: properties,
    title: pickFirstFilled(properties, ['title', 'subject', 'name']),
    display_name: pickFirstFilled(properties, [
      'displayName',
      'name',
      'representativeName',
      'representativeLastName',
    ]),
    status: asString(properties.status),
    current_entity_type: currentEntityType,
    current_entity_id: currentEntityId,
    updated_at: now,
  }
}
