// Stemmagraph v373: merge plan for importing GEDCOM into an existing tree (GAP #2).
//
// Basis: GEDCOM 7.0.18 section 1.3, an xref is only unique within one data
// document and is not retained between data streams, so an xref must never
// be the merge key for two files. Cross-file identity only goes through
// UID, EXID, REFN (gedcom.io techfaqs). This module is pure: no
// DB, no env, no network, no side effects, never throws.
//
// Core rules:
//   1. ALL incoming file xrefs are remapped to new internal IDs with no
//      collision, and pointer references are mapped through xrefMap too.
//   2. Durable matching with explicit priority: typed EXID first,
//      then UID, then REFN. Matching results are only CANDIDATES, never
//      auto-merge; the final decision belongs to the caller.
//   3. Unknown structures go into extensionPayloads and never fail the run.
//   4. Preference order is preserved: the first value of the same type wins,
//      and the FAM.CHIL child pointer order is kept as-is.

/** Incoming record produced by the import chain parse, enriched by the additive path. */
export interface IncomingRecord {
  source: 'INDI' | 'FAM'
  /** Source xref without the @ delimiters, may be undefined. */
  xref?: string
  uid?: string
  /** Structured EXIDs; only typed ones are used for matching. */
  exids?: IncomingExid[]
  refn?: string
  /** Source FAM.CHIL child pointer order, kept as-is. */
  childrenXrefs?: string[]
  /** Unknown tags or structures, stored as-is for 7.1. */
  unknownTags?: string[]
}

export interface IncomingExid {
  /** EXID type, e.g. FamilySearch ID. Empty means unknown. */
  type?: string
  value: string
}

/** Index of durable identities in the existing tree, produced by the caller's query. */
export interface ExistingIdentityIndex {
  /** Key: type + '::' + EXID value. Value: existing internal id. */
  byExid?: Record<string, string>
  byUid?: Record<string, string>
  byRefn?: Record<string, string>
  /** All internal ids already used by the existing tree. */
  usedIds?: string[]
  /** Starting number for the new-ID counter, default 1. */
  startCounter?: number
}

/** Status of one merge plan entry. There is no automatic MERGED status. */
export type MergeEntryStatus = 'NEW' | 'MATCH_CANDIDATE' | 'SKIPPED'

export interface MergePlanEntry {
  source: 'INDI' | 'FAM'
  incomingXref: string | undefined
  /** New internal id from the remap, always present for non-skip entries. */
  newInternalId: string | undefined
  status: MergeEntryStatus
  /** Durable match path that won, if any. */
  matchType?: 'EXID' | 'UID' | 'REFN'
  /** Candidate matching existing records, without auto-merge. */
  matchedExistingId?: string
  /** Skip reason for broken input. */
  skipReason?: string
  /** Unknown structures kept for the future (GEDCOM 7.1). */
  extensionPayloads: string[]
}

export interface MergePlan {
  entries: MergePlanEntry[]
  /** Map of source xref to new internal ID; pointer references follow it. */
  xrefMap: Record<string, string>
  skipped: MergePlanEntry[]
}

/** Typed EXID key for the matching index. */
function exidKey(exid: IncomingExid): string | null {
  if (exid.type === undefined || exid.type.trim() === '' || exid.value.trim() === '') {
    return null
  }
  return `${exid.type.trim()}::${exid.value.trim()}`
}

/**
 * Durable matching with a fixed priority: typed EXID, then UID, then
 * REFN. Returns the first match found, not a combination
 * of all paths.
 */
function findDurableMatch(
  record: IncomingRecord,
  existing: ExistingIdentityIndex,
): { matchType: 'EXID' | 'UID' | 'REFN'; existingId: string } | null {
  const exids = record.exids ?? []
  for (const exid of exids) {
    const key = exidKey(exid)
    if (key !== null && existing.byExid && existing.byExid[key] !== undefined) {
      return { matchType: 'EXID', existingId: existing.byExid[key] }
    }
  }
  if (record.uid !== undefined && record.uid.trim() !== '' && existing.byUid) {
    const hit = existing.byUid[record.uid.trim()]
    if (hit !== undefined) {
      return { matchType: 'UID', existingId: hit }
    }
  }
  if (record.refn !== undefined && record.refn.trim() !== '' && existing.byRefn) {
    const hit = existing.byRefn[record.refn.trim()]
    if (hit !== undefined) {
      return { matchType: 'REFN', existingId: hit }
    }
  }
  return null
}

/**
 * GEDCOM 7 section 1.2 preference order: among sub-structures of the same type,
 * the first is preferred. The first filled value wins, without
 * ever throwing.
 */
export function firstPreferred<T>(values: Array<T | undefined | null>): T | undefined {
  for (const value of values) {
    if (value !== undefined && value !== null) {
      return value
    }
  }
  return undefined
}

