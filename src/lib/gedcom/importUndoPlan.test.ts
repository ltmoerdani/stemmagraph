import { describe, expect, it } from 'vitest'
import { buildUndoPlan, type UndoPlanPayload } from './importUndoPlan'
import type { ImportApplyReport } from './applyImportPlan'

/** Empty report in the real ImportApplyReport shape. */
function emptyReport(): ImportApplyReport {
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

/**
 * An apply-result member without a GEDCOM xref (e.g. created manually via the API).
 * `xref` is required by the ImportApplyReport contract, so it is filled with
 * `undefined` here — not omitted.
 */
function created(id: string): ImportApplyReport['createdMembers'][number] {
  return { xref: undefined, id }
}

function payload(
  overrides?: Partial<{ report: Partial<ImportApplyReport>; existingIds: string[] }>,
): UndoPlanPayload {
  return {
    report: { ...emptyReport(), ...overrides?.report },
    existingIds: overrides?.existingIds ?? [],
  }
}

describe('buildUndoPlan', () => {
  it('case 1: clean import, all new ids enter the delete list in order of appearance', () => {
    const result = buildUndoPlan(
      payload({
        report: {
          createdMembers: [{ xref: 'I1', id: 'm1' }, { xref: 'I2', id: 'm2' }, { xref: 'I3', id: 'm3' }],
          createdRelations: 4,
        },
        existingIds: ['old1', 'old2'],
      }),
    )
    expect(result.memberIdsToDelete).toEqual(['m1', 'm2', 'm3'])
    expect(result.conflicts).toEqual([])
    expect(result.safe).toBe(true)
    expect(result.relationCountToReverse).toBe(4)
  })

  it('case 2: duplicate ids in createdMembers are dropped, the first occurrence wins', () => {
    const result = buildUndoPlan(
      payload({
        report: {
          createdMembers: [{ xref: 'I1', id: 'm1' }, { xref: 'I1', id: 'm1' }, { xref: 'I2', id: 'm2' }],
        },
      }),
    )
    expect(result.memberIdsToDelete).toEqual(['m1', 'm2'])
    expect(result.safe).toBe(true)
  })

  it('case 3: an id already in existingIds goes into conflicts and leaves the delete list', () => {
    const result = buildUndoPlan(
      payload({
        report: {
          createdMembers: [{ xref: 'I1', id: 'old1' }, { xref: 'I2', id: 'm2' }],
        },
        existingIds: ['old1'],
      }),
    )
    expect(result.memberIdsToDelete).toEqual(['m2'])
    expect(result.conflicts).toEqual([
      { id: 'old1', detail: 'conflict existing-tree: id already existed before the import' },
    ])
    expect(result.safe).toBe(false)
  })

  it('case 4: safe true without conflicts', () => {
    const result = buildUndoPlan(
      payload({ report: { createdMembers: [created('m1')] }, existingIds: ['old1'] }),
    )
    expect(result.safe).toBe(true)
    expect(result.conflicts).toEqual([])
  })

  it('case 5: safe false with conflicts, conflicts distinct per id', () => {
    const result = buildUndoPlan(
      payload({
        report: {
          createdMembers: [{ xref: 'I1', id: 'old1' }, { xref: 'I1', id: 'old1' }, { xref: 'I2', id: 'old2' }],
        },
        existingIds: ['old1', 'old2'],
      }),
    )
    expect(result.conflicts).toHaveLength(2)
    expect(result.safe).toBe(false)
  })

  it('case 6: relationCountToReverse mirrors createdRelations as-is', () => {
    const result = buildUndoPlan(
      payload({ report: { createdRelations: 27 }, existingIds: [] }),
    )
    expect(result.relationCountToReverse).toBe(27)
  })

  it('case 7: failedMembers does not affect the plan', () => {
    const result = buildUndoPlan(
      payload({
        report: {
          createdMembers: [created('m1')],
          failedMembers: [{ xref: 'I9', error: 'db-write-failed' }],
        },
      }),
    )
    expect(result.memberIdsToDelete).toEqual(['m1'])
    expect(result.conflicts).toEqual([])
    expect(result.safe).toBe(true)
  })

  it('case 8: skippedRelations does not affect the plan', () => {
    const result = buildUndoPlan(
      payload({
        report: {
          createdMembers: [created('m1')],
          skippedRelations: [{ memberXref: 'I1', relatedXref: 'I2', reason: 'unknown-xref' }],
        },
      }),
    )
    expect(result.memberIdsToDelete).toEqual(['m1'])
    expect(result.safe).toBe(true)
  })

  it('case 9: duplicateXrefs does not affect the plan', () => {
    const result = buildUndoPlan(
      payload({
        report: {
          createdMembers: [created('m1')],
          duplicateXrefs: ['I1', 'I1'],
        },
      }),
    )
    expect(result.memberIdsToDelete).toEqual(['m1'])
    expect(result.safe).toBe(true)
  })

  it('case 10: createdMembers without xref are still processed via id', () => {
    const result = buildUndoPlan(
      payload({ report: { createdMembers: [created('m1'), created('m2')] } }),
    )
    expect(result.memberIdsToDelete).toEqual(['m1', 'm2'])
    expect(result.safe).toBe(true)
  })

  it('case 11: empty existingIds means every created member goes into delete', () => {
    const result = buildUndoPlan(
      payload({ report: { createdMembers: [created('m1'), created('m2'), created('m3')] } }),
    )
    expect(result.memberIdsToDelete).toEqual(['m1', 'm2', 'm3'])
    expect(result.safe).toBe(true)
  })

  it('case 12: an empty report is a valid empty import, an empty valid plan is safe true', () => {
    const result = buildUndoPlan(payload())
    expect(result).toEqual({
      memberIdsToDelete: [],
      relationCountToReverse: 0,
      safe: true,
      conflicts: [],
    })
  })

  it('case 13: various malformed shapes all yield an empty plan without throwing', () => {
    expect(buildUndoPlan(null).conflicts[0]?.detail).toBe('invalid-input')
    expect(buildUndoPlan(undefined).conflicts[0]?.detail).toBe('invalid-input')
    expect(buildUndoPlan([]).conflicts[0]?.detail).toBe('invalid-input')
    expect(buildUndoPlan('x').conflicts[0]?.detail).toBe('invalid-input')
    expect(buildUndoPlan({ report: null, existingIds: [] }).conflicts[0]?.detail).toBe(
      'invalid-input',
    )
    expect(buildUndoPlan({ report: {}, existingIds: 'nope' }).conflicts[0]?.detail).toBe(
      'invalid-input',
    )
    expect(
      buildUndoPlan({ report: { createdMembers: 'nope' }, existingIds: [] }).conflicts[0]
        ?.detail,
    ).toBe('invalid-input')
  })

  it('case 14: the delete list order is deterministic across existingIds input orders', () => {
    const a = buildUndoPlan(
      payload({
        report: { createdMembers: [created('m1'), created('m2'), created('m3')] },
        existingIds: ['z9', 'a9'],
      }),
    )
    const b = buildUndoPlan(
      payload({
        report: { createdMembers: [created('m1'), created('m2'), created('m3')] },
        existingIds: ['a9', 'z9'],
      }),
    )
    expect(a.memberIdsToDelete).toEqual(['m1', 'm2', 'm3'])
    expect(b.memberIdsToDelete).toEqual(['m1', 'm2', 'm3'])
    expect(a).toEqual(b)
  })

  it('case 15: partial conflict combination, some conflict and some clean', () => {
    const result = buildUndoPlan(
      payload({
        report: {
          createdMembers: [
            { xref: 'I1', id: 'm1' },
            { xref: 'I2', id: 'old1' },
            { xref: 'I3', id: 'm3' },
            { xref: 'I4', id: 'old2' },
          ],
          createdRelations: 3,
        },
        existingIds: ['old1', 'old2'],
      }),
    )
    expect(result.memberIdsToDelete).toEqual(['m1', 'm3'])
    expect(result.conflicts.map((c) => c.id)).toEqual(['old1', 'old2'])
    expect(result.safe).toBe(false)
    expect(result.relationCountToReverse).toBe(3)
  })

  it('case 16: per-item bad entries are skipped without throwing, the rest is still processed', () => {
    const result = buildUndoPlan(
      payload({
        report: {
          createdMembers: [
            created('m1'),
            null as never,
            { xref: undefined, id: 42 as never },
            created('m2'),
          ],
        },
      }),
    )
    expect(result.memberIdsToDelete).toEqual(['m1', 'm2'])
    expect(result.safe).toBe(true)
  })

  it('case 17: a non-finite createdRelations counts as 0 without throwing', () => {
    const result = buildUndoPlan(
      payload({ report: { createdRelations: Number.NaN }, existingIds: [] }),
    )
    expect(result.relationCountToReverse).toBe(0)
    expect(result.safe).toBe(true)
  })
})
