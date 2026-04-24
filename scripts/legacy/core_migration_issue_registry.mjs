import {
  asStringArray,
  looksLikeEncodedLegacyGarbage,
  sanitizeLegacyCategoryLabel,
  sanitizeLegacyFreeText,
} from './core_migration_mapping.mjs'

function cloneSourceBundle(sourceBundle) {
  return structuredClone(sourceBundle)
}

function collectCompanySpecialtyGarbageMatches(companies) {
  const matches = []

  for (const item of companies) {
    const props = item.properties ?? {}
    const garbageFields = []

    for (const fieldName of [
      'constructionType',
      'constructionWorkDistinction',
      'mainConstruction',
    ]) {
      const values = asStringArray(props[fieldName])
      if (values.some((value) => looksLikeEncodedLegacyGarbage(value))) {
        garbageFields.push(fieldName)
      }
    }

    if (garbageFields.length > 0) {
      matches.push({
        legacyId: item.id,
        companyName: props.name || '(unknown)',
        fields: garbageFields,
      })
    }
  }

  return matches
}

function collectProjectCategoryGarbageMatches(items, sourceKind) {
  const matches = []

  for (const item of items) {
    const props = item.properties ?? {}
    const garbageFields = []

    for (const fieldName of [
      'constructionType',
      'buildingTypeParent',
      'buildingTypeChild',
      'constructionWorkDistinction',
      'recruitmentType',
      'applicationConditions',
      'requiredQualifications',
      'qualifications',
    ]) {
      const values = asStringArray(props[fieldName])
      if (values.some((value) => looksLikeEncodedLegacyGarbage(value))) {
        garbageFields.push(fieldName)
      }
    }

    if (garbageFields.length > 0) {
      matches.push({
        legacyId: item.id,
        sourceKind,
        title: props.title || '(unknown)',
        fields: garbageFields,
      })
    }
  }

  return matches
}

function collectProjectCompensationGarbageMatches(items, sourceKind) {
  const matches = []

  for (const item of items) {
    const props = item.properties ?? {}
    const garbageFields = []

    for (const fieldName of [
      'paymentSchedule',
      'totalPrice',
      'compensation',
      'budget',
      'salary',
      'companyInfo',
    ]) {
      const value = props[fieldName]
      if (typeof value === 'string' && looksLikeEncodedLegacyGarbage(value)) {
        garbageFields.push(fieldName)
      }
    }

    if (garbageFields.length > 0) {
      matches.push({
        legacyId: item.id,
        sourceKind,
        title: props.title || '(unknown)',
        fields: garbageFields,
      })
    }
  }

  return matches
}

function sanitizeCategoryFieldValue(value) {
  if (Array.isArray(value)) {
    return value
      .map((entry) => sanitizeLegacyCategoryLabel(entry))
      .filter(Boolean)
  }

  if (typeof value === 'string') {
    return sanitizeLegacyCategoryLabel(value) ?? ''
  }

  return value
}

function countEncodedFragments(value) {
  if (typeof value !== 'string' || value.length === 0) return 0
  const matches = value.match(/[0-9a-f]{24,}/gi)
  return matches ? matches.length : 0
}

