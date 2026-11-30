/**
 * Import merge statistics (v375): pure module for the post import-merge
 * summary, a continuation of the import chain GAP #2, family statistics
 * pillar of VISION-stemmagraph. The reporting pattern follows the Gramps
 * importer: a post-import report per format, a pattern reference rather than
 * a code copy. Input shape sources: the real types in
 * src/lib/gedcom/importMergePlan.ts (MergePlanEntry status
 * NEW/MATCH_CANDIDATE/SKIPPED, matchType EXID/UID/REFN, xrefMap) and
 * src/lib/gedcom/applyImportPlan.ts (ImportApplyReport: createdMembers,
 * duplicateXrefs, failedMembers, createdRelations, skippedRelations with a
 * reason, failedRelations, memberWarnings). Strict parser pattern references:
 * preferred-spouse-summary.ts and divorce-rate-by-marriage-cohort.ts. Pattern
 * reference, not a code copy. No server/ imports, no prisma, no fetch, no
 * system Date, no I/O: a pure transformation of arrays into numbers.
 *
 * Contract: computeImportMergeStatistics(payload) accepts the object { plan,
 * report, treeBefore }.
 *   plan.entries: array { source: 'INDI'|'FAM', status:
 *   'NEW'|'MATCH_CANDIDATE'|'SKIPPED', matchType?: 'EXID'|'UID'|'REFN' }.
 *   plan.skipped: array { source: 'INDI'|'FAM', reason: string } (reason =
 *   skipReason of the skipped entry v373).
 *   plan.xrefMap: Record<string, string> from the v373 remap.
 *   report.createdMembers: array { xref?: string }.
 *   report.duplicateXrefs: array (string | undefined).
 *   report.failedMembers: array { xref?: string, error: string }.
 *   report.createdRelations: non-negative integer.
 *   report.skippedRelations: array { reason: string }.
 *   report.failedRelations: array { error: string }.
 *   report.memberWarnings: array { warning: string }.
 *   treeBefore: { persons: number, families: number }.
 *
 * Number rules:
 *   1. Distinct counting: duplicatesDetected = number of DISTINCT xrefs in
 *   duplicateXrefs (trim, skip undefined, dedup, case 8 v372 reference).
 *   xrefsRemapped = number of xrefMap keys.
 *   2. Mandatory invariant: personsIncoming = personsNew +
 *   matchCandidates.total + skippedPersons; familiesIncoming mirrors the
 *   same. Incoming = entries plus skipped per source.
 *   3. treeAfter = treeBefore + New per category. MATCH_CANDIDATE does not
 *   add to the tree: a candidate is not a merge, the decision belongs to the
 *   caller. delta = New.
 *   4. byReason, byWarning, and the matchType breakdown: string keys sorted
 *   ASC (deterministic), the matchType breakdown keys are always complete
 *   even when zero, no entries = empty object.
 *   5. Every number is a non-negative integer.
 *
 * Strict indexed parsing pattern v370/v373/v374 (prefix
 * import-merge-statistics): payload, plan, report, or treeBefore not an
 * object; the seven arrays in plan/report not arrays; an entry not an object
 * or an invalid source or status; MATCH_CANDIDATE without matchType; xrefMap
 * not an object of string to string; createdRelations, treeBefore.persons, or
 * treeBefore.families negative, non-integer, or missing; reason, warning, or
 * error not a string all THROW an indexed Error instead of being silently
 * filtered. An empty input (empty arrays, empty xrefMap, treeBefore 0/0) is
 * VALID: zero output, treeAfter equals treeBefore, delta 0.
 *
 * Deterministic: pure counter aggregation, keys sorted ASC, identical input
 * yields an identical result. No randomness, no system clock, no I/O on the
 * data path.
 */

export type ImportStatsSource = 'INDI' | 'FAM'
export type ImportStatsStatus = 'NEW' | 'MATCH_CANDIDATE' | 'SKIPPED'
export type ImportStatsMatchType = 'EXID' | 'UID' | 'REFN'

