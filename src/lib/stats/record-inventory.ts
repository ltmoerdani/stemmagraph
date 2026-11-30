/**
 * Record inventory (v361 phase i): pure module for the Tree-health tab record
 * type inventory, family statistics pillar of VISION-stemmagraph. Anchor:
 * wt_statistic.php line 614 getRecordInventory(): counts the core
 * person/family records versus each enrichment type (sources, media, shared
 * notes, repositories, shared locations), plus enrichment density per 100
 * individuals, a signal of bare trees versus well-sourced trees. Structural
 * pattern reference: media-by-type.ts v360 (strict parsing with a prefix,
 * union type kind), not a code copy. No server/ imports, no prisma, no fetch,
 * no I/O: a pure transformation of an array into numbers.
 *
 * Contract: computeRecordInventory(entries) accepts a list of entries { recordId:
 * string; kind: RecordKind } with RecordKind = person | family | source |
 * media | note | repository | location (7 enum values). Fixed output field
 * order:
 *   persons, families, core, sources, media, notes, repositories, locations,
 *   enrichment, total, densityPer100
 * with core = persons + families; enrichment = sources + media + notes +
 * repositories + locations; total = input length (equal to core +
 * enrichment).
 *
 * densityPer100 = enrichment / persons * 100 rounded to 1 decimal via
 * Math.round(enrichment * 1000 / persons) / 10. persons = 0 yields
 * densityPer100 null: the ratio is undefined without individuals, both when
 * the input is empty and when only enrichment records are present.
 *
 * A duplicate recordId across entries is VALID and still counted per entry:
 * the inventory counts records per input entry, not unique ids.
 *
 * Strict indexed parsing (prefix record-inventory, pattern v349 through
 * v360): entries not an array, entry not an object, recordId not a string or
 * an empty string, kind not a string or not one of the 7 enum values all
 * THROW an indexed Error instead of being silently filtered.
 *
 * Deterministic: only per-category counts, no list ordering, so two different
 * input orders produce an identical output object. No randomness, no system
 * clock, no I/O on the data path.
 */

export type RecordKind =
  | 'person'
  | 'family'
  | 'source'
  | 'media'
  | 'note'
  | 'repository'
  | 'location'

export interface RecordEntry {
  recordId: string
  kind: RecordKind
}

export interface RecordInventoryResult {
  persons: number
  families: number
  core: number
  sources: number
  media: number
  notes: number
  repositories: number
  locations: number
  enrichment: number
  total: number
  densityPer100: number | null
}

const ERROR_PREFIX = 'record-inventory'

const VALID_KINDS = new Set<RecordKind>([
  'person',
  'family',
  'source',
  'media',
  'note',
  'repository',
  'location',
])

export function computeRecordInventory(
  entries: unknown,
): RecordInventoryResult {
  if (!Array.isArray(entries)) {
    throw new Error(`${ERROR_PREFIX}: input entries must be an array`)
  }

  const counts: Record<RecordKind, number> = {
    person: 0,
    family: 0,
    source: 0,
    media: 0,
    note: 0,
    repository: 0,
    location: 0,
  }

  entries.forEach((entry, index) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      throw new Error(`${ERROR_PREFIX}: entry at index ${index} is not an object`)
    }
    const item = entry as Record<string, unknown>
    if (typeof item.recordId !== 'string') {
      throw new Error(
        `${ERROR_PREFIX}: entry at index ${index} recordId must be a string`,
      )
    }
    if (item.recordId.length === 0) {
      throw new Error(
        `${ERROR_PREFIX}: entry at index ${index} recordId must not be an empty string`,
      )
    }
    if (typeof item.kind !== 'string') {
      throw new Error(
        `${ERROR_PREFIX}: entry at index ${index} kind must be a string matching one of the 7 enum values`,
      )
    }
    if (!VALID_KINDS.has(item.kind as RecordKind)) {
      throw new Error(
        `${ERROR_PREFIX}: entry at index ${index} kind "${String(item.kind)}" is not one of the 7 enum values`,
      )
    }
    const kind = item.kind as RecordKind
    counts[kind] += 1
  })

  const persons = counts.person
  const families = counts.family
  const core = persons + families
  const sources = counts.source
  const media = counts.media
  const notes = counts.note
  const repositories = counts.repository
  const locations = counts.location
  const enrichment = sources + media + notes + repositories + locations
  const total = entries.length

  const densityPer100 =
    persons === 0 ? null : Math.round((enrichment * 1000) / persons) / 10

  return {
    persons,
    families,
    core,
    sources,
    media,
    notes,
    repositories,
    locations,
    enrichment,
    total,
    densityPer100,
  }
}
