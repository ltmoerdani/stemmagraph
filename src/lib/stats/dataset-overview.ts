/**
 * Dataset overview (v379 phase i): pure module for a cross-module aggregate
 * summary of the VISION-stemmagraph statistics modules. It combines the
 * results of six existing statistics modules into one summary object with
 * headline numbers per module plus a coverage field.
 *
 * Source modules (all pure, no I/O):
 *   computeRecordInventory -> totalRecords
 *   computeFamilySizeStats -> avgFamilySize
 *   computeLivingStats -> totalLiving
 *   computeSourceRecordStats -> totalSources, orphanCount
 *   computeCitationQuality -> pctQuay3, quayDistribution
 *   computeCitationNoteStats -> percentWithNote
 *
 * Contract: computeDatasetOverview(input?) accepts an optional object with
 * optional fields per module. A field that is null, undefined, or not
 * supplied is skipped without crashing and coverage drops accordingly. ALL
 * inputs empty still yields a valid object with coverage { included: [],
 * count: 0 }, not a throw. A supplied top-level input that is not an object
 * THROWS an indexed Error. A supplied field whose shape is not the output of
 * its source module also THROWS an indexed Error (strict parser pattern
 * source-record-stats), instead of being silently filtered.
 *
 * Numbers from the source modules are passed through without re-rounding. One
 * exception: pctQuay3 is a new aggregate percentage (share of quay "3"
 * citations over total citations), rounded to 2 decimals via Math.round(x *
 * 100) / 100.
 *
 * Deterministic: input property order does not affect the output.
 * coverage.included always follows the canonical order of the six module
 * names, and calling again with the same data is identical. No randomness, no
 * system clock, no I/O on the data path.
 */

import type { RecordInventoryResult } from './record-inventory'
import type { FamilySizeStats } from './family-size-stats'
import type { LivingStatsResult } from './living-stats'
import type { SourceRecordStats } from './source-record-stats'
import type {
  CitationQualityCount,
  CitationQualityResult,
} from './citation-quality'
import type { CitationNoteStats } from './citation-note-stats'

export interface DatasetOverviewInput {
  recordInventory?: RecordInventoryResult | null
  familySize?: FamilySizeStats | null
  living?: LivingStatsResult | null
  sourceRecords?: SourceRecordStats | null
  citationQuality?: CitationQualityResult | null
  citationNotes?: CitationNoteStats | null
}

export interface DatasetOverviewCoverage {
  included: string[]
  count: number
}

export interface DatasetOverviewResult {
  totalRecords: number | null
  avgFamilySize: number | null
  totalLiving: number | null
  totalSources: number | null
  orphanCount: number | null
  pctQuay3: number | null
  quayDistribution: CitationQualityCount[] | null
  percentWithNote: number | null
  coverage: DatasetOverviewCoverage
}

const ERROR_PREFIX = 'dataset-overview'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function allFiniteNumbers(
  value: Record<string, unknown>,
  keys: string[],
): boolean {
  return keys.every((key) => isFiniteNumber(value[key]))
}

function hasRecordInventoryShape(value: unknown): boolean {
  if (!isRecord(value)) return false
  const numericKeys = [
    'persons', 'families', 'core', 'sources', 'media',
    'notes', 'repositories', 'locations', 'enrichment', 'total',
  ]
  if (!allFiniteNumbers(value, numericKeys)) return false
  const density = value.densityPer100
  return isFiniteNumber(density) || density === null
}

function hasFamilySizeShape(value: unknown): boolean {
  if (!isRecord(value)) return false
  if (
    !allFiniteNumbers(value, [
      'average', 'median', 'max', 'familyCount', 'excludedCount',
    ])
  ) {
    return false
  }
  const distribution = value.distribution
  return (
    isRecord(distribution) &&
    allFiniteNumbers(distribution, ['zero', 'oneToTwo', 'threeToFour', 'fivePlus'])
  )
}

function hasLivingShape(value: unknown): boolean {
  if (!isRecord(value)) return false
  if (!allFiniteNumbers(value, ['total', 'living', 'deceased', 'unknownBirthDate'])) {
    return false
  }
  const generations = value.generations
  if (!isRecord(generations) || !allFiniteNumbers(generations, ['min', 'max'])) {
    return false
  }
  if (!isFiniteNumber(value.avgLifespanYears) && value.avgLifespanYears !== null) {
    return false
  }
  const ageBuckets = value.ageBuckets
  return (
    isRecord(ageBuckets) &&
    allFiniteNumbers(ageBuckets, [
      '0-17', '18-30', '31-45', '46-60', '61-75', '76+',
    ])
  )
}

function hasSourceRecordStatsShape(value: unknown): boolean {
  if (!isRecord(value)) return false
  if (!isFiniteNumber(value.totalSources)) return false
  if (!Array.isArray(value.orphanXrefs)) return false
  const buckets = value.buckets
  if (
    !isRecord(buckets) ||
    !allFiniteNumbers(buckets, ['zero', 'one', 'twoToFour', 'fiveToNine', 'tenPlus'])
  ) {
    return false
  }
  const notes = value.notes
  if (
    !isRecord(notes) ||
    !allFiniteNumbers(notes, [
      'withNote', 'withoutNote', 'noteCount', 'snoteCount', 'totalNotes',
    ])
  ) {
    return false
  }
  return allFiniteNumbers(value, [
    'percentWithNote', 'avgNotesPerSource', 'danglingCitations',
  ])
}

