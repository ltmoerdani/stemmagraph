// PEDI export wiring tests (v159-iv): famPedi on ExportGedcom70Input
// is written as a verbatim PEDI sub under FAMC on the INDI (not CHIL;
// per the GEDCOM 7 spec, PEDI only has the INDI-FAMC superstructure, CHIL only
// allows PHRASE). Input key: famXref F1 F2 etc. matches the pointer
// FAMC. Coverage: enum verbatim, phrase, byte-identity, keying per
// pointer, and parse resilience on import.

import { describe, expect, it } from 'vitest'
import { exportGedcom70 } from './exportGedcom70'
import { importFamilies } from './importFamilies'
import type {
  FamilyMemberRecord,
  MemberRelationship,
} from '../adapters/types'

const EXPORTED_AT = new Date('2026-09-25T00:00:00Z')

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
    maritalStatus: 'single',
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

/** Couple family a+b with child c (becomes F1, child c = I3). */
function familyOfChild(): {
  members: FamilyMemberRecord[]
  relationships: MemberRelationship[]
} {
  return {
    members: [
      member({ id: 'a' }),
      member({ id: 'b', gender: 'female' }),
      member({ id: 'c' }),
    ],
    relationships: [
      rel('r1', 'a', 'b', 'spouse'),
      rel('r2', 'a', 'c', 'parent'),
      rel('r3', 'b', 'c', 'parent'),
    ],
  }
}

/** Single-parent family d with the same child c (becomes F2). */
function singleParentFamily(): {
  members: FamilyMemberRecord[]
  relationships: MemberRelationship[]
} {
  return {
    members: [member({ id: 'd' }), member({ id: 'c' })],
    relationships: [rel('r4', 'd', 'c', 'parent')],
  }
}

function blockOf(gedcom: string, tag: string, xref: string): string[] {
  const lines = gedcom.split('\n')
  const start = lines.findIndex((l) => l === `0 @${xref}@ ${tag}`)
  if (start === -1) return []
  const end = lines.findIndex((l, i) => i > start && l.startsWith('0 '))
  return lines.slice(start, end === -1 ? lines.length : end)
}

function indiBlockOf(gedcom: string, xref: string): string[] {
  return blockOf(gedcom, 'INDI', xref)
}

