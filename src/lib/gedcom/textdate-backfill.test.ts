import { describe, expect, it } from 'vitest'
import {
  buildTextDateBackfillPlan,
  genealogicalDateToPartialDateColumns,
} from './textdate-backfill'
import type { BackfillMemberInput } from './backfillPlan'

function member(overrides: Partial<BackfillMemberInput> = {}): BackfillMemberInput {
  return {
    id: 'm1',
    treeId: 't1',
    name: 'Surya Atmaja',
    birthDate: '',
    deathDate: null,
    ...overrides,
  }
}

describe('genealogicalDateToPartialDateColumns: modifier mapping', () => {
  it('exact -> EXACT with yearStart', () => {
    expect(
      genealogicalDateToPartialDateColumns({ modifier: 'exact', year: 1945 }),
    ).toEqual({
      dateKind: 'EXACT',
      yearStart: 1945,
      monthStart: null,
      dayStart: null,
      yearEnd: null,
      monthEnd: null,
      dayEnd: null,
      originalDateString: '1945',
    })
  })

  it('about with a year -> ABOUT', () => {
    const r = genealogicalDateToPartialDateColumns({
      modifier: 'about',
      year: 1910,
    })
    expect(r.dateKind).toBe('ABOUT')
    expect(r.yearStart).toBe(1910)
    expect(r.yearEnd).toBeNull()
  })

  it('calculated -> ABOUT with yearStart', () => {
    const r = genealogicalDateToPartialDateColumns({
      modifier: 'calculated',
      year: 1900,
    })
    expect(r.dateKind).toBe('ABOUT')
    expect(r.yearStart).toBe(1900)
  })

  it('estimated -> ABOUT with yearStart', () => {
    const r = genealogicalDateToPartialDateColumns({
      modifier: 'estimated',
      year: 1930,
    })
    expect(r.dateKind).toBe('ABOUT')
    expect(r.yearStart).toBe(1930)
  })

  it('single from -> AFTER with yearStart', () => {
    const r = genealogicalDateToPartialDateColumns({
      modifier: 'from',
      year: 1945,
    })
    expect(r.dateKind).toBe('AFTER')
    expect(r.yearStart).toBe(1945)
    expect(r.yearEnd).toBeNull()
  })

  it('single to -> BEFORE with yearStart', () => {
    const r = genealogicalDateToPartialDateColumns({
      modifier: 'to',
      year: 1902,
    })
    expect(r.dateKind).toBe('BEFORE')
    expect(r.yearStart).toBe(1902)
    expect(r.yearEnd).toBeNull()
  })

  it('range -> RANGE with yearStart and yearEnd', () => {
    const r = genealogicalDateToPartialDateColumns({
      modifier: 'range',
      year: 1940,
      year2: 1945,
    })
    expect(r.dateKind).toBe('RANGE')
    expect(r.yearStart).toBe(1940)
    expect(r.yearEnd).toBe(1945)
  })

  it('phrase without a year -> ABOUT, all numeric columns null, originalDateString the phrase', () => {
    const r = genealogicalDateToPartialDateColumns({
      modifier: 'about',
      phrase: 'hidup masa kolonial',
    })
    expect(r.dateKind).toBe('ABOUT')
    expect(r.yearStart).toBeNull()
    expect(r.monthStart).toBeNull()
    expect(r.dayStart).toBeNull()
    expect(r.yearEnd).toBeNull()
    expect(r.monthEnd).toBeNull()
    expect(r.dayEnd).toBeNull()
    expect(r.originalDateString).toBe('hidup masa kolonial')
  })
})

describe('buildTextDateBackfillPlan: actions, skips, and determinism', () => {
  it("exact '1945' in the BIRTH slot becomes an EXACT action", () => {
    const plan = buildTextDateBackfillPlan([member({ birthDate: '1945' })])
    expect(plan.actions).toHaveLength(1)
    expect(plan.actions[0]?.eventType).toBe('BIRTH')
    expect(plan.actions[0]?.date.dateKind).toBe('EXACT')
    expect(plan.actions[0]?.date.yearStart).toBe(1945)
    expect(plan.skips).toHaveLength(1)
    expect(plan.skips[0]?.eventType).toBe('DEATH')
    expect(plan.skips[0]?.reason).toBe('empty-source')
  })

  it('exact with a phrase: originalDateString verbatim to the source text', () => {
    const plan = buildTextDateBackfillPlan([
      member({ birthDate: '12 MAR 1945' }),
    ])
    expect(plan.actions).toHaveLength(1)
    expect(plan.actions[0]?.date.originalDateString).toBe('12 MAR 1945')
    expect(plan.actions[0]?.date.dateKind).toBe('EXACT')
  })

  it('range BET-AND di slot DEATH jadi action RANGE', () => {
    const plan = buildTextDateBackfillPlan([
      member({ birthDate: '1910', deathDate: 'BET 1940 AND 1945' }),
    ])
    expect(plan.actions).toHaveLength(2)
    const death = plan.actions.find((a) => a.eventType === 'DEATH')
    expect(death?.date.dateKind).toBe('RANGE')
    expect(death?.date.yearStart).toBe(1940)
    expect(death?.date.yearEnd).toBe(1945)
    expect(plan.skips).toHaveLength(0)
  })

  it('an unparseable date (whitespace only) becomes a skip, not an action', () => {
    const plan = buildTextDateBackfillPlan([
      member({ birthDate: '   ' }),
    ])
    expect(plan.actions).toHaveLength(0)
    expect(plan.skips).toHaveLength(2)
    expect(plan.skips.every((s) => s.reason === 'empty-source')).toBe(true)
  })

  it("an empty string '' becomes a skip without error", () => {
    const plan = buildTextDateBackfillPlan([member({ deathDate: '' })])
    const deathSkips = plan.skips.filter((s) => s.eventType === 'DEATH')
    expect(deathSkips).toHaveLength(1)
    expect(deathSkips[0]?.reason).toBe('empty-source')
  })

  it('a null DEATH slot is safe and goes into skips', () => {
    const plan = buildTextDateBackfillPlan([member({ birthDate: '1850' })])
    const deathSkips = plan.skips.filter((s) => s.eventType === 'DEATH')
    expect(deathSkips).toHaveLength(1)
    expect(deathSkips[0]?.memberId).toBe('m1')
    expect(deathSkips[0]?.reason).toBe('empty-source')
  })

  it('a mix of actions and skips is deterministic and follows input order', () => {
    const plan = buildTextDateBackfillPlan([
      member({
        id: 'a',
        name: 'Anggota A',
        birthDate: 'ABT 1880',
        deathDate: 'AFT 1950',
      }),
      member({
        id: 'b',
        name: 'Anggota B',
        birthDate: '',
        deathDate: 'BEF 1920',
      }),
    ])

    expect(plan.actions.map((a) => [a.memberId, a.eventType])).toEqual([
      ['a', 'BIRTH'],
      ['a', 'DEATH'],
      ['b', 'DEATH'],
    ])
    expect(plan.actions[0]?.date).toMatchObject({
      dateKind: 'ABOUT',
      yearStart: 1880,
    })
    expect(plan.actions[1]?.date).toMatchObject({
      dateKind: 'AFTER',
      yearStart: 1950,
    })
    expect(plan.actions[2]?.date).toMatchObject({
      dateKind: 'BEFORE',
      yearStart: 1920,
    })
    expect(plan.skips).toEqual([
      {
        memberId: 'b',
        memberName: 'Anggota B',
        eventType: 'BIRTH',
        reason: 'empty-source',
      },
    ])
  })
})