export interface ImportStatsPlanEntry {
  source: ImportStatsSource
  status: ImportStatsStatus
  matchType?: ImportStatsMatchType
}

export interface ImportStatsSkippedEntry {
  source: ImportStatsSource
  reason: string
}

export interface ImportStatsPlan {
  entries: ImportStatsPlanEntry[]
  skipped: ImportStatsSkippedEntry[]
  xrefMap: Record<string, string>
}

export interface ImportStatsReport {
  createdMembers: { xref?: string }[]
  duplicateXrefs: (string | undefined)[]
  failedMembers: { xref?: string; error: string }[]
  createdRelations: number
  skippedRelations: { reason: string }[]
  failedRelations: { error: string }[]
  memberWarnings: { warning: string }[]
}

export interface ImportStatsTreeShape {
  persons: number
  families: number
}

export interface ImportMergeStatisticsPayload {
  plan: ImportStatsPlan
  report: ImportStatsReport
  treeBefore: ImportStatsTreeShape
}

export interface ImportMergeStatisticsResult {
  personsIncoming: number
  familiesIncoming: number
  personsNew: number
  familiesNew: number
  matchCandidates: {
    total: number
    byEXID: number
    byUID: number
    byREFN: number
  }
  skippedInput: {
    total: number
    byReason: Record<string, number>
  }
  xrefsRemapped: number
  duplicatesDetected: number
  membersFailed: number
  relationsCreated: number
  relationsSkipped: {
    total: number
    byReason: Record<string, number>
  }
  relationsFailed: number
  memberWarnings: {
    total: number
    byWarning: Record<string, number>
  }
  treeBefore: ImportStatsTreeShape
  treeAfter: ImportStatsTreeShape
  delta: ImportStatsTreeShape
}

const ERROR_PREFIX = 'import-merge-statistics'

const SOURCES: readonly ImportStatsSource[] = ['INDI', 'FAM']
const STATUSES: readonly ImportStatsStatus[] = ['NEW', 'MATCH_CANDIDATE', 'SKIPPED']
const MATCH_TYPES: readonly ImportStatsMatchType[] = ['EXID', 'UID', 'REFN']

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Strict non-negative integer; missing, fractional, or negative is rejected. */
function parseCount(raw: unknown, path: string): number {
  if (raw === undefined) {
    throw new Error(`${ERROR_PREFIX}: ${path} missing`)
  }
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0) {
    throw new Error(`${ERROR_PREFIX}: ${path} must be a non-negative integer`)
  }
  return raw
}

function parseSource(raw: unknown, path: string): ImportStatsSource {
  if (typeof raw !== 'string' || !SOURCES.includes(raw as ImportStatsSource)) {
    throw new Error(`${ERROR_PREFIX}: ${path} source must be INDI or FAM`)
  }
  return raw as ImportStatsSource
}

function parseStatus(raw: unknown, path: string): ImportStatsStatus {
  if (typeof raw !== 'string' || !STATUSES.includes(raw as ImportStatsStatus)) {
    throw new Error(
      `${ERROR_PREFIX}: ${path} status must be NEW, MATCH_CANDIDATE, or SKIPPED`,
    )
  }
  return raw as ImportStatsStatus
}

function parseMatchType(
  raw: unknown,
  path: string,
): ImportStatsMatchType | undefined {
  if (raw === undefined) return undefined
  if (typeof raw !== 'string' || !MATCH_TYPES.includes(raw as ImportStatsMatchType)) {
    throw new Error(`${ERROR_PREFIX}: ${path} matchType must be EXID, UID, or REFN`)
  }
  return raw as ImportStatsMatchType
}

/**
 * Frequency counter with keys sorted ASC. Keys are always non-empty strings:
 * empty values are rejected by the strict parser before reaching here.
 */
