import { describe, it, expect } from 'vitest'
import { deriveSpouseFields, normalizeSpouseIds } from './spouse-normalize'
import type { SpouseFields } from './spouse-normalize'
import { hydrateMembers } from '../../store/familyStore'
import type { FamilyMemberRecord, MemberRelationship } from '../adapters'

/**
 * Fixture carrying the partner fields.
 *
 * `normalizeSpouseIds<T extends SpouseCarrier>(member: T): T` returns
 * T as-is, so an object literal without the optional fields makes TS
 * think the result has no `spouseIds`/`spouseId` even though the function
 * actually adds them. This helper uses the full SpouseFields contract
 * without changing the runtime value at all.
 */
function spouseCarrier<T extends { id: string }>(member: T & SpouseFields): T & SpouseFields {
  return member
}

// GOAL v419 AC3 unit test: on-read normalization of partner relations.
// Tests the pure spouse-normalize helper: deriveSpouseFields and
// normalizeSpouseIds (multi-partner, old-data compatibility,
// snapshot integrity, idempotency).

describe('deriveSpouseFields: multi-partner', () => {
  it('partner order is preserved without duplicates', () => {
    expect(deriveSpouseFields(['m2', 'm3', 'm4'])).toEqual({
      spouseIds: ['m2', 'm3', 'm4'],
      spouseId: 'm2',
    })
  })

  it('duplicates dropped, the first occurrence is kept', () => {
    expect(deriveSpouseFields(['m2', 'm3', 'm2', 'm4', 'm3'])).toEqual({
      spouseIds: ['m2', 'm3', 'm4'],
      spouseId: 'm2',
    })
  })

  it('empty and undefined ids are dropped from the result', () => {
    expect(deriveSpouseFields(['m2', '', undefined, 'm3'])).toEqual({
      spouseIds: ['m2', 'm3'],
      spouseId: 'm2',
    })
  })

  it('empty input yields both fields undefined', () => {
    expect(deriveSpouseFields([])).toEqual({})
    expect(deriveSpouseFields(['', undefined])).toEqual({})
  })
})

describe('normalizeSpouseIds: old data with a single spouseId', () => {
  it('old data without spouseIds forms a single spouseIds from the legacy spouseId', () => {
    const out = normalizeSpouseIds(spouseCarrier({ id: 'm1', spouseId: 'm2' }))
    expect(out.spouseIds).toStrictEqual(['m2'])
    expect(out.spouseId).toBe('m2')
  })

  it('the legacy spouseId stays the first spouseIds element (backward-compat source)', () => {
    const out = normalizeSpouseIds(spouseCarrier({ id: 'm1', spouseIds: ['m2', 'm3'] }))
    expect(out.spouseId).toBe('m2')
    expect(out.spouseIds).toStrictEqual(['m2', 'm3'])
  })

  it('the legacy spouseId is ignored when spouseIds is already filled', () => {
    const out = normalizeSpouseIds(spouseCarrier({ id: 'm1', spouseIds: ['m2'], spouseId: 'm9' }))
    expect(out.spouseIds).toStrictEqual(['m2'])
    expect(out.spouseId).toBe('m2')
  })

  it('self-loops and empty ids are dropped from spouseIds', () => {
    const out = normalizeSpouseIds(spouseCarrier({ id: 'm1', spouseIds: ['m1', '', 'm3'] }))
    expect(out.spouseIds).toStrictEqual(['m3'])
    expect(out.spouseId).toBe('m3')
  })

  it('a member without a partner yields both fields undefined', () => {
    expect(normalizeSpouseIds({ id: 'm1' })).toStrictEqual({ id: 'm1' })
    expect(normalizeSpouseIds({ id: 'm1', spouseId: '' })).toEqual({ id: 'm1' })
  })
})