export const coreMigrationKnownFixers = [
  {
    id: 'encoded_company_specialties',
    title: 'Drop encoded legacy garbage from company specialty source fields',
    detect(sourceBundle) {
      const matches = collectCompanySpecialtyGarbageMatches(sourceBundle.companies ?? [])
      return {
        id: this.id,
        title: this.title,
        phase: 'source',
        fixable: true,
        count: matches.length,
        sample: matches.slice(0, 10),
      }
    },
    apply(sourceBundle) {
      const next = cloneSourceBundle(sourceBundle)
      let touchedCompanies = 0

      for (const item of next.companies ?? []) {
        const props = item.properties ?? {}
        const before = JSON.stringify({
          constructionType: props.constructionType,
          constructionWorkDistinction: props.constructionWorkDistinction,
          mainConstruction: props.mainConstruction,
        })

        props.constructionType = sanitizeCategoryFieldValue(props.constructionType)
        props.constructionWorkDistinction = sanitizeCategoryFieldValue(props.constructionWorkDistinction)
        props.mainConstruction = sanitizeCategoryFieldValue(props.mainConstruction)

        const after = JSON.stringify({
          constructionType: props.constructionType,
          constructionWorkDistinction: props.constructionWorkDistinction,
          mainConstruction: props.mainConstruction,
        })

        if (before !== after) {
          touchedCompanies += 1
        }
      }

      return {
        sourceBundle: next,
        result: {
          fixerId: this.id,
          touchedCompanies,
        },
      }
    },
  },
  {
    id: 'encoded_project_categories',
    title: 'Drop encoded legacy garbage from project category and qualification fields',
    detect(sourceBundle) {
      const matches = [
        ...collectProjectCategoryGarbageMatches(sourceBundle.collaborators ?? [], 'collaborators'),
        ...collectProjectCategoryGarbageMatches(sourceBundle.projects ?? [], 'projects'),
      ]
      return {
        id: this.id,
        title: this.title,
        phase: 'source',
        fixable: true,
        count: matches.length,
        sample: matches.slice(0, 10),
      }
    },
    apply(sourceBundle) {
      const next = cloneSourceBundle(sourceBundle)
      let touchedProjects = 0

      for (const collectionName of ['collaborators', 'projects']) {
        for (const item of next[collectionName] ?? []) {
          const props = item.properties ?? {}
          const before = JSON.stringify({
            constructionType: props.constructionType,
            buildingTypeParent: props.buildingTypeParent,
            buildingTypeChild: props.buildingTypeChild,
            constructionWorkDistinction: props.constructionWorkDistinction,
            recruitmentType: props.recruitmentType,
            applicationConditions: props.applicationConditions,
            requiredQualifications: props.requiredQualifications,
            qualifications: props.qualifications,
          })

          props.constructionType = sanitizeCategoryFieldValue(props.constructionType)
          props.buildingTypeParent = sanitizeCategoryFieldValue(props.buildingTypeParent)
          props.buildingTypeChild = sanitizeCategoryFieldValue(props.buildingTypeChild)
          props.constructionWorkDistinction = sanitizeCategoryFieldValue(props.constructionWorkDistinction)
          props.recruitmentType = sanitizeCategoryFieldValue(props.recruitmentType)
          props.applicationConditions = sanitizeCategoryFieldValue(props.applicationConditions)
          props.requiredQualifications = sanitizeCategoryFieldValue(props.requiredQualifications)
          props.qualifications = sanitizeCategoryFieldValue(props.qualifications)

          const after = JSON.stringify({
            constructionType: props.constructionType,
            buildingTypeParent: props.buildingTypeParent,
            buildingTypeChild: props.buildingTypeChild,
            constructionWorkDistinction: props.constructionWorkDistinction,
            recruitmentType: props.recruitmentType,
            applicationConditions: props.applicationConditions,
            requiredQualifications: props.requiredQualifications,
            qualifications: props.qualifications,
          })

          if (before !== after) {
            touchedProjects += 1
          }
        }
      }

      return {
        sourceBundle: next,
        result: {
          fixerId: this.id,
          touchedProjects,
        },
      }
    },
  },
  {
    id: 'encoded_project_compensation',
    title: 'Drop encoded legacy garbage from project compensation source fields',
    detect(sourceBundle) {
      const matches = [
        ...collectProjectCompensationGarbageMatches(sourceBundle.collaborators ?? [], 'collaborators'),
        ...collectProjectCompensationGarbageMatches(sourceBundle.projects ?? [], 'projects'),
      ]
      return {
        id: this.id,
        title: this.title,
        phase: 'source',
        fixable: true,
        count: matches.length,
        sample: matches.slice(0, 10),
      }
    },
    apply(sourceBundle) {
      const next = cloneSourceBundle(sourceBundle)
      let touchedProjects = 0

      for (const collectionName of ['collaborators', 'projects']) {
        for (const item of next[collectionName] ?? []) {
          const props = item.properties ?? {}
          const before = JSON.stringify({
            paymentSchedule: props.paymentSchedule,
            totalPrice: props.totalPrice,
            compensation: props.compensation,
            budget: props.budget,
            salary: props.salary,
            companyInfo: props.companyInfo,
          })

          props.paymentSchedule = sanitizeLegacyFreeText(props.paymentSchedule)
          props.totalPrice = sanitizeLegacyFreeText(props.totalPrice)
          props.compensation = sanitizeLegacyFreeText(props.compensation)
          props.budget = sanitizeLegacyFreeText(props.budget)
          props.salary = sanitizeLegacyFreeText(props.salary)
          props.companyInfo = sanitizeLegacyFreeText(props.companyInfo)

          const after = JSON.stringify({
            paymentSchedule: props.paymentSchedule,
            totalPrice: props.totalPrice,
            compensation: props.compensation,
            budget: props.budget,
            salary: props.salary,
            companyInfo: props.companyInfo,
          })

          if (before !== after) {
            touchedProjects += 1
          }
        }
      }

      return {
        sourceBundle: next,
        result: {
          fixerId: this.id,
          touchedProjects,
        },
      }
    },
  },
]

