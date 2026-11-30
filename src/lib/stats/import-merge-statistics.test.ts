import { describe, expect, it } from 'vitest'
import {
  computeImportMergeStatistics,
  type ImportMergeStatisticsPayload,
  type ImportStatsPlan,
  type ImportStatsReport,
} from './import-merge-statistics'
import type { ImportApplyReport } from '../gedcom/applyImportPlan'

/* Base empty-plan fixture, reused in every case. */
function emptyPlan(): ImportStatsPlan {
  return { entries: [], skipped: [], xrefMap: {} }
}

/* Base empty report fixture. */
function emptyReport(): ImportStatsReport {
  return {
    createdMembers: [],
    duplicateXrefs: [],
    failedMembers: [],
    createdRelations: 0,
    skippedRelations: [],
    failedRelations: [],
    memberWarnings: [],
  }
}

function basePayload(overrides?: {
  plan?: Partial<ImportStatsPlan>
  report?: Partial<ImportStatsReport>
  treeBefore?: { persons: number; families: number }
}): ImportMergeStatisticsPayload {
  return {
    plan: { ...emptyPlan(), ...overrides?.plan },
    report: { ...emptyReport(), ...overrides?.report },
    treeBefore: overrides?.treeBefore ?? { persons: 0, families: 0 },
  }
}

