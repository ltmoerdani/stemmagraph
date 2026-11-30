import { describe, expect, it } from 'vitest'
import { computeDatasetOverview } from './dataset-overview'
import { computeRecordInventory, type RecordEntry } from './record-inventory'
import { computeFamilySizeStats, type FamilySizeInput } from './family-size-stats'
import { computeLivingStats, type LivingStatsMember } from './living-stats'
import {
  computeSourceRecordStats,
  type SourceRecordStatsCitation,
  type SourceRecordStatsSource,
} from './source-record-stats'
import { computeCitationQuality, type CitationQualityEntry } from './citation-quality'
import { computeCitationNoteStats, type CitationNoteStatsEntry } from './citation-note-stats'

const INVENTORY_ENTRIES: RecordEntry[] = [
  { recordId: '@I1@', kind: 'person' },
  { recordId: '@I2@', kind: 'person' },
  { recordId: '@F1@', kind: 'family' },
  { recordId: '@S1@', kind: 'source' },
  { recordId: '@M1@', kind: 'media' },
]

const FAMILIES: FamilySizeInput[] = [
  { childIds: ['a', 'b', 'c'] },
  { childIds: ['d'] },
  { childIds: [] },
]

const MEMBERS: LivingStatsMember[] = [
  { birthDate: '1980-05-10', deathDate: null, isAlive: true, generation: 2 },
  { birthDate: '2001-01-15', deathDate: null, isAlive: true, generation: 3 },
  { birthDate: '1930-03-03', deathDate: '2000-07-07', isAlive: false, generation: 1 },
]

const SOURCES: SourceRecordStatsSource[] = [
  { xref: '@S1@', note: 'catatan sumber' },
  { xref: '@S2@' },
  { xref: '@S3@' },
]

const CITATIONS: SourceRecordStatsCitation[] = [
  { sourcePointer: '@S1@' },
  { sourcePointer: '@S1@' },
  { sourcePointer: '@S2@' },
]

const QUALITY_ENTRIES: CitationQualityEntry[] = [
  { sourcePointer: '@S1@', quay: '3' },
  { sourcePointer: '@S2@', quay: '3' },
  { sourcePointer: '@S3@', quay: '0' },
  { sourcePointer: '@S4@' },
]

const NOTE_ENTRIES: CitationNoteStatsEntry[] = [
  { sourcePointer: '@S1@', note: 'n1' },
  { sourcePointer: '@S2@', snote: 'n2' },
  { sourcePointer: '@S3@' },
  { sourcePointer: '@S4@', note: '  ' },
]

function fullInput() {
  return {
    recordInventory: computeRecordInventory(INVENTORY_ENTRIES),
    familySize: computeFamilySizeStats(FAMILIES),
    living: computeLivingStats(MEMBERS, new Date('2026-06-15T00:00:00Z')),
    sourceRecords: computeSourceRecordStats({ sources: SOURCES, citations: CITATIONS }),
    citationQuality: computeCitationQuality(QUALITY_ENTRIES),
    citationNotes: computeCitationNoteStats(NOTE_ENTRIES),
  }
}