export function runCoreMigrationKnownFixers(sourceBundle, options = {}) {
  const autoFixKnown = options.autoFixKnown !== false
  let working = cloneSourceBundle(sourceBundle)
  const detectedIssues = []
  const appliedFixes = []
  const remainingIssues = []

  for (const fixer of coreMigrationKnownFixers) {
    const issue = fixer.detect(working)
    if (!issue || issue.count === 0) {
      continue
    }

    detectedIssues.push(issue)

    if (!autoFixKnown || issue.fixable !== true) {
      remainingIssues.push(issue)
      continue
    }

    const applied = fixer.apply(working)
    working = applied.sourceBundle
    appliedFixes.push(applied.result)

    const postIssue = fixer.detect(working)
    if (postIssue && postIssue.count > 0) {
      remainingIssues.push(postIssue)
    }
  }

  return {
    sourceBundle: working,
    detectedIssues,
    appliedFixes,
    remainingIssues,
    summary: {
      autoFixKnown,
      detectedCount: detectedIssues.reduce((sum, issue) => sum + issue.count, 0),
      appliedCount: appliedFixes.reduce(
        (sum, fix) => sum + (fix.touchedCompanies || 0) + (fix.touchedProjects || 0),
        0,
      ),
      remainingCount: remainingIssues.reduce((sum, issue) => sum + issue.count, 0),
      detectedIssueIds: detectedIssues.map((issue) => issue.id),
      appliedFixerIds: appliedFixes.map((fix) => fix.fixerId),
      remainingIssueIds: remainingIssues.map((issue) => issue.id),
    },
  }
}

export function detectTransformedCoreIssues(transformed) {
  const contaminatedCompanies = (transformed.companyRows ?? [])
    .filter((row) => {
      return (
        countEncodedFragments(row.specialties) > 0 ||
        countEncodedFragments(row.strengths) > 0
      )
    })
    .map((row) => ({
      companyId: row.id,
      companyName: row.name,
      specialtiesFragments: countEncodedFragments(row.specialties),
      strengthsFragments: countEncodedFragments(row.strengths),
    }))

  const contaminatedProjects = (transformed.projectRows ?? [])
    .filter((row) => {
      const categories = Array.isArray(row.required_job_categories)
        ? JSON.stringify(row.required_job_categories)
        : ''
      const qualifications = Array.isArray(row.required_qualifications)
        ? JSON.stringify(row.required_qualifications)
        : ''
      const compensation = typeof row.compensation === 'string' ? row.compensation : ''
      return (
        countEncodedFragments(categories) > 0 ||
        countEncodedFragments(qualifications) > 0 ||
        countEncodedFragments(compensation) > 0
      )
    })
    .map((row) => ({
      projectId: row.id,
      title: row.title,
      categoryFragments: countEncodedFragments(JSON.stringify(row.required_job_categories ?? [])),
      qualificationFragments: countEncodedFragments(JSON.stringify(row.required_qualifications ?? [])),
      compensationFragments: countEncodedFragments(row.compensation ?? ''),
    }))

  const issues = []

  if (contaminatedCompanies.length > 0) {
    issues.push({
      id: 'encoded_fragments_in_transformed_companies',
      title: 'Transformed company text fields still contain encoded fragments',
      phase: 'transformed',
      fixable: false,
      count: contaminatedCompanies.length,
      sample: contaminatedCompanies.slice(0, 10),
    })
  }

  if (contaminatedProjects.length > 0) {
    issues.push({
      id: 'encoded_fragments_in_transformed_projects',
      title: 'Transformed project fields still contain encoded fragments',
      phase: 'transformed',
      fixable: false,
      count: contaminatedProjects.length,
      sample: contaminatedProjects.slice(0, 10),
    })
  }

  return issues
}
