import { describe, it, expect } from 'vitest'
import { buildImportPlan } from './importPlan'
import type { ImportedIndividual } from './importIndividuals'
import type { ImportedFamily } from './importFamilies'

// Helper: one minimal individual with an xref and death options.
function indi(xref: string, opts: { death?: unknown; birth?: unknown; resn?: unknown } = {}): ImportedIndividual {
  return {
    xref,
    name: `Nama ${xref}`,
    sex: undefined,
    birthDate: opts.birth as never,
    deathDate: opts.death as never,
    resn: opts.resn as never,
  } as unknown as ImportedIndividual
}

function fam(xref: string): ImportedFamily {
  return { xref } as unknown as ImportedFamily
}

describe('importPlan livingSuggested (v138-c wiring assessImportPrivacy)', () => {
  it('t1: individual with DEAT (deathDate present) livingSuggested false', () => {
    const plan = buildImportPlan([indi('I1', { death: { kind: 'exact' } })], [fam('F1')], [])
    expect(plan.members.find((m) => m.xref === 'I1')?.livingSuggested).toBe(false)
  })

  it('t2: individual without DEAT livingSuggested true safe default', () => {
    const plan = buildImportPlan([indi('I2')], [], [])
    expect(plan.members.find((m) => m.xref === 'I2')?.livingSuggested).toBe(true)
  })

  it('t3: an empty deathDate string counts as absent, living true', () => {
    const plan = buildImportPlan([indi('I3', { death: '' })], [], [])
    expect(plan.members.find((m) => m.xref === 'I3')?.livingSuggested).toBe(true)
  })

  it('t4: a mixed batch of living and non-living is assessed per individual', () => {
    const plan = buildImportPlan(
      [indi('A', { death: { kind: 'exact' } }), indi('B'), indi('C')],
      [],
      [],
    )
    const a = plan.members.find((m) => m.xref === 'A')
    const b = plan.members.find((m) => m.xref === 'B')
    const c = plan.members.find((m) => m.xref === 'C')
    expect(a?.livingSuggested).toBe(false)
    expect(b?.livingSuggested).toBe(true)
    expect(c?.livingSuggested).toBe(true)
  })

  it('t5: regression, privacyStatus from RESN CONFIDENTIAL still maps to private', () => {
    const plan = buildImportPlan([indi('I5', { resn: 'CONFIDENTIAL' })], [], [])
    const m = plan.members.find((x) => x.xref === 'I5')
    expect(m?.privacyStatus).toBe('private')
    expect(m?.livingSuggested).toBe(true)
  })

  it('t6: regression, missing RESN leaves privacyStatus undefined, living is still assessed', () => {
    const plan = buildImportPlan([indi('I6')], [], [])
    const m = plan.members.find((x) => x.xref === 'I6')
    expect(m?.privacyStatus).toBeUndefined()
    expect(m?.livingSuggested).toBe(true)
  })

  it('t7: other plan fields unchanged (xref name gender deathDate intact)', () => {
    const ind = indi('I7', { death: { kind: 'exact' } })
    ind.sex = 'M'
    const plan = buildImportPlan([ind], [], [])
    const m = plan.members.find((x) => x.xref === 'I7')
    expect(m).toBeDefined()
    expect(m?.name).toBe('Nama I7')
    expect(m?.gender).toBe('male')
    expect(m?.deathDate).toEqual({ kind: 'exact' })
    expect(Object.keys(m ?? {}).sort()).toEqual(
      ['birthDate', 'birthPlace', 'deathDate', 'deathPlace', 'gender', 'livingSuggested', 'name', 'privacyStatus', 'sexGed', 'xref'].sort(),
    )
    // v262 verbatim SEX: the payload as-is, no normalization (prevents a
    // stale key-list from reappearing without value assertions).
    expect(m?.sexGed).toBe('M')
    expect(m && 'resn' in m).toBe(false)
  })

  it('t8: an individual without xref is still assessed as living (empty id at the gate, result still correct)', () => {
    const plan = buildImportPlan([indi('')], [], [])
    expect(plan.members[0]?.livingSuggested).toBe(true)
  })

  it('t9: DEAT without a payload but with a date at sub-structure level uses the hasValue contract', () => {
    const plan = buildImportPlan([indi('I9', { death: 0 })], [], [])
    expect(plan.members.find((x) => x.xref === 'I9')?.livingSuggested).toBe(false)
  })

  it('t10: a plan with no members does not error and adds no fields', () => {
    const plan = buildImportPlan([], [], [])
    expect(plan.members).toEqual([])
    expect(plan.relationships).toEqual([])
    expect(plan.skipped).toEqual([])
    expect(plan.members.every((m) => typeof m.livingSuggested === 'boolean')).toBe(true)
  })
})
