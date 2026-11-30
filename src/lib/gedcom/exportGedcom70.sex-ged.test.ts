// SEX export fidelity test (v262): sexPayload uses resolveSexGed,
// prefer the sexGed column verbatim when it holds an M/F/X/U enum, with unknown values
// ignored and falling back to sexFromGender(gender) as on the legacy
// path. Core round trip: SEX U imported then exported must come back as SEX U
// identical (closing the maximal70 I4 hole that previously became SEX X).
// The small fixture is defined here; the existing round-trip fixtures stay
// untouched.

import { describe, expect, it } from 'vitest'
import { exportGedcom70 } from './exportGedcom70'
import { importIndividuals } from './importIndividuals'
import { buildImportPlan } from './importPlan'
import type { FamilyMemberRecord } from '../adapters/types'

const EXPORTED_AT = new Date('2026-10-16T00:00:00Z')

function member(
  partial: Partial<FamilyMemberRecord> & Pick<FamilyMemberRecord, 'id'>,
): FamilyMemberRecord {
  return {
    treeId: 'tree-1',
    name: `Nama ${partial.id}`,
    birthDate: '1 JAN 1990',
    gender: 'male',
    isAlive: false,
    generation: 1,
    maritalStatus: 'single',
    ...partial,
  }
}

/** All '1 SEX ...' line payloads in document order. */
function sexPayloads(gedcom: string): string[] {
  return gedcom
    .split('\n')
    .filter((line) => line.startsWith('1 SEX '))
    .map((line) => line.slice('1 SEX '.length))
}

function exportOne(m: FamilyMemberRecord): string {
  return exportGedcom70({ members: [m], relationships: [], exportedAt: EXPORTED_AT }).gedcom
}

describe('exportGedcom70 sexGed prefer verbatim (v262)', () => {
  it('sexGed U wins over gender and yields exactly one SEX U', () => {
    const gedcom = exportOne(member({ id: 'a', sexGed: 'U', gender: 'male' }))
    expect(sexPayloads(gedcom)).toEqual(['U'])
  })

  it('sexGed X wins over gender male', () => {
    const gedcom = exportOne(member({ id: 'a', sexGed: 'X', gender: 'male' }))
    expect(sexPayloads(gedcom)).toEqual(['X'])
  })

  it('sexGed M and F verbatim override the model gender', () => {
    expect(sexPayloads(exportOne(member({ id: 'a', sexGed: 'M', gender: 'female' })))).toEqual(['M'])
    expect(sexPayloads(exportOne(member({ id: 'b', sexGed: 'F', gender: 'male' })))).toEqual(['F'])
  })

  it('unknown sexGed ZZZ is ignored, falls back to gender male as SEX M', () => {
    const gedcom = exportOne(member({ id: 'a', sexGed: 'ZZZ', gender: 'male' }))
    expect(sexPayloads(gedcom)).toEqual(['M'])
  })

  it('an unknown sexGed with gender other falls back to SEX X', () => {
    const gedcom = exportOne(member({ id: 'a', sexGed: 'ZZZ', gender: 'other' }))
    expect(sexPayloads(gedcom)).toEqual(['X'])
  })

  it('legacy without sexGed: falls back to the old path male M, female F, other X', () => {
    expect(sexPayloads(exportOne(member({ id: 'a', gender: 'male' })))).toEqual(['M'])
    expect(sexPayloads(exportOne(member({ id: 'b', gender: 'female' })))).toEqual(['F'])
    expect(sexPayloads(exportOne(member({ id: 'c', gender: 'other' })))).toEqual(['X'])
  })

  it('empty sexGed is treated as nil, the fallback still works', () => {
    const gedcom = exportOne(member({ id: 'a', sexGed: '', gender: 'female' }))
    expect(sexPayloads(gedcom)).toEqual(['F'])
  })

  it('core ROUND-TRIP: import SEX U then export yields exactly one identical SEX U', () => {
    const source = exportOne(member({ id: 'a', sexGed: 'U', gender: 'other', name: 'Anak /U/' }))
    expect(sexPayloads(source)).toEqual(['U'])

    const parsed = importIndividuals(source)
    expect(parsed).toHaveLength(1)
    expect(parsed[0].sex).toBe('U')

    const plan = buildImportPlan(parsed, [])
    expect(plan.members[0].sexGed).toBe('U')
    expect(plan.members[0].gender).toBe('other')

    const reexport = exportGedcom70({
      members: [member({ id: 'a', sexGed: plan.members[0].sexGed, gender: 'other', name: 'Anak /U/' })],
      relationships: [],
      exportedAt: EXPORTED_AT,
    }).gedcom
    expect(sexPayloads(reexport)).toEqual(['U'])
  })

  it('two members mixing sexGed and legacy: each INDI has exactly one SEX line', () => {
    const result = exportGedcom70({
      members: [
        member({ id: 'a', sexGed: 'U', gender: 'male' }),
        member({ id: 'b', gender: 'other' }),
      ],
      relationships: [],
      exportedAt: EXPORTED_AT,
    })
    expect(sexPayloads(result.gedcom)).toEqual(['U', 'X'])
    expect(result.stats.individuals).toBe(2)
  })
})
