// Unit test for the pure family backfill planner (v380): couple direction
// normalization, action vs skip separation, idempotency (skip
// already-exists), empty source (never invent a status), the DIVORCE slot,
// and determinism. No DB at all.

import { describe, expect, it } from 'vitest'
import {
  BACKFILL_FAMILY_EVENT_TYPES,
  buildBackfillFamilyPlan,
  coupleKeyOf,
  type BackfillFamilyCoupleInput,
} from './backfillFamilyPlan'

function couple(overrides: Partial<BackfillFamilyCoupleInput> = {}): BackfillFamilyCoupleInput {
  return {
    treeId: 't1',
    memberAId: 'm1',
    memberBId: 'm2',
    statusA: 'married',
    statusB: 'married',
    existingEventKeys: [],
    ...overrides,
  }
}

describe('coupleKeyOf', () => {
  it('canonical: A-B and B-A yield the same key', () => {
    expect(coupleKeyOf('aaa', 'bbb')).toBe('aaa|bbb')
    expect(coupleKeyOf('bbb', 'aaa')).toBe('aaa|bbb')
  })
})

describe('buildBackfillFamilyPlan - actions', () => {
  it('married couple without events: one MARRIAGE action, no DIVORCE', () => {
    const plan = buildBackfillFamilyPlan([couple()])
    expect(plan.actions).toHaveLength(1)
    expect(plan.actions[0]).toMatchObject({
      treeId: 't1',
      memberId: 'm1',
      partnerMemberId: 'm2',
      eventType: 'MARRIAGE',
      date: null,
    })
    expect(plan.skips).toHaveLength(0)
  })

  it('divorced couple: MARRIAGE and DIVORCE, two actions, MARRIAGE first', () => {
    const plan = buildBackfillFamilyPlan([couple({ statusA: 'divorced' })])
    expect(plan.actions.map((a) => a.eventType)).toEqual(['MARRIAGE', 'DIVORCE'])
  })

  it('widowed still counts as ever-married: MARRIAGE action, no DIVORCE', () => {
    const plan = buildBackfillFamilyPlan([couple({ statusB: 'widowed' })])
    expect(plan.actions.map((a) => a.eventType)).toEqual(['MARRIAGE'])
  })

  it('canonical order: B-A input yields the smaller memberId first', () => {
    const plan = buildBackfillFamilyPlan([couple({ memberAId: 'zzz', memberBId: 'aaa' })])
    expect(plan.actions[0]).toMatchObject({ memberId: 'aaa', partnerMemberId: 'zzz' })
  })

  it('date is always null: the model does not store the marriage date', () => {
    const plan = buildBackfillFamilyPlan([couple({ statusA: 'divorced' })])
    expect(plan.actions.every((a) => a.date === null)).toBe(true)
  })
})

describe('buildBackfillFamilyPlan - skips and idempotency', () => {
  it('MARRIAGE already exists: skip already-exists, no MARRIAGE action', () => {
    const plan = buildBackfillFamilyPlan([
      couple({ existingEventKeys: ['m1|m2|MARRIAGE'] }),
    ])
    expect(plan.actions).toHaveLength(0)
    expect(plan.skips).toEqual([
      { treeId: 't1', memberId: 'm1', partnerMemberId: 'm2', eventType: 'MARRIAGE', reason: 'already-exists' },
    ])
  })

  it('a canonical existing key is recognized: skipped before any action is built', () => {
    // The script builds existing keys from LifeEvent in both directions; the
    // planner only matches the key strings it is given.
    const plan = buildBackfillFamilyPlan([
      couple({ existingEventKeys: ['m1|m2|MARRIAGE'] }),
    ])
    expect(plan.actions).toHaveLength(0)
  })

  it('both events already exist: two already-exists skips', () => {
    const plan = buildBackfillFamilyPlan([
      couple({ statusA: 'divorced', existingEventKeys: ['m1|m2|MARRIAGE', 'm1|m2|DIVORCE'] }),
    ])
    expect(plan.actions).toHaveLength(0)
    expect(plan.skips.map((s) => s.reason)).toEqual(['already-exists', 'already-exists'])
  })

  it('both members single: skip empty-source, no invented marriage', () => {
    const plan = buildBackfillFamilyPlan([couple({ statusA: 'single', statusB: 'single' })])
    expect(plan.actions).toHaveLength(0)
    expect(plan.skips).toEqual([
      { treeId: 't1', memberId: 'm1', partnerMemberId: 'm2', eventType: 'MARRIAGE', reason: 'empty-source' },
    ])
  })

  it('DIVORCE without divorced: the slot is not created at all, no skip', () => {
    const plan = buildBackfillFamilyPlan([couple({ statusA: 'married', statusB: 'widowed' })])
    expect(plan.skips.filter((s) => s.eventType === 'DIVORCE')).toHaveLength(0)
  })
})

describe('buildBackfillFamilyPlan - dedup and determinism', () => {
  it('duplicate couple A-B and B-A: a single action, first entry wins', () => {
    const plan = buildBackfillFamilyPlan([
      couple({ memberAId: 'm2', memberBId: 'm1' }),
      couple(),
    ])
    expect(plan.actions).toHaveLength(1)
    expect(plan.actions[0]).toMatchObject({ memberId: 'm1', partnerMemberId: 'm2' })
  })

  it('deterministic: the same input yields the same plan (pure)', () => {
    const input = [couple({ statusA: 'divorced' }), couple({ memberAId: 'm3', memberBId: 'm4' })]
    expect(buildBackfillFamilyPlan(input)).toEqual(buildBackfillFamilyPlan(input))
  })

  it('family eventType constants: MARRIAGE and DIVORCE', () => {
    expect([...BACKFILL_FAMILY_EVENT_TYPES]).toEqual(['MARRIAGE', 'DIVORCE'])
  })
})
