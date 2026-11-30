// SURN marga export wiring tests (v252-vii): the marga field on
// FamilyMemberRecord is written as a single SURN substructure under
// the INDI NAME struct (GEDCOM 7: SURN is valid as a NAME substructure,
// cardinality {0:M}). The value is written verbatim without normalization;
// the NAME string stays as-is. A member without a marga does not write
// an empty SURN, so output stays byte-identical to the old behaviour.
// Clean mode redacts living members so SURN is not written either
// (a marga can identify a person); full mode and legacy default
// still writes SURN when a marga exists. The small fixture is defined in
// here; existing round-trip fixtures are untouched.

import { describe, expect, it } from 'vitest'
import { exportGedcom70 } from './exportGedcom70'
import { importIndividuals } from './importIndividuals'
import type {
  FamilyMemberRecord,
  MemberRelationship,
} from '../adapters/types'

const EXPORTED_AT = new Date('2026-10-08T00:00:00Z')

function member(
  partial: Partial<FamilyMemberRecord> & Pick<FamilyMemberRecord, 'id'>,
): FamilyMemberRecord {
  return {
    treeId: 'tree-1',
    name: `Nama ${partial.id}`,
    birthDate: '1 JAN 1990',
    gender: 'male',
    isAlive: true,
    generation: 1,
    maritalStatus: 'married',
    ...partial,
  }
}

function rel(
  id: string,
  memberId: string,
  relatedId: string,
  type: MemberRelationship['type'],
): MemberRelationship {
  return { id, treeId: 'tree-1', memberId, relatedId, type }
}

/** Couples a+b (I1+I2, F1) so each INDI carries an xref @In@. */
function couple(
  margaA?: string,
  margaB?: string,
): {
  members: FamilyMemberRecord[]
  relationships: MemberRelationship[]
} {
  return {
    members: [
      member({ id: 'a', marga: margaA }),
      member({ id: 'b', gender: 'female', marga: margaB }),
    ],
    relationships: [rel('r1', 'a', 'b', 'spouse')],
  }
}

function indiBlockOf(gedcom: string, xref: string): string[] {
  const lines = gedcom.split('\n')
  const start = lines.findIndex((l) => l === `0 @${xref}@ INDI`)
  if (start === -1) return []
  const end = lines.findIndex((l, i) => i > start && l.startsWith('0 '))
  return lines.slice(start, end === -1 ? lines.length : end)
}

function exportCouple(
  margaA?: string,
  margaB?: string,
  privacyMode?: 'clean' | 'full',
): string {
  return exportGedcom70({
    ...couple(margaA, margaB),
    exportedAt: EXPORTED_AT,
    ...(privacyMode === undefined ? {} : { privacyMode }),
  }).gedcom
}

describe('exportGedcom70 SURN marga export (v252-vii)', () => {
  it('t1: a member with a marga writes exactly one verbatim SURN under NAME', () => {
    const gedcom = exportCouple('Galingging', 'Sigalingging')
    const i1 = indiBlockOf(gedcom, 'I1')
    expect(i1).toContain('1 NAME Nama a')
    expect(i1.filter((l) => l === '2 SURN Galingging')).toHaveLength(1)
    const i2 = indiBlockOf(gedcom, 'I2')
    expect(i2.filter((l) => l === '2 SURN Sigalingging')).toHaveLength(1)
  })

  it('t2: SURN sits right below NAME, after NICK when present', () => {
    const gedcom = exportGedcom70({
      members: [
        member({ id: 'a', marga: 'Galingging' }),
        member({ id: 'b', gender: 'female', nickname: 'B', marga: 'Sigalingging' }),
      ],
      relationships: [rel('r1', 'a', 'b', 'spouse')],
      exportedAt: EXPORTED_AT,
    }).gedcom
    const i1 = indiBlockOf(gedcom, 'I1')
    expect(i1.indexOf('1 NAME Nama a')).toBeGreaterThanOrEqual(0)
    expect(i1.indexOf('2 SURN Galingging')).toBe(
      i1.indexOf('1 NAME Nama a') + 1,
    )
    const i2 = indiBlockOf(gedcom, 'I2')
    expect(i2.indexOf('2 SURN Sigalingging')).toBe(
      i2.indexOf('2 NICK B') + 1,
    )
  })

  it('t3: member without marga emits no SURN, undefined and empty string byte-identical', () => {
    const absent = exportCouple()
    const blank = exportCouple('', '')
    expect(absent).not.toMatch(/SURN/)
    expect(blank).toBe(absent)
  })

  it('t4: mix of members with and without marga, SURN only on the relevant INDI', () => {
    const gedcom = exportCouple('Galingging', undefined)
    expect(indiBlockOf(gedcom, 'I1')).toContain('2 SURN Galingging')
    expect(indiBlockOf(gedcom, 'I2').join('\n')).not.toMatch(/SURN/)
  })

  it('t5: clean mode redacted member has no SURN, NAME becomes [Living]', () => {
    const gedcom = exportCouple('Galingging', 'Sigalingging', 'clean')
    const i1 = indiBlockOf(gedcom, 'I1')
    expect(i1).toContain('1 NAME [Living]')
    expect(i1.join('\n')).not.toMatch(/SURN/)
    expect(indiBlockOf(gedcom, 'I2').join('\n')).not.toMatch(/SURN/)
  })

  it('t6: full mode still writes SURN for a living member with a marga', () => {
    const gedcom = exportCouple('Galingging', 'Sigalingging', 'full')
    expect(indiBlockOf(gedcom, 'I1')).toContain('2 SURN Galingging')
    expect(indiBlockOf(gedcom, 'I2')).toContain('2 SURN Sigalingging')
  })

  it('t7: legacy default (privacyMode absent) writes SURN, identical to full mode', () => {
    const legacy = exportCouple('Galingging', 'Sigalingging')
    const full = exportCouple('Galingging', 'Sigalingging', 'full')
    expect(legacy).toBe(full)
    expect(legacy).toMatch(/2 SURN Galingging/)
  })

  it('t8: marga verbatim without normalization, including hyphenated and multi-word variants', () => {
    const gedcom = exportCouple('Perangin-angin', 'Sembiring Tek Tek')
    expect(indiBlockOf(gedcom, 'I1')).toContain('2 SURN Perangin-angin')
    expect(indiBlockOf(gedcom, 'I2')).toContain('2 SURN Sembiring Tek Tek')
    expect(gedcom).not.toMatch(/Perangin angin SURN|SURN PeranginAngin/)
  })

  it('t9: a small export then import round trip does not corrupt or duplicate the marga', () => {
    const gedcom = exportCouple('Galingging', 'Sigalingging')
    const individuals = importIndividuals(gedcom)
    expect(individuals).toHaveLength(2)
    expect(individuals[0]?.xref).toBe('I1')
    expect(individuals[0]?.name).toBe('Nama a')
    expect(individuals[1]?.name).toBe('Nama b')
    // The marga does not leak into the NAME payload (not duplicated),
    // the import path is unchanged: the structure is read intact.
    for (const individual of individuals) {
      // ImportedIndividual.name is optional in the parser contract; here it is required
      // to be filled (already proven by the two assertions above), so it is narrowed.
      const name = individual.name
      if (name === undefined) throw new Error('NAME must be present in the import result')
      expect(name).not.toContain('Galingging')
      expect(name).not.toContain('Sigalingging')
      expect((name.match(/SURN/g) ?? []).length).toBe(0)
    }
    expect(individuals[0]?.sex).toBe('M')
    expect(individuals[1]?.sex).toBe('F')
  })
})