describe('computeDatasetOverview', () => {
  it('case 1: no argument yields a valid object with empty coverage', () => {
    const r = computeDatasetOverview()
    expect(r.coverage).toEqual({ included: [], count: 0 })
    expect(r.totalRecords).toBeNull()
    expect(r.avgFamilySize).toBeNull()
    expect(r.totalLiving).toBeNull()
    expect(r.totalSources).toBeNull()
    expect(r.orphanCount).toBeNull()
    expect(r.pctQuay3).toBeNull()
    expect(r.quayDistribution).toBeNull()
    expect(r.percentWithNote).toBeNull()
  })

  it('case 2: explicit null input equals no argument', () => {
    expect(computeDatasetOverview(null)).toEqual(computeDatasetOverview())
  })

  it('case 3: empty object skips everything, coverage count 0, no throw', () => {
    const r = computeDatasetOverview({})
    expect(r.coverage).toEqual({ included: [], count: 0 })
    expect(r.totalRecords).toBeNull()
  })

  it('case 4: single module recordInventory, headline totalRecords pass-through', () => {
    const inv = computeRecordInventory(INVENTORY_ENTRIES)
    const r = computeDatasetOverview({ recordInventory: inv })
    expect(r.totalRecords).toBe(inv.total)
    expect(r.coverage).toEqual({ included: ['recordInventory'], count: 1 })
    expect(r.avgFamilySize).toBeNull()
  })

  it('case 5: single module familySize, headline avgFamilySize from average', () => {
    const fs = computeFamilySizeStats(FAMILIES)
    const r = computeDatasetOverview({ familySize: fs })
    expect(r.avgFamilySize).toBe(fs!.average)
    expect(r.coverage).toEqual({ included: ['familySize'], count: 1 })
  })

  it('case 6: single module living, headline totalLiving from living', () => {
    const lv = computeLivingStats(MEMBERS, new Date('2026-06-15T00:00:00Z'))
    const r = computeDatasetOverview({ living: lv })
    expect(r.totalLiving).toBe(lv.living)
    expect(r.totalLiving).toBe(2)
    expect(r.coverage).toEqual({ included: ['living'], count: 1 })
  })

  it('case 7: single module sourceRecords, totalSources plus orphanCount', () => {
    const sr = computeSourceRecordStats({ sources: SOURCES, citations: CITATIONS })
    const r = computeDatasetOverview({ sourceRecords: sr })
    expect(r.totalSources).toBe(3)
    expect(r.orphanCount).toBe(1)
    expect(r.coverage).toEqual({ included: ['sourceRecords'], count: 1 })
  })

  it('case 8: single module citationQuality, pctQuay3 rounded to 2 decimals', () => {
    const cq = computeCitationQuality(QUALITY_ENTRIES)
    const r = computeDatasetOverview({ citationQuality: cq })
    expect(r.pctQuay3).toBe(50)
    expect(r.quayDistribution).toEqual(cq!.quayValues)
    expect(r.coverage).toEqual({ included: ['citationQuality'], count: 1 })
  })

  it('case 9: single module citationNotes, percentWithNote pass-through', () => {
    const cn = computeCitationNoteStats(NOTE_ENTRIES)
    const r = computeDatasetOverview({ citationNotes: cn })
    expect(r.percentWithNote).toBe(cn!.percentWithNote)
    expect(r.coverage).toEqual({ included: ['citationNotes'], count: 1 })
  })

  it('case 10: recordInventory + familySize, coverage 2 in canonical order', () => {
    const data = fullInput()
    const r = computeDatasetOverview({
      familySize: data.familySize,
      recordInventory: data.recordInventory,
    })
    expect(r.coverage).toEqual({ included: ['recordInventory', 'familySize'], count: 2 })
    expect(r.totalRecords).toBe(5)
    expect(r.avgFamilySize).toBe(data.familySize!.average)
  })

  it('case 11: sourceRecords + citationQuality combination, coverage 2', () => {
    const data = fullInput()
    const r = computeDatasetOverview({
      citationQuality: data.citationQuality,
      sourceRecords: data.sourceRecords,
    })
    expect(r.coverage).toEqual({ included: ['sourceRecords', 'citationQuality'], count: 2 })
    expect(r.totalSources).toBe(3)
    expect(r.pctQuay3).toBe(50)
  })

  it('case 12: living + citationNotes combination, coverage 2', () => {
    const data = fullInput()
    const r = computeDatasetOverview({
      citationNotes: data.citationNotes,
      living: data.living,
    })
    expect(r.coverage).toEqual({ included: ['living', 'citationNotes'], count: 2 })
    expect(r.totalLiving).toBe(2)
  })

  it('case 13: all six modules present, coverage included 6 in canonical order', () => {
    const r = computeDatasetOverview(fullInput())
    expect(r.coverage.included).toEqual([
      'recordInventory',
      'familySize',
      'living',
      'sourceRecords',
      'citationQuality',
      'citationNotes',
    ])
    expect(r.coverage.count).toBe(6)
    expect(r.totalRecords).toBe(5)
    expect(r.avgFamilySize).not.toBeNull()
    expect(r.totalLiving).toBe(2)
    expect(r.totalSources).toBe(3)
    expect(r.orphanCount).toBe(1)
    expect(r.pctQuay3).toBe(50)
    expect(r.percentWithNote).toBe(75)
  })

  it('case 14: all fields explicitly null yields a valid object with empty coverage', () => {
    const r = computeDatasetOverview({
      recordInventory: null,
      familySize: null,
      living: null,
      sourceRecords: null,
      citationQuality: null,
      citationNotes: null,
    })
    expect(r.coverage).toEqual({ included: [], count: 0 })
    expect(r.totalRecords).toBeNull()
    expect(r.percentWithNote).toBeNull()
  })

  it('case 15: a zero value in recordInventory still enters coverage', () => {
    const r = computeDatasetOverview({ recordInventory: computeRecordInventory([]) })
    expect(r.totalRecords).toBe(0)
    expect(r.coverage.count).toBe(1)
  })

  it('case 16: a zero value in familySize (null from the source module) is skipped', () => {
    const r = computeDatasetOverview({ familySize: computeFamilySizeStats([]) })
    expect(r.avgFamilySize).toBeNull()
    expect(r.coverage).toEqual({ included: [], count: 0 })
  })

  it('case 17: a zero value in living (empty members) still enters coverage', () => {
    const lv = computeLivingStats([], new Date('2026-06-15T00:00:00Z'))
    const r = computeDatasetOverview({ living: lv })
    expect(r.totalLiving).toBe(0)
    expect(r.coverage.count).toBe(1)
  })

  it('case 18: a zero value in sourceRecords (all empty = null) is skipped', () => {
    const sr = computeSourceRecordStats({ sources: [], citations: [] })
    const r = computeDatasetOverview({ sourceRecords: sr })
    expect(r.totalSources).toBeNull()
    expect(r.coverage).toEqual({ included: [], count: 0 })
  })

  it('case 19: citationQuality with no quay values, pctQuay3 falls back to 0 without NaN', () => {
    const cq = computeCitationQuality([
      { sourcePointer: '@S1@' },
      { sourcePointer: '@S2@', quay: 'x' },
    ])
    const r = computeDatasetOverview({ citationQuality: cq })
    expect(r.pctQuay3).toBe(0)
    expect(r.coverage.count).toBe(1)
  })

  it('case 20: empty citationNotes (null from the source module) is skipped', () => {
    const r = computeDatasetOverview({ citationNotes: computeCitationNoteStats([]) })
    expect(r.percentWithNote).toBeNull()
    expect(r.coverage).toEqual({ included: [], count: 0 })
  })

  it('case 21: determinism over input property order, identical output', () => {
    const data = fullInput()
    const a = computeDatasetOverview({
      recordInventory: data.recordInventory,
      familySize: data.familySize,
      living: data.living,
      sourceRecords: data.sourceRecords,
      citationQuality: data.citationQuality,
      citationNotes: data.citationNotes,
    })
    const b = computeDatasetOverview({
      citationNotes: data.citationNotes,
      citationQuality: data.citationQuality,
      sourceRecords: data.sourceRecords,
      living: data.living,
      familySize: data.familySize,
      recordInventory: data.recordInventory,
    })
    expect(a).toEqual(b)
    expect(a.coverage.included).toEqual([
      'recordInventory',
      'familySize',
      'living',
      'sourceRecords',
      'citationQuality',
      'citationNotes',
    ])
  })

  it('case 22: coverage shape correct, included is a string and count is its length', () => {
    const data = fullInput()
    const r = computeDatasetOverview({
      recordInventory: data.recordInventory,
      citationNotes: data.citationNotes,
    })
    expect(r.coverage.count).toBe(r.coverage.included.length)
    r.coverage.included.forEach((name) => expect(typeof name).toBe('string'))
  })

  it('case 23: non-object top-level input throws an Error with index', () => {
    expect(() => computeDatasetOverview('bukan objek' as unknown as undefined)).toThrow(
      /dataset-overview/,
    )
    expect(() => computeDatasetOverview([1, 2] as unknown as undefined)).toThrow(
      /dataset-overview/,
    )
  })

  it('case 24: a field present but malformed throws an Error with index', () => {
    expect(() =>
      computeDatasetOverview({ recordInventory: { total: 'bukan angka' } as never }),
    ).toThrow(/dataset-overview\.recordInventory/)
    expect(() =>
      computeDatasetOverview({ living: { total: 1 } as never }),
    ).toThrow(/dataset-overview\.living/)
    expect(() =>
      computeDatasetOverview({ citationNotes: { total: 1 } as never }),
    ).toThrow(/dataset-overview\.citationNotes/)
  })

  it('case 25: fractional pctQuay3 rounded to exactly 2 decimals', () => {
    const cq = computeCitationQuality([
      { sourcePointer: '@S1@', quay: '3' },
      { sourcePointer: '@S2@', quay: '3' },
      { sourcePointer: '@S3@', quay: '3' },
      { sourcePointer: '@S4@', quay: '1' },
      { sourcePointer: '@S5@', quay: '1' },
      { sourcePointer: '@S6@', quay: '1' },
      { sourcePointer: '@S7@', quay: '1' },
    ])
    const r = computeDatasetOverview({ citationQuality: cq })
    expect(r.pctQuay3).toBe(42.86)
    const eksak = Math.round((100 * 3) / 7 * 100) / 100
    expect(r.pctQuay3).toBe(eksak)
  })
})
