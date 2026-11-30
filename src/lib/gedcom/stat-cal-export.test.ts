// Unit test for STAT FAMC and DATE calendar wiring on GEDCOM 7 export
// (GOAL v125 sub-phase C). Focus: STAT enum and raw extTag presence on the wire,
// calendar tags and PHRASE kept intact without
// conversion, FROM-TO and BET-AND stay two different semantics, and NO
// output change when the input carries neither famcStat nor a calendar.

import { describe, expect, it } from 'vitest'
import { exportGedcom70 } from './exportGedcom70'
import type {
  FamilyMemberRecord,
  MemberRelationship,
} from '../adapters/types'

const EXPORTED_AT = new Date('2026-09-20T00:00:00Z')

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

function coupleWithChild() {
  const members = [
    member({ id: 'a', name: 'Ayah', gender: 'male' }),
    member({ id: 'b', name: 'Ibu', gender: 'female' }),
    member({ id: 'c', name: 'Anak', generation: 2 }),
  ]
  const relationships = [
    rel('r1', 'a', 'b', 'spouse'),
    rel('r2', 'a', 'c', 'parent'),
    rel('r3', 'b', 'c', 'parent'),
  ]
  return { members, relationships }
}

function findLine(text: string, needle: string): string | undefined {
  return text.split('\n').find((l) => l.includes(needle))
}

describe('stat-cal export wiring (v125-ii-c)', () => {
  it('writes a PROVEN STAT enum as-is on the wire under FAMC', () => {
    const { members, relationships } = coupleWithChild()
    const { gedcom } = exportGedcom70({
      members,
      relationships,
      exportedAt: EXPORTED_AT,
      famcStat: { c: 'PROVEN' },
    })
    expect(findLine(gedcom, '2 STAT PROVEN')).toBeDefined()
  })

  it('writes a raw extTag STAT intact without normalization', () => {
    const { members, relationships } = coupleWithChild()
    const { gedcom } = exportGedcom70({
      members,
      relationships,
      exportedAt: EXPORTED_AT,
      famcStat: { c: '_CUSTOM_thing' },
    })
    expect(findLine(gedcom, '2 STAT _CUSTOM_thing')).toBeDefined()
  })

  it('writes a calendar DATE intact without conversion', () => {
    const { members, relationships } = coupleWithChild()
    const withCal = members.map((m) =>
      m.id === 'c' ? { ...m, birthDate: '@#DGREGORIAN@ 15 APR 1900' } : m,
    )
    const { gedcom } = exportGedcom70({
      members: withCal,
      relationships,
      exportedAt: EXPORTED_AT,
    })
    const dateLine = findLine(gedcom, '@#DGREGORIAN@ 15 APR 1900')
    expect(dateLine).toBeDefined()
    expect(dateLine?.includes('DATE')).toBe(true)
  })

  it('writes an intact PHRASE in the DATE payload', () => {
    const { members, relationships } = coupleWithChild()
    const withPhrase = members.map((m) =>
      m.id === 'c'
        ? { ...m, birthDate: 'ABT 14 MAR 1731/32 (PHRASE: Old Style)' }
        : m,
    )
    const { gedcom } = exportGedcom70({
      members: withPhrase,
      relationships,
      exportedAt: EXPORTED_AT,
    })
    const dateLine = findLine(gedcom, 'Old Style')
    expect(dateLine).toBeDefined()
    expect(dateLine?.includes('DATE')).toBe(true)
  })

  it('FROM-TO comes out intact and BET-AND stays BET..AND, not swapped', () => {
    const { members, relationships } = coupleWithChild()
    const withFrom = members.map((m) =>
      m.id === 'c' ? { ...m, birthDate: 'FROM 1900 TO 1910' } : m,
    )
    const { gedcom: gedcomFrom } = exportGedcom70({
      members: withFrom,
      relationships,
      exportedAt: EXPORTED_AT,
    })
    expect(findLine(gedcomFrom, 'FROM 1900 TO 1910')).toBeDefined()

    const withBet = members.map((m) =>
      m.id === 'c' ? { ...m, birthDate: 'BET 1900 AND 1910' } : m,
    )
    const { gedcom: gedcomBet } = exportGedcom70({
      members: withBet,
      relationships,
      exportedAt: EXPORTED_AT,
    })
    const betLine = findLine(gedcomBet, 'BET 1900 AND 1910')
    expect(betLine).toBeDefined()
    expect(betLine?.includes('DATE')).toBe(true)
    expect(findLine(gedcomBet, 'FROM 1900 TO 1910')).toBeUndefined()
  })

  it('output identical to baseline when the input has no famcStat and no calendar', () => {
    const { members, relationships } = coupleWithChild()
    const base = exportGedcom70({
      members,
      relationships,
      exportedAt: EXPORTED_AT,
    })
    const withExplicitEmpty = exportGedcom70({
      members,
      relationships,
      exportedAt: EXPORTED_AT,
      famcStat: {},
    })
    expect(withExplicitEmpty.gedcom).toBe(base.gedcom)
  })

  it('without famcStat no STAT is written (regression)', () => {
    const { members, relationships } = coupleWithChild()
    const { gedcom } = exportGedcom70({
      members,
      relationships,
      exportedAt: EXPORTED_AT,
    })
    expect(gedcom.includes('STAT ')).toBe(false)
  })
})