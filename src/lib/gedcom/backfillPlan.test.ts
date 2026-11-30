// Unit test for the pure backfill planner (S1F2-B): action vs skip
// separation, idempotency (skip already-exists), empty source, the verbatim
// originalDateString guarantee, and PartialDate column conversion including
// RANGE. No DB at all.

import { describe, expect, it } from 'vitest'
import { buildBackfillPlan, toPartialDateColumns } from './backfillPlan'
import type { BackfillMemberInput, PartialDateColumns } from './backfillPlan'

function member(overrides: Partial<BackfillMemberInput> = {}): BackfillMemberInput {
  return {
    id: 'm1',
    treeId: 't1',
    name: 'Kakek Susilo',
    birthDate: '12 JAN 1900',
    deathDate: '1994',
    existingEventTypes: [],
    ...overrides,
  }
}

describe('buildBackfillPlan - actions', () => {
  it('complete member without events: two actions, BIRTH and DEATH, with parse results', () => {
    const plan = buildBackfillPlan([member()])
    expect(plan.actions).toHaveLength(2)
    const birth = plan.actions.find((a) => a.eventType === 'BIRTH')
    const death = plan.actions.find((a) => a.eventType === 'DEATH')
    expect(birth?.date).toMatchObject({ dateKind: 'EXACT', yearStart: 1900, monthStart: 1, dayStart: 12 })
    expect(death?.date).toMatchObject({ dateKind: 'EXACT', yearStart: 1994 })
    expect(birth?.treeId).toBe('t1')
    expect(death?.memberId).toBe('m1')
  })

  it('the parse result carries originalDateString verbatim, untrimmed', () => {
    const plan = buildBackfillPlan([member({ birthDate: '  abt   1900  ', deathDate: null })])
    expect(plan.actions).toHaveLength(1)
    expect(plan.actions[0]?.eventType).toBe('BIRTH')
    expect(plan.actions[0]?.date.originalDateString).toBe('  abt   1900  ')
    expect(plan.actions[0]?.date).toMatchObject({ dateKind: 'ABOUT', yearStart: 1900 })
  })

  it('unparseable text still yields an ABOUT action without inventing precision', () => {
    const plan = buildBackfillPlan([member({ birthDate: 'zaman belanda' })])
    expect(plan.actions).toHaveLength(2)
    const birth = plan.actions.find((a) => a.eventType === 'BIRTH')
    expect(birth?.date).toMatchObject({ dateKind: 'ABOUT' })
    expect(birth?.date).not.toHaveProperty('year')
    expect(birth?.date.originalDateString).toBe('zaman belanda')
  })

  it('RANGE plan: BET 1900 AND 1910 parses both ends', () => {
    const plan = buildBackfillPlan([member({ deathDate: 'BET 1900 AND 1910', birthDate: '' })])
    const death = plan.actions.find((a) => a.eventType === 'DEATH')
    expect(death?.date).toMatchObject({ dateKind: 'RANGE' })
    expect(plan.actions).toHaveLength(1)
  })

  it('deterministic: the same input yields the same plan (pure)', () => {
    const first = buildBackfillPlan([member()])
    const second = buildBackfillPlan([member()])
    expect(first).toEqual(second)
  })
})

describe('buildBackfillPlan - skips and idempotency', () => {
  it('a member that already has BIRTH only gets a DEATH action', () => {
    const plan = buildBackfillPlan([member({ existingEventTypes: ['BIRTH'] })])
    expect(plan.actions.map((a) => a.eventType)).toEqual(['DEATH'])
    expect(plan.skips).toEqual([
      { memberId: 'm1', memberName: 'Kakek Susilo', eventType: 'BIRTH', reason: 'already-exists' },
    ])
  })

  it('a member that already has both: zero actions, two already-exists skips', () => {
    const plan = buildBackfillPlan([member({ existingEventTypes: ['BIRTH', 'DEATH', 'MARR'] })])
    expect(plan.actions).toHaveLength(0)
    expect(plan.skips.map((s) => s.reason)).toEqual(['already-exists', 'already-exists'])
  })

  it('empty birthDate string: skip empty-source, no invented event', () => {
    const plan = buildBackfillPlan([member({ birthDate: '' })])
    expect(plan.actions.map((a) => a.eventType)).toEqual(['DEATH'])
    expect(plan.skips).toEqual([
      { memberId: 'm1', memberName: 'Kakek Susilo', eventType: 'BIRTH', reason: 'empty-source' },
    ])
  })

  it('deathDate null and whitespace: both skip empty-source', () => {
    const plan = buildBackfillPlan([
      member({ deathDate: null }),
      member({ id: 'm2', name: 'Nenek Wati', deathDate: '   ' }),
    ])
    expect(plan.actions.map((a) => a.eventType)).toEqual(['BIRTH', 'BIRTH'])
    const skips = plan.skips.filter((s) => s.eventType === 'DEATH')
    expect(skips).toHaveLength(2)
    expect(skips.every((s) => s.reason === 'empty-source')).toBe(true)
  })
})

describe('toPartialDateColumns', () => {
  it('full EXACT: start columns filled, end null, original verbatim', () => {
    const plan = buildBackfillPlan([member()])
    const cols = plan.actions[0]?.date as PartialDateColumns
    expect(cols).toEqual({
      dateKind: 'EXACT',
      yearStart: 1900,
      monthStart: 1,
      dayStart: 12,
      yearEnd: null,
      monthEnd: null,
      dayEnd: null,
      originalDateString: '12 JAN 1900',
    })
  })

  it('RANGE: from maps to the start columns, to to the end columns', () => {
    const cols = toPartialDateColumns({
      dateKind: 'RANGE',
      from: { year: 1900 },
      to: { year: 1910, month: 6 },
      originalDateString: 'BET 1900 AND JUN 1910',
    })
    expect(cols.yearStart).toBe(1900)
    expect(cols.yearEnd).toBe(1910)
    expect(cols.monthEnd).toBe(6)
    expect(cols.dayStart).toBeNull()
    expect(cols.originalDateString).toBe('BET 1900 AND JUN 1910')
  })

  it('ABOUT without components: all date columns null, kind ABOUT', () => {
    const cols = toPartialDateColumns({ dateKind: 'ABOUT', originalDateString: 'zaman belanda' })
    expect(cols).toEqual({
      dateKind: 'ABOUT',
      yearStart: null,
      monthStart: null,
      dayStart: null,
      yearEnd: null,
      monthEnd: null,
      dayEnd: null,
      originalDateString: 'zaman belanda',
    })
  })
})