describe('normalizeSpouseIds: the original snapshot is not mutated (on-read)', () => {
  it('old data: a new object is returned, the input snapshot stays intact', () => {
    const snapshot = spouseCarrier({ id: 'm1', spouseId: 'm2', name: 'Budi' })
    const out = normalizeSpouseIds(snapshot)
    expect(out).not.toBe(snapshot)
    expect(snapshot).toStrictEqual({ id: 'm1', spouseId: 'm2', name: 'Budi' })
    expect(snapshot.spouseIds).toBeUndefined()
    expect(out.spouseIds).toStrictEqual(['m2'])
  })

  it('mapping a set of snapshots: normalized output, the source array untouched', () => {
    const snapshots = [
      spouseCarrier({ id: 'm1', spouseId: 'm2' }),
      spouseCarrier({ id: 'm2', spouseId: 'm1' }),
      spouseCarrier({ id: 'm3' }),
    ]
    const members = snapshots.map(normalizeSpouseIds)
    expect(members[0].spouseIds).toStrictEqual(['m2'])
    expect(members[1].spouseIds).toStrictEqual(['m1'])
    expect(snapshots[0].spouseIds).toBeUndefined()
    expect(snapshots[2]).toStrictEqual({ id: 'm3' })
  })

  it('an already-normalized member comes out value-identical', () => {
    const member = { id: 'm1', spouseIds: ['m2', 'm3'], spouseId: 'm2' }
    const out = normalizeSpouseIds(member)
    expect(out).toStrictEqual(member)
    expect(out.spouseIds).toStrictEqual(['m2', 'm3'])
  })

  it('a member without a partner comes out by the same reference (no reconstruction)', () => {
    const member = { id: 'm1', name: 'Budi' }
    expect(normalizeSpouseIds(member)).toBe(member)
  })
})

describe('normalizeSpouseIds: idempotent', () => {
  it('normalizing twice yields the same value (legacy data)', () => {
    const once = normalizeSpouseIds(spouseCarrier({ id: 'm1', spouseId: 'm2' }))
    const twice = normalizeSpouseIds(once)
    expect(twice).toStrictEqual(once)
    expect(twice.spouseIds).toStrictEqual(['m2'])
  })

  it('normalizing twice yields the same value (corrupt multi-field data)', () => {
    const once = normalizeSpouseIds(
      spouseCarrier({ id: 'm1', spouseIds: ['m2', 'm1', 'm3'], spouseId: 'm9' }),
    )
    const twice = normalizeSpouseIds(once)
    expect(twice).toStrictEqual(once)
  })

  it('fixed point: the second application yields the same value', () => {
    const once = normalizeSpouseIds(spouseCarrier({ id: 'm1', spouseId: 'm2' }))
    const twice = normalizeSpouseIds(once)
    expect(twice).toStrictEqual(once)
    expect(twice.spouseIds).toStrictEqual(['m2'])
  })
})

describe('hydrateMembers on-read: deriving partners from relations', () => {
  const TREE_ID = 't1'

  function rec(id: string, name: string): FamilyMemberRecord {
    return {
      id,
      treeId: TREE_ID,
      name,
      birthDate: '1990-01-01',
      gender: 'male',
      isAlive: true,
      generation: 2,
      maritalStatus: 'single',
    }
  }

  function rel(id: string, memberId: string, relatedId: string): MemberRelationship {
    return { id, treeId: TREE_ID, memberId, relatedId, type: 'spouse' }
  }

  it('double partner: spouseIds keep rel order, spouseId the first element', () => {
    const members = hydrateMembers(
      [rec('m1', 'Budi'), rec('m2', 'Citra'), rec('m3', 'Dewi')],
      [rel('r1', 'm1', 'm2'), rel('r2', 'm1', 'm3')],
    )
    const budi = members.find((m) => m.id === 'm1')
    expect(budi?.spouseIds).toStrictEqual(['m2', 'm3'])
    expect(budi?.spouseId).toBe('m2')
  })

  it('a bidirectional spouse rel (mock seed) produces no duplicate', () => {
    const members = hydrateMembers(
      [rec('m1', 'Budi'), rec('m2', 'Citra')],
      [rel('r1', 'm1', 'm2'), rel('r2', 'm2', 'm1')],
    )
    const budi = members.find((m) => m.id === 'm1')
    const citra = members.find((m) => m.id === 'm2')
    expect(budi?.spouseIds).toStrictEqual(['m2'])
    expect(budi?.spouseId).toBe('m2')
    expect(citra?.spouseIds).toStrictEqual(['m1'])
  })

  it('a member without a spouse rel carries no partner fields', () => {
    const members = hydrateMembers([rec('m1', 'Budi')], [])
    expect(members[0].spouseIds).toBeUndefined()
    expect(members[0].spouseId).toBeUndefined()
  })
})
