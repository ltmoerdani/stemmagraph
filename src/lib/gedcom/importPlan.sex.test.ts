// importPlan SEX fidelity test (v262): the SEX payload from the source is passed
// verbatim to PlannedMember.sexGed without normalization or trimming, while
// PlannedGender stays at 3 values (male/female/other) as before.
// Cases: SEX U, SEX X, unknown values, no SEX, and a wild phrase value.
// All cases go through importIndividuals (real GEDCOM parse) then
// buildImportPlan so the parser-plan wiring is exercised at the same time.

import { describe, expect, it } from 'vitest'
import { buildImportPlan } from './importPlan'
import { importIndividuals } from './importIndividuals'

const HEAD = ['0 HEAD', '1 GEDC', '2 VERS 7.0']

function planFromIndi(body: string[]) {
  const gedcom = [...HEAD, ...body].join('\n')
  return buildImportPlan(importIndividuals(gedcom), [])
}

describe('importPlan sexGed verbatim (v262)', () => {
  it('SEX U maps verbatim to sexGed and gender stays other', () => {
    const plan = planFromIndi(['0 @I1@ INDI', '1 NAME A /A/', '1 SEX U'])
    expect(plan.members).toHaveLength(1)
    expect(plan.members[0].sexGed).toBe('U')
    expect(plan.members[0].gender).toBe('other')
  })

  it('SEX X maps verbatim to sexGed and gender stays other', () => {
    const plan = planFromIndi(['0 @I1@ INDI', '1 NAME B /B/', '1 SEX X'])
    expect(plan.members[0].sexGed).toBe('X')
    expect(plan.members[0].gender).toBe('other')
  })

  it('SEX M and SEX F keep the old path: verbatim sexGed plus gender male/female', () => {
    const plan = planFromIndi([
      '0 @I1@ INDI', '1 NAME C /C/', '1 SEX M',
      '0 @I2@ INDI', '1 NAME D /D/', '1 SEX F',
    ])
    expect(plan.members[0].sexGed).toBe('M')
    expect(plan.members[0].gender).toBe('male')
    expect(plan.members[1].sexGed).toBe('F')
    expect(plan.members[1].gender).toBe('female')
  })

  it('an unknown SEX value ZZZ enters sexGed as-is without breaking gender', () => {
    const plan = planFromIndi(['0 @I1@ INDI', '1 NAME E /E/', '1 SEX ZZZ'])
    expect(plan.members[0].sexGed).toBe('ZZZ')
    expect(plan.members[0].gender).toBe('other')
  })

  it('a record without SEX yields sexGed undefined', () => {
    const plan = planFromIndi(['0 @I1@ INDI', '1 NAME F /F/'])
    expect(plan.members[0].sexGed).toBeUndefined()
    expect(plan.members[0].gender).toBe('other')
  })

  it('a wild phrase SEX payload is passed through untrimmed and unnormalized', () => {
    const plan = planFromIndi(['0 @I1@ INDI', '1 NAME G /G/', '1 SEX (tak diketahui) '])
    expect(plan.members[0].sexGed).toBe('(tak diketahui) ')
    expect(plan.members[0].gender).toBe('other')
  })

  it('gender stays at 3 values for SEX U and X (not other-only, which would drop sex)', () => {
    const plan = planFromIndi([
      '0 @I1@ INDI', '1 NAME H /H/', '1 SEX U',
      '0 @I2@ INDI', '1 NAME I /I/', '1 SEX X',
    ])
    const genders = plan.members.map((m) => m.gender)
    for (const g of genders) {
      expect(['male', 'female', 'other']).toContain(g)
    }
    expect(plan.members.map((m) => m.sexGed)).toEqual(['U', 'X'])
  })
})
