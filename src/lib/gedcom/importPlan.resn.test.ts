import { describe, expect, it } from 'vitest'
import { buildImportPlan, type PlannedMember } from './importPlan'
import type { ImportedIndividual } from './importIndividuals'
import type { ImportedFamily } from './importFamilies'

/** Minimal individual; resn optional per the parser contract. */
function indiv(xref: string, resn?: string): ImportedIndividual {
  return {
    xref,
    name: `Nama ${xref}`,
    sex: 'M',
    birthDate: undefined,
    birthPlace: undefined,
    deathDate: undefined,
    deathPlace: undefined,
    resn,
  }
}

const NO_FAMILIES: ImportedFamily[] = []

/** Main case from notes/298: the official multi-value RESN in maximal70.ged. */
const MULTI = 'CONFIDENTIAL, LOCKED'

function privacyByXref(members: PlannedMember[]): Map<string, string | undefined> {
  return new Map(members.map((m) => [m.xref ?? '', m.privacyStatus]))
}

describe('v130-ii: mapping RESN to PlannedMember.privacyStatus', () => {
  it('case 1 notes/298: CONFIDENTIAL, LOCKED yields private', () => {
    const plan = buildImportPlan([indiv('I1', MULTI)], NO_FAMILIES)
    expect(plan.members[0]?.privacyStatus).toBe('private')
  })

  it('a single RESN PRIVACY yields private', () => {
    const plan = buildImportPlan([indiv('I1', 'PRIVACY')], NO_FAMILIES)
    expect(plan.members[0]?.privacyStatus).toBe('private')
  })

  it('absent RESN yields privacyStatus undefined', () => {
    const plan = buildImportPlan([indiv('I1')], NO_FAMILIES)
    expect(plan.members[0]?.privacyStatus).toBeUndefined()
  })

  it('an unknown RESN yields privacyStatus undefined (no fabrication)', () => {
    const plan = buildImportPlan([indiv('I1', 'WEIRD, STUFF')], NO_FAMILIES)
    expect(plan.members[0]?.privacyStatus).toBeUndefined()
  })

  it('RESN without spaces still maps (ABNF listDelim)', () => {
    const plan = buildImportPlan([indiv('I1', 'CONFIDENTIAL,LOCKED')], NO_FAMILIES)
    expect(plan.members[0]?.privacyStatus).toBe('private')
  })

  it('mixed: members with and without RESN in one plan', () => {
    const plan = buildImportPlan([indiv('I1', MULTI), indiv('I2')], NO_FAMILIES)
    const by = privacyByXref(plan.members)
    expect(by.get('I1')).toBe('private')
    expect(by.get('I2')).toBeUndefined()
  })

  it('verbatim RESN is written as-is to PlannedMember.resnVerbatim', () => {
    const plan = buildImportPlan([indiv('I1', MULTI)], NO_FAMILIES)
    expect(plan.members[0]?.resnVerbatim).toBe(MULTI)
  })

  it('RESN absent: resnVerbatim is not present at all (old output shape)', () => {
    const plan = buildImportPlan([indiv('I1')], NO_FAMILIES)
    const m = plan.members[0]
    expect(m !== undefined && 'resnVerbatim' in m).toBe(false)
  })
})