/**
 * Maps one source pointer through the remapped xrefMap. A pointer to
 * an unregistered xref is returned as-is so the caller can
 * judge, following the importPlan honesty pattern (unknown-xref is not
 * fabricated).
 */
export function remapPointer(pointer: string, xrefMap: Record<string, string>): string {
  return xrefMap[pointer] ?? pointer
}

function skippedEntry(
  source: 'INDI' | 'FAM',
  xref: string | undefined,
  reason: string,
): MergePlanEntry {
  return {
    source,
    incomingXref: xref,
    newInternalId: undefined,
    status: 'SKIPPED',
    skipReason: reason,
    extensionPayloads: [],
  }
}

/**
 * Builds the merge plan. Never throws: broken entries go into skipped with a
 * reason, and the rest is still planned.
 */
export function buildMergePlan(
  incoming: unknown,
  existing: ExistingIdentityIndex,
): MergePlan {
  const entries: MergePlanEntry[] = []
  const skipped: MergePlanEntry[] = []
  const xrefMap: Record<string, string> = {}
  const used = new Set<string>(existing.usedIds ?? [])
  let counter = existing.startCounter ?? 1

  if (!Array.isArray(incoming)) {
    const invalid = skippedEntry('INDI', undefined, 'invalid-input')
    return { entries: [invalid], xrefMap, skipped: [invalid] }
  }

  for (const raw of incoming) {
    const record = raw as IncomingRecord | null | undefined
    if (record === null || record === undefined || typeof record !== 'object') {
      const invalid = skippedEntry('INDI', undefined, 'invalid-record')
      skipped.push(invalid)
      entries.push(invalid)
      continue
    }
    if (record.source !== 'INDI' && record.source !== 'FAM') {
      const invalid = skippedEntry('INDI', record.xref, 'unknown-source')
      skipped.push(invalid)
      entries.push(invalid)
      continue
    }

    // Remap is mandatory: an incoming xref always gets a new internal id,
    // regardless of any durable match. A match is only a merge candidate.
    let newId: string | undefined
    if (record.xref !== undefined && record.xref.trim() !== '') {
      let candidate = `@M${counter}@`
      while (used.has(candidate)) {
        counter = counter + 1
        candidate = `@M${counter}@`
      }
      newId = candidate
      used.add(candidate)
      xrefMap[record.xref.trim()] = candidate
      counter = counter + 1
    }

    const match = findDurableMatch(record, existing)
    const entry: MergePlanEntry = {
      source: record.source,
      incomingXref: record.xref,
      newInternalId: newId,
      status: match === null ? 'NEW' : 'MATCH_CANDIDATE',
      extensionPayloads: Array.isArray(record.unknownTags) ? [...record.unknownTags] : [],
    }
    if (match !== null) {
      entry.matchType = match.matchType
      entry.matchedExistingId = match.existingId
    }
    entries.push(entry)
  }

  return { entries, xrefMap, skipped }
}

/** Durable identity extracted from raw GEDCOM record lines. */
export interface DurableIdentity {
  uid?: string
  exids: IncomingExid[]
  refn?: string
}

/**
 * Pure additive-path extractor (v373 AC3): reads UID, EXID along with
 * its subordinate TYPE, and REFN from level 1 GEDCOM record lines.
 * Does not modify the existing parser, never throws, and broken input
 * yields an empty identity. An EXID without TYPE is still extracted with
 * type undefined, consistent with the fact that only typed EXIDs are used
 * for automatic matching.
 */
export function extractDurableIdentity(recordLines: unknown): DurableIdentity {
  const identity: DurableIdentity = { exids: [] }
  if (!Array.isArray(recordLines)) {
    return identity
  }
  for (const raw of recordLines) {
    if (typeof raw !== 'string') {
      continue
    }
    const tokens = raw.trim().split(/\s+/)
    if (tokens.length < 2) {
      continue
    }
    const level = Number(tokens[0])
    if (!Number.isInteger(level)) {
      continue
    }
    const tag = tokens[1]
    const payload = tokens.slice(2).join(' ').trim()
    if (level === 1 && tag === 'UID' && payload !== '') {
      identity.uid = payload
    } else if (level === 1 && tag === 'REFN' && payload !== '') {
      identity.refn = payload
    } else if (level === 1 && tag === 'EXID') {
      if (payload !== '') {
        identity.exids.push({ value: payload, type: undefined })
      }
    } else if (level === 2 && tag === 'TYPE' && payload !== '') {
      // The GEDCOM 7 TYPE subordinate always appears after the EXID line:
      // apply to the last EXID that has no type yet, without pending state
      // so it can never leak into the next EXID.
      const last = identity.exids[identity.exids.length - 1]
      if (last !== undefined && last.type === undefined) {
        last.type = payload
      }
    }
  }
  return identity
}