describe('computeImportMergeStatistics', () => {
  it('case 1: empty import valid, zero output, delta 0, treeAfter equals treeBefore', () => {
    const result = computeImportMergeStatistics(
      basePayload({ treeBefore: { persons: 40, families: 12 } }),
    )
    expect(result.personsIncoming).toBe(0)
    expect(result.familiesIncoming).toBe(0)
    expect(result.personsNew).toBe(0)
    expect(result.familiesNew).toBe(0)
    expect(result.matchCandidates.total).toBe(0)
    expect(result.matchCandidates).toEqual({ total: 0, byEXID: 0, byUID: 0, byREFN: 0 })
    expect(result.skippedInput.total).toBe(0)
    expect(result.skippedInput.byReason).toEqual({})
    expect(result.xrefsRemapped).toBe(0)
    expect(result.duplicatesDetected).toBe(0)
    expect(result.membersFailed).toBe(0)
    expect(result.relationsCreated).toBe(0)
    expect(result.relationsSkipped).toEqual({ total: 0, byReason: {} })
    expect(result.relationsFailed).toBe(0)
    expect(result.memberWarnings).toEqual({ total: 0, byWarning: {} })
    expect(result.treeBefore).toEqual({ persons: 40, families: 12 })
    expect(result.treeAfter).toEqual({ persons: 40, families: 12 })
    expect(result.delta).toEqual({ persons: 0, families: 0 })
  })

  it('case 2: mixed INDI and FAM NEW counted per category', () => {
    const result = computeImportMergeStatistics(
      basePayload({
        plan: {
          entries: [
            { source: 'INDI', status: 'NEW' },
            { source: 'INDI', status: 'NEW' },
            { source: 'INDI', status: 'NEW' },
            { source: 'FAM', status: 'NEW' },
            { source: 'FAM', status: 'NEW' },
          ],
          skipped: [],
          xrefMap: { I1: '@M1@', I2: '@M2@', I3: '@M3@', F1: '@M4@', F2: '@M5@' },
        },
        treeBefore: { persons: 10, families: 3 },
      }),
    )
    expect(result.personsIncoming).toBe(3)
    expect(result.familiesIncoming).toBe(2)
    expect(result.personsNew).toBe(3)
    expect(result.familiesNew).toBe(2)
    expect(result.treeAfter).toEqual({ persons: 13, families: 5 })
    expect(result.delta).toEqual({ persons: 3, families: 2 })
    expect(result.xrefsRemapped).toBe(5)
  })

  it('case 3: breakdown byEXID byUID byREFN, keys always complete even when a path is zero', () => {
    const result = computeImportMergeStatistics(
      basePayload({
        plan: {
          entries: [
            { source: 'INDI', status: 'MATCH_CANDIDATE', matchType: 'EXID' },
            { source: 'INDI', status: 'MATCH_CANDIDATE', matchType: 'EXID' },
            { source: 'INDI', status: 'MATCH_CANDIDATE', matchType: 'UID' },
          ],
          skipped: [],
          xrefMap: {},
        },
      }),
    )
    expect(result.matchCandidates.total).toBe(3)
    expect(result.matchCandidates.byEXID).toBe(2)
    expect(result.matchCandidates.byUID).toBe(1)
    expect(result.matchCandidates.byREFN).toBe(0)
  })

  it('case 4: skipped entries go to skippedInput byReason and add to incoming per source', () => {
    const result = computeImportMergeStatistics(
      basePayload({
        plan: {
          entries: [{ source: 'INDI', status: 'NEW' }],
          skipped: [
            { source: 'INDI', reason: 'invalid-input' },
            { source: 'FAM', reason: 'invalid-input' },
            { source: 'INDI', reason: 'xref-duplicate' },
          ],
          xrefMap: {},
        },
      }),
    )
    expect(result.personsIncoming).toBe(3)
    expect(result.familiesIncoming).toBe(1)
    expect(result.skippedInput.total).toBe(3)
    expect(result.skippedInput.byReason).toEqual({ 'invalid-input': 2, 'xref-duplicate': 1 })
  })

  it('case 5: stacked remap, many xrefMap keys counted as a distinct key count', () => {
    const result = computeImportMergeStatistics(
      basePayload({
        plan: {
          entries: [
            { source: 'INDI', status: 'NEW' },
            { source: 'INDI', status: 'NEW' },
          ],
          skipped: [],
          xrefMap: {
            I1: '@M1@',
            I2: '@M2@',
            I3: '@M3@',
            F1: '@M4@',
            F2: '@M5@',
            F3: '@M6@',
          },
        },
      }),
    )
    expect(result.xrefsRemapped).toBe(6)
    expect(result.delta).toEqual({ persons: 2, families: 0 })
  })

  it('case 6: all duplicates, duplicatesDetected distinct, created still reported honestly', () => {
    const result = computeImportMergeStatistics(
      basePayload({
        report: {
          createdMembers: [{ xref: 'I1' }],
          duplicateXrefs: ['I1', 'I1', 'I1'],
        },
      }),
    )
    expect(result.duplicatesDetected).toBe(1)
    expect(result.relationsCreated).toBe(0)
  })

  it('case 7: partial error, failedMembers partially without failing the created count', () => {
    const result = computeImportMergeStatistics(
      basePayload({
        plan: {
          entries: [
            { source: 'INDI', status: 'NEW' },
            { source: 'INDI', status: 'NEW' },
          ],
          skipped: [],
          xrefMap: { I1: '@M1@', I2: '@M2@' },
        },
        report: {
          createdMembers: [{ xref: 'I1' }, { xref: 'I2' }],
          failedMembers: [{ xref: 'I3', error: 'db-write-failed' }],
        },
        treeBefore: { persons: 5, families: 1 },
      }),
    )
    expect(result.membersFailed).toBe(1)
    expect(result.relationsCreated).toBe(0)
    expect(result.treeAfter).toEqual({ persons: 7, families: 1 })
  })

  it('case 8: distinct counting per v372 reference, repeated duplicateXrefs counted once', () => {
    const result = computeImportMergeStatistics(
      basePayload({
        report: {
          duplicateXrefs: ['I1', ' I1 ', 'I1', undefined, 'I2'],
        },
      }),
    )
    expect(result.duplicatesDetected).toBe(2)
  })

  it('case 9: invariant personsIncoming = personsNew + candidates + skippedPersons', () => {
    const result = computeImportMergeStatistics(
      basePayload({
        plan: {
          entries: [
            { source: 'INDI', status: 'NEW' },
            { source: 'INDI', status: 'MATCH_CANDIDATE', matchType: 'EXID' },
            { source: 'INDI', status: 'MATCH_CANDIDATE', matchType: 'UID' },
          ],
          skipped: [{ source: 'INDI', reason: 'invalid-input' }],
          xrefMap: {},
        },
      }),
    )
    expect(result.personsIncoming).toBe(4)
    expect(result.personsNew).toBe(1)
    expect(result.matchCandidates.total).toBe(2)
    expect(result.skippedInput.total).toBe(1)
    expect(
      result.personsNew + result.matchCandidates.total + result.skippedInput.total,
    ).toBe(result.personsIncoming)
  })

  it('case 10: familiesIncoming invariant mirrors persons', () => {
    const result = computeImportMergeStatistics(
      basePayload({
        plan: {
          entries: [
            { source: 'FAM', status: 'NEW' },
            { source: 'FAM', status: 'MATCH_CANDIDATE', matchType: 'REFN' },
          ],
          skipped: [{ source: 'FAM', reason: 'invalid-input' }],
          xrefMap: {},
        },
      }),
    )
    expect(result.familiesIncoming).toBe(3)
    expect(result.familiesNew).toBe(1)
    expect(result.matchCandidates.total).toBe(1)
    expect(
      result.familiesNew + result.matchCandidates.total + result.skippedInput.total,
    ).toBe(result.familiesIncoming)
  })

  it('case 11: delta and treeAfter consistent with treeBefore plus New', () => {
    const result = computeImportMergeStatistics(
      basePayload({
        plan: {
          entries: [
            { source: 'INDI', status: 'NEW' },
            { source: 'FAM', status: 'NEW' },
            { source: 'INDI', status: 'MATCH_CANDIDATE', matchType: 'EXID' },
          ],
          skipped: [],
          xrefMap: {},
        },
        treeBefore: { persons: 100, families: 30 },
      }),
    )
    expect(result.treeAfter).toEqual({ persons: 101, families: 31 })
    expect(result.delta).toEqual({ persons: 1, families: 1 })
  })

  it('case 12: memberWarnings total and byWarning sorted', () => {
    // Real warnings from applyImportPlan carry xref; ImportStatsReport
    // declares a narrower shape ({ warning } only). A concretely typed
    // array is used so structural assignment (not excess-property
    // check on a literal) applies, without dropping the xref field.
    const warnings: ImportApplyReport['memberWarnings'] = [
      { xref: 'I1', warning: 'duplicate-xref' },
      { xref: 'I2', warning: 'no-xref' },
      { xref: 'I1', warning: 'duplicate-xref' },
    ]
    const result = computeImportMergeStatistics(
      basePayload({
        report: {
          memberWarnings: warnings,
        },
      }),
    )
    expect(result.memberWarnings.total).toBe(3)
    expect(result.memberWarnings.byWarning).toEqual({
      'duplicate-xref': 2,
      'no-xref': 1,
    })
    expect(Object.keys(result.memberWarnings.byWarning)).toEqual([
      'duplicate-xref',
      'no-xref',
    ])
  })

  it('case 13: invalid payload throws an Error with index', () => {
    expect(() => computeImportMergeStatistics(null)).toThrowError(/payload must be an object/)
    expect(() => computeImportMergeStatistics(undefined)).toThrowError(/payload must be an object/)
    expect(() => computeImportMergeStatistics([])).toThrowError(/payload must be an object/)
    expect(() =>
      computeImportMergeStatistics({ plan: null, report: {}, treeBefore: {} }),
    ).toThrowError(/plan must be an object/)
  })

  it('case 14: negative numbers throw', () => {
    expect(() =>
      computeImportMergeStatistics(
        basePayload({ treeBefore: { persons: -1, families: 0 } }),
      ),
    ).toThrowError(/must be a non-negative integer/)
    expect(() =>
      computeImportMergeStatistics(
        basePayload({ report: { createdRelations: -5 } }),
      ),
    ).toThrowError(/createdRelations must be a non-negative integer/)
  })

  it('case 15: non-integers throw', () => {
    expect(() =>
      computeImportMergeStatistics(
        basePayload({ treeBefore: { persons: 1.5, families: 0 } }),
      ),
    ).toThrowError(/must be a non-negative integer/)
    expect(() =>
      computeImportMergeStatistics(
        basePayload({ report: { createdRelations: 2.5 } }),
      ),
    ).toThrowError(/createdRelations must be a non-negative integer/)
  })

  it('case 16: byReason keys deterministic, sorted ASC across input order', () => {
    const a = computeImportMergeStatistics(
      basePayload({
        plan: {
          entries: [],
          skipped: [
            { source: 'INDI', reason: 'zeta' },
            { source: 'INDI', reason: 'alpha' },
            { source: 'INDI', reason: 'mid' },
          ],
          xrefMap: {},
        },
      }),
    )
    const b = computeImportMergeStatistics(
      basePayload({
        plan: {
          entries: [],
          skipped: [
            { source: 'INDI', reason: 'alpha' },
            { source: 'INDI', reason: 'mid' },
            { source: 'INDI', reason: 'zeta' },
          ],
          xrefMap: {},
        },
      }),
    )
    expect(Object.keys(a.skippedInput.byReason)).toEqual(['alpha', 'mid', 'zeta'])
    expect(Object.keys(b.skippedInput.byReason)).toEqual(['alpha', 'mid', 'zeta'])
    expect(a).toEqual(b)
  })

  it('case 17: invalid status, invalid source, invalid matchType, and MATCH_CANDIDATE without matchType all throw', () => {
    const badEntry = (entry: unknown) =>
      basePayload({
        plan: {
          entries: [entry as never],
          skipped: [],
          xrefMap: {},
        },
      })
    expect(() =>
      computeImportMergeStatistics(badEntry({ source: 'SRC', status: 'NEW' })),
    ).toThrowError(/source must be INDI or FAM/)
    expect(() =>
      computeImportMergeStatistics(badEntry({ source: 'INDI', status: 'MERGED' })),
    ).toThrowError(/status must be NEW/)
    expect(() =>
      computeImportMergeStatistics(
        badEntry({ source: 'INDI', status: 'MATCH_CANDIDATE', matchType: 'VIBE' }),
      ),
    ).toThrowError(/matchType must be EXID, UID, or REFN/)
    expect(() =>
      computeImportMergeStatistics(badEntry({ source: 'INDI', status: 'MATCH_CANDIDATE' })),
    ).toThrowError(/MATCH_CANDIDATE must have a matchType/)
  })

  it('case 18: non-string reason, warning, or error throws', () => {
    expect(() =>
      computeImportMergeStatistics(
        basePayload({
          plan: {
            entries: [],
            skipped: [{ source: 'INDI', reason: 42 as never }],
            xrefMap: {},
          },
        }),
      ),
    ).toThrowError(/reason must be a string/)
    expect(() =>
      computeImportMergeStatistics(
        basePayload({
          report: { memberWarnings: [{ warning: null as never }] },
        }),
      ),
    ).toThrowError(/warning must be a string/)
    expect(() =>
      computeImportMergeStatistics(
        basePayload({
          report: { failedRelations: [{ error: 7 as never }] },
        }),
      ),
    ).toThrowError(/error must be a string/)
  })
})