describe('exportGedcom70 PEDI wiring (v159-iv)', () => {
  it('t1: PEDI BIRTH is written verbatim under FAMC on the child INDI', () => {
    const { gedcom } = exportGedcom70({
      ...familyOfChild(),
      exportedAt: EXPORTED_AT,
      famPedi: { 'F1:c': 'BIRTH' },
    })
    const indi = indiBlockOf(gedcom, 'I3')
    expect(indi).toContain('1 FAMC @F1@')
    expect(indi).toContain('2 PEDI BIRTH')
    // CHIL on the FAM carries no PEDI (spec: CHIL only allows PHRASE).
    const fam = blockOf(gedcom, 'FAM', 'F1')
    expect(fam.join('\n')).not.toMatch(/PEDI/)
  })

  it('t2: famPedi absent, empty, or with no matching key = byte-identical', () => {
    const base = exportGedcom70({
      ...familyOfChild(),
      exportedAt: EXPORTED_AT,
    }).gedcom
    const empty = exportGedcom70({
      ...familyOfChild(),
      exportedAt: EXPORTED_AT,
      famPedi: {},
    }).gedcom
    const noMatch = exportGedcom70({
      ...familyOfChild(),
      exportedAt: EXPORTED_AT,
      famPedi: { 'F9:zz': 'BIRTH' },
    }).gedcom
    expect(empty).toBe(base)
    expect(noMatch).toBe(base)
  })

  it('t3: a child in two families, different PEDI per FAMC pointer', () => {
    const { members: m1, relationships: r1 } = familyOfChild()
    const { relationships: r2 } = singleParentFamily()
    const { gedcom } = exportGedcom70({
      members: [...m1, member({ id: 'd' })],
      relationships: [...r1, ...r2],
      exportedAt: EXPORTED_AT,
      famPedi: { 'F1:c': 'BIRTH', 'F2:c': 'ADOPTED' },
    })
    const indi = indiBlockOf(gedcom, 'I3')
    const idxF1 = indi.findIndex((l) => l === '1 FAMC @F1@')
    expect(idxF1).toBeGreaterThan(-1)
    expect(indi[idxF1 + 1]).toBe('2 PEDI BIRTH')
    const idxF2 = indi.findIndex((l) => l === '1 FAMC @F2@')
    expect(idxF2).toBeGreaterThan(-1)
    expect(indi[idxF2 + 1]).toBe('2 PEDI ADOPTED')
  })

  it('t4: the FOSTER enum is written verbatim without normalization', () => {
    const { gedcom } = exportGedcom70({
      ...familyOfChild(),
      exportedAt: EXPORTED_AT,
      famPedi: { 'F1:c': 'FOSTER' },
    })
    expect(indiBlockOf(gedcom, 'I3')).toContain('2 PEDI FOSTER')
  })

  it('t5: an unknown value is written raw and verbatim, without sharpening', () => {
    const { gedcom } = exportGedcom70({
      ...familyOfChild(),
      exportedAt: EXPORTED_AT,
      famPedi: { 'F1:c': 'RADA' },
    })
    expect(indiBlockOf(gedcom, 'I3')).toContain('2 PEDI RADA')
  })

  it('t6: an empty payload emits nothing (byte-identical vs baseline)', () => {
    const base = exportGedcom70({
      ...familyOfChild(),
      exportedAt: EXPORTED_AT,
    }).gedcom
    const withEmpty = exportGedcom70({
      ...familyOfChild(),
      exportedAt: EXPORTED_AT,
      famPedi: { 'F1:c': '' },
    }).gedcom
    expect(withEmpty).toBe(base)
  })

  it('t7: a key owned by another member does not leak PEDI to another child', () => {
    const { gedcom } = exportGedcom70({
      ...familyOfChild(),
      exportedAt: EXPORTED_AT,
      famPedi: { 'F1:a': 'BIRTH' },
    })
    const indiC = indiBlockOf(gedcom, 'I3').join('\n')
    expect(indiC).toContain('1 FAMC @F1@')
    expect(indiC).not.toMatch(/PEDI/)
  })

  it('t8: single-parent family, PEDI written on the child FAMC', () => {
    const { gedcom } = exportGedcom70({
      ...singleParentFamily(),
      exportedAt: EXPORTED_AT,
      famPedi: { 'F1:c': 'SEALING' },
    })
    // Single parent: the d+c family becomes F1 (the only FAM).
    // Id sort: c = I1 (child, FAMC owner), d = I2 (parent, FAMS).
    expect(indiBlockOf(gedcom, 'I1')).toContain('2 PEDI SEALING')
    // The parent carries no PEDI (spec: PEDI only on INDI-FAMC).
    expect(indiBlockOf(gedcom, 'I2').join('\n')).not.toMatch(/PEDI/)
  })

  it('t9: famcStat composition unaffected, STAT then PEDI in order', () => {
    const { gedcom } = exportGedcom70({
      ...familyOfChild(),
      exportedAt: EXPORTED_AT,
      famcStat: { c: 'CHALLENGED' },
      famPedi: { 'F1:c': 'BIRTH' },
    })
    const indi = indiBlockOf(gedcom, 'I3')
    const idxF1 = indi.findIndex((l) => l === '1 FAMC @F1@')
    expect(indi[idxF1 + 1]).toBe('2 STAT CHALLENGED')
    expect(indi[idxF1 + 2]).toBe('2 PEDI BIRTH')
  })

  it('t10: exported GEDCOM still imports, the child is still read', () => {
    const { gedcom } = exportGedcom70({
      ...familyOfChild(),
      exportedAt: EXPORTED_AT,
      famPedi: { 'F1:c': 'ADOPTED' },
    })
    const fams = importFamilies(gedcom)
    expect(fams).toHaveLength(1)
    expect(fams[0].children).toContain('I3')
    // The FAM side of import does not read PEDI from CHIL (not a spec position);
    // consuming INDI-FAMC level PEDI is a separate import fix item.
    expect(fams[0].childLinks).toHaveLength(0)
  })
})