function countByKey(items: string[]): Record<string, number> {
  const counts = new Map<string, number>()
  for (const key of items) {
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const sorted: Record<string, number> = {}
  for (const key of [...counts.keys()].sort()) {
    const total = counts.get(key)
    if (total !== undefined) sorted[key] = total
  }
  return sorted
}

export function computeImportMergeStatistics(
  payload: unknown,
): ImportMergeStatisticsResult {
  if (!isPlainObject(payload)) {
    throw new Error(`${ERROR_PREFIX}: payload must be an object`)
  }
  if (!isPlainObject(payload.plan)) {
    throw new Error(`${ERROR_PREFIX}: plan must be an object`)
  }
  if (!isPlainObject(payload.report)) {
    throw new Error(`${ERROR_PREFIX}: report must be an object`)
  }
  if (!isPlainObject(payload.treeBefore)) {
    throw new Error(`${ERROR_PREFIX}: treeBefore must be an object`)
  }

  const plan = payload.plan
  const report = payload.report
  const treeBefore: ImportStatsTreeShape = {
    persons: parseCount(payload.treeBefore.persons, 'treeBefore.persons'),
    families: parseCount(payload.treeBefore.families, 'treeBefore.families'),
  }

  if (!Array.isArray(plan.entries)) {
    throw new Error(`${ERROR_PREFIX}: plan.entries must be an array`)
  }
  if (!Array.isArray(plan.skipped)) {
    throw new Error(`${ERROR_PREFIX}: plan.skipped must be an array`)
  }
  if (!isPlainObject(plan.xrefMap)) {
    throw new Error(`${ERROR_PREFIX}: plan.xrefMap must be an object of string to string`)
  }
  for (const [key, value] of Object.entries(plan.xrefMap)) {
    if (typeof value !== 'string') {
      throw new Error(
        `${ERROR_PREFIX}: plan.xrefMap key ${key} value is not a string`,
      )
    }
  }

  if (!Array.isArray(report.createdMembers)) {
    throw new Error(`${ERROR_PREFIX}: report.createdMembers must be an array`)
  }
  if (!Array.isArray(report.duplicateXrefs)) {
    throw new Error(`${ERROR_PREFIX}: report.duplicateXrefs must be an array`)
  }
  if (!Array.isArray(report.failedMembers)) {
    throw new Error(`${ERROR_PREFIX}: report.failedMembers must be an array`)
  }
  if (!Array.isArray(report.skippedRelations)) {
    throw new Error(`${ERROR_PREFIX}: report.skippedRelations must be an array`)
  }
  if (!Array.isArray(report.failedRelations)) {
    throw new Error(`${ERROR_PREFIX}: report.failedRelations must be an array`)
  }
  if (!Array.isArray(report.memberWarnings)) {
    throw new Error(`${ERROR_PREFIX}: report.memberWarnings must be an array`)
  }
  const createdRelations = parseCount(report.createdRelations, 'report.createdRelations')

  // Plan phase: entries and skipped are validated strictly, then aggregated
  // per source and matchType per the invariant contract.
  let personsIncoming = 0
  let familiesIncoming = 0
  let personsNew = 0
  let familiesNew = 0
  let matchTotal = 0
  const matchCounts = { EXID: 0, UID: 0, REFN: 0 }
  const skipReasons: string[] = []

  plan.entries.forEach((entry, index) => {
    const path = `plan.entries index ${index}`
    if (!isPlainObject(entry)) {
      throw new Error(`${ERROR_PREFIX}: ${path} is not an object`)
    }
    const source = parseSource(entry.source, path)
    const status = parseStatus(entry.status, path)
    const matchType = parseMatchType(entry.matchType, path)
    if (source === 'INDI') personsIncoming += 1
    else familiesIncoming += 1
    if (status === 'NEW') {
      if (source === 'INDI') personsNew += 1
      else familiesNew += 1
    } else if (status === 'MATCH_CANDIDATE') {
      matchTotal += 1
      // matchType is mandatory on a candidate: a candidate with no matching
      // path makes no sense for the breakdown.
      if (matchType === undefined) {
        throw new Error(
          `${ERROR_PREFIX}: ${path} MATCH_CANDIDATE must have a matchType`,
        )
      }
      matchCounts[matchType] += 1
    }
  })

  plan.skipped.forEach((entry, index) => {
    const path = `plan.skipped index ${index}`
    if (!isPlainObject(entry)) {
      throw new Error(`${ERROR_PREFIX}: ${path} is not an object`)
    }
    const source = parseSource(entry.source, path)
    if (source === 'INDI') personsIncoming += 1
    else familiesIncoming += 1
    const reason = entry.reason
    if (typeof reason !== 'string') {
      throw new Error(`${ERROR_PREFIX}: ${path} reason must be a string`)
    }
    skipReasons.push(reason)
  })

  // Report phase: the fields that enter the summary are validated strictly.
  report.createdMembers.forEach((entry, index) => {
    if (!isPlainObject(entry)) {
      throw new Error(
        `${ERROR_PREFIX}: report.createdMembers index ${index} is not an object`,
      )
    }
  })
  report.failedMembers.forEach((entry, index) => {
    if (!isPlainObject(entry)) {
      throw new Error(
        `${ERROR_PREFIX}: report.failedMembers index ${index} is not an object`,
      )
    }
    if (typeof entry.error !== 'string') {
      throw new Error(
        `${ERROR_PREFIX}: report.failedMembers index ${index} error must be a string`,
      )
    }
  })
  report.skippedRelations.forEach((entry, index) => {
    if (!isPlainObject(entry)) {
      throw new Error(
        `${ERROR_PREFIX}: report.skippedRelations index ${index} is not an object`,
      )
    }
    if (typeof entry.reason !== 'string') {
      throw new Error(
        `${ERROR_PREFIX}: report.skippedRelations index ${index} reason must be a string`,
      )
    }
  })
  report.failedRelations.forEach((entry, index) => {
    if (!isPlainObject(entry)) {
      throw new Error(
        `${ERROR_PREFIX}: report.failedRelations index ${index} is not an object`,
      )
    }
    if (typeof entry.error !== 'string') {
      throw new Error(
        `${ERROR_PREFIX}: report.failedRelations index ${index} error must be a string`,
      )
    }
  })
  report.memberWarnings.forEach((entry, index) => {
    if (!isPlainObject(entry)) {
      throw new Error(
        `${ERROR_PREFIX}: report.memberWarnings index ${index} is not an object`,
      )
    }
    if (typeof entry.warning !== 'string') {
      throw new Error(
        `${ERROR_PREFIX}: report.memberWarnings index ${index} warning must be a string`,
      )
    }
  })

  // Distinct counting, case 8 v372 reference: trim, skip undefined, dedup.
  const distinctDuplicates = new Set<string>()
  for (const raw of report.duplicateXrefs as unknown[]) {
    if (typeof raw !== 'string') {
      if (raw !== undefined) {
        throw new Error(
          `${ERROR_PREFIX}: report.duplicateXrefs must contain strings or undefined`,
        )
      }
      continue
    }
    const trimmed = raw.trim()
    if (trimmed !== '') distinctDuplicates.add(trimmed)
  }

  const treeAfter: ImportStatsTreeShape = {
    persons: treeBefore.persons + personsNew,
    families: treeBefore.families + familiesNew,
  }

  return {
    personsIncoming,
    familiesIncoming,
    personsNew,
    familiesNew,
    matchCandidates: {
      total: matchTotal,
      byEXID: matchCounts.EXID,
      byUID: matchCounts.UID,
      byREFN: matchCounts.REFN,
    },
    skippedInput: {
      total: plan.skipped.length,
      byReason: countByKey(skipReasons),
    },
    xrefsRemapped: Object.keys(plan.xrefMap).length,
    duplicatesDetected: distinctDuplicates.size,
    membersFailed: report.failedMembers.length,
    relationsCreated: createdRelations,
    relationsSkipped: {
      total: report.skippedRelations.length,
      byReason: countByKey(report.skippedRelations.map((entry) => entry.reason)),
    },
    relationsFailed: report.failedRelations.length,
    memberWarnings: {
      total: report.memberWarnings.length,
      byWarning: countByKey(report.memberWarnings.map((entry) => entry.warning)),
    },
    treeBefore,
    treeAfter,
    delta: {
      persons: personsNew,
      families: familiesNew,
    },
  }
}