function hasQuayCountEntry(entry: unknown): boolean {
  return (
    isRecord(entry) && typeof entry.value === 'string' && isFiniteNumber(entry.count)
  )
}

function hasCitationQualityShape(value: unknown): boolean {
  if (!isRecord(value)) return false
  if (!allFiniteNumbers(value, ['total', 'missingQuay'])) return false
  if (!Array.isArray(value.quayValues) || !value.quayValues.every(hasQuayCountEntry)) {
    return false
  }
  if (!Array.isArray(value.invalidQuay) || !value.invalidQuay.every(hasQuayCountEntry)) {
    return false
  }
  const notes = value.notes
  return isRecord(notes) && allFiniteNumbers(notes, ['withNote', 'withoutNote'])
}

function hasCitationNoteStatsShape(value: unknown): boolean {
  if (!isRecord(value)) return false
  return allFiniteNumbers(value, [
    'total', 'withAnyNote', 'withoutNote', 'noteCount',
    'snoteCount', 'totalNotes', 'percentWithNote', 'avgNotesPerCitation',
  ])
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

export function computeDatasetOverview(
  input?: DatasetOverviewInput | null,
): DatasetOverviewResult {
  if (input === undefined || input === null) {
    return {
      totalRecords: null,
      avgFamilySize: null,
      totalLiving: null,
      totalSources: null,
      orphanCount: null,
      pctQuay3: null,
      quayDistribution: null,
      percentWithNote: null,
      coverage: { included: [], count: 0 },
    }
  }

  if (!isRecord(input)) {
    throw new Error(`${ERROR_PREFIX}: input must be an object or left empty`)
  }

  const raw = input as {
    recordInventory?: unknown
    familySize?: unknown
    living?: unknown
    sourceRecords?: unknown
    citationQuality?: unknown
    citationNotes?: unknown
  }

  let totalRecords: number | null = null
  let avgFamilySize: number | null = null
  let totalLiving: number | null = null
  let totalSources: number | null = null
  let orphanCount: number | null = null
  let pctQuay3: number | null = null
  let quayDistribution: CitationQualityCount[] | null = null
  let percentWithNote: number | null = null
  const included: string[] = []

  if (raw.recordInventory !== undefined && raw.recordInventory !== null) {
    if (!hasRecordInventoryShape(raw.recordInventory)) {
      throw new Error(
        `${ERROR_PREFIX}.recordInventory: not a valid computeRecordInventory result`,
      )
    }
    totalRecords = (raw.recordInventory as RecordInventoryResult).total
    included.push('recordInventory')
  }

  if (raw.familySize !== undefined && raw.familySize !== null) {
    if (!hasFamilySizeShape(raw.familySize)) {
      throw new Error(
        `${ERROR_PREFIX}.familySize: not a valid computeFamilySizeStats result`,
      )
    }
    avgFamilySize = (raw.familySize as FamilySizeStats).average
    included.push('familySize')
  }

  if (raw.living !== undefined && raw.living !== null) {
    if (!hasLivingShape(raw.living)) {
      throw new Error(
        `${ERROR_PREFIX}.living: not a valid computeLivingStats result`,
      )
    }
    totalLiving = (raw.living as LivingStatsResult).living
    included.push('living')
  }

  if (raw.sourceRecords !== undefined && raw.sourceRecords !== null) {
    if (!hasSourceRecordStatsShape(raw.sourceRecords)) {
      throw new Error(
        `${ERROR_PREFIX}.sourceRecords: not a valid computeSourceRecordStats result`,
      )
    }
    const modul = raw.sourceRecords as SourceRecordStats
    totalSources = modul.totalSources
    orphanCount = modul.orphanXrefs.length
    included.push('sourceRecords')
  }

  if (raw.citationQuality !== undefined && raw.citationQuality !== null) {
    if (!hasCitationQualityShape(raw.citationQuality)) {
      throw new Error(
        `${ERROR_PREFIX}.citationQuality: not a valid computeCitationQuality result`,
      )
    }
    const modul = raw.citationQuality as CitationQualityResult
    quayDistribution = modul.quayValues
    const quay3 = modul.quayValues.find((entry) => entry.value === '3')
    const count3 = quay3 === undefined ? 0 : quay3.count
    pctQuay3 = modul.total === 0 ? 0 : round2((100 * count3) / modul.total)
    included.push('citationQuality')
  }

  if (raw.citationNotes !== undefined && raw.citationNotes !== null) {
    if (!hasCitationNoteStatsShape(raw.citationNotes)) {
      throw new Error(
        `${ERROR_PREFIX}.citationNotes: not a valid computeCitationNoteStats result`,
      )
    }
    percentWithNote = (raw.citationNotes as CitationNoteStats).percentWithNote
    included.push('citationNotes')
  }

  return {
    totalRecords,
    avgFamilySize,
    totalLiving,
    totalSources,
    orphanCount,
    pctQuay3,
    quayDistribution,
    percentWithNote,
    coverage: { included, count: included.length },
  }
}
