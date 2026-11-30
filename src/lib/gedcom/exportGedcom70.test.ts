// Semantic unit test for the GEDCOM 7.0 export mapper (S-15 AC-4a).
//
// Focus: semantic invariants of exportGedcom70 output on small synthetic data:
// determinism, HEAD/TRLR shape, xref numbering, FAM assembly from spouse and
// parent relations, clean-mode redaction, and SEX and DEAT mapping.
// This deliberately does NOT repeat the official byte-round-trip fixture tests
// minimal70/same-sex-marriage/maximal70 already covered by the
// scripts/verify-gedcom70.mjs harness; here the mapper behaviour is seen from
// its output string.

import { describe, expect, it } from 'vitest'
import { version as appVersion } from '../../../package.json'
import { exportGedcom70 } from './exportGedcom70'
import type {
  FamilyMemberRecord,
  MemberRelationship,
} from '../adapters/types'

const EXPORTED_AT = new Date('2026-08-22T00:00:00Z')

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

function countMatches(text: string, pattern: RegExp): number {
  return (text.match(pattern) ?? []).length
}

function coupleWithChild() {
  const members = [
    member({ id: 'a', name: 'Ayah', gender: 'male' }),
    member({ id: 'b', name: 'Ibu', gender: 'female' }),
    member({ id: 'c', name: 'Anak', generation: 2 }),
  ]
  // Both parents are recorded as parent edges: this is the mapper's condition
  // for placing the child in the couple FAM (the two form a married couple).
  const relationships = [
    rel('r1', 'a', 'b', 'spouse'),
    rel('r2', 'a', 'c', 'parent'),
    rel('r3', 'b', 'c', 'parent'),
  ]
  return { members, relationships }
}

describe('exportGedcom70: invariant semantik', () => {
  it('deterministic: identical input and identical exportedAt yield identical bytes', () => {
    const { members, relationships } = coupleWithChild()
    const first = exportGedcom70({ members, relationships, exportedAt: EXPORTED_AT })
    const second = exportGedcom70({ members, relationships, exportedAt: EXPORTED_AT })
    expect(first.gedcom).toBe(second.gedcom)
  })

  it('HEAD carries product identity, version 7.0, and export date; closed by TRLR with no BOM', () => {
    const { members, relationships } = coupleWithChild()
    const { gedcom } = exportGedcom70({ members, relationships, exportedAt: EXPORTED_AT })
    expect(gedcom.charCodeAt(0)).not.toBe(0xfeff)
    expect(gedcom).toContain('0 HEAD')
    expect(gedcom).toContain('1 SOUR Stemmagraph')
    expect(gedcom).toContain(`2 VERS ${appVersion}`)
    expect(gedcom).toContain('1 GEDC')
    expect(gedcom).toContain('2 VERS 7.0')
    expect(gedcom).toContain('1 DATE 22 AUG 2026')
    expect(gedcom.trimEnd().endsWith('0 TRLR')).toBe(true)
  })

  it('INDI xrefs are numbered by member id order and stats count individuals and families', () => {
    const { members, relationships } = coupleWithChild()
    const { gedcom, stats } = exportGedcom70({ members, relationships, exportedAt: EXPORTED_AT })
    expect(gedcom).toContain('0 @I1@ INDI')
    expect(gedcom).toContain('0 @I2@ INDI')
    expect(gedcom).toContain('0 @I3@ INDI')
    expect(countMatches(gedcom, /0 @I\d+@ INDI/g)).toBe(3)
    expect(stats.individuals).toBe(3)
    expect(countMatches(gedcom, /0 @F\d+@ FAM/g)).toBe(1)
    expect(stats.families).toBe(1)
  })

  it('the child of a married couple enters as CHIL in one shared FAM', () => {
    const { members, relationships } = coupleWithChild()
    const { gedcom } = exportGedcom70({ members, relationships, exportedAt: EXPORTED_AT })
    expect(countMatches(gedcom, /1 CHIL @I3@/g)).toBe(1)
    expect(countMatches(gedcom, /1 FAMS @F1@/g)).toBe(2)
    expect(countMatches(gedcom, /1 FAMC @F1@/g)).toBe(1)
  })

  it('a child with only one recorded parent is not placed in the parents couple FAM', () => {
    const members = [
      member({ id: 'a', name: 'Ayah', gender: 'male' }),
      member({ id: 'b', name: 'Ibu', gender: 'female' }),
      member({ id: 'c', name: 'Anak', generation: 2 }),
    ]
    // a and b are partners, but only a is recorded as a parent of c.
    // The mapper must not invent a second parent: c goes into a single-parent
    // FAM owned by a, not into the couple FAM of a and b.
    const relationships = [
      rel('r1', 'a', 'b', 'spouse'),
      rel('r2', 'a', 'c', 'parent'),
    ]
    const { gedcom, stats } = exportGedcom70({ members, relationships, exportedAt: EXPORTED_AT })
    expect(stats.families).toBe(2)
    expect(countMatches(gedcom, /1 CHIL @I3@/g)).toBe(1)
    expect(countMatches(gedcom, /1 FAMC @F2@/g)).toBe(1)
  })

  it('two parents not recorded as partners yield two single-parent FAMs holding the same child', () => {
    const members = [
      member({ id: 'a', name: 'Ortu Satu' }),
      member({ id: 'b', name: 'Ortu Dua', gender: 'female' }),
      member({ id: 'c', name: 'Anak', generation: 2 }),
    ]
    const relationships = [
      rel('r1', 'a', 'c', 'parent'),
      rel('r2', 'b', 'c', 'parent'),
    ]
    const { gedcom, stats } = exportGedcom70({ members, relationships, exportedAt: EXPORTED_AT })
    expect(stats.families).toBe(2)
    expect(countMatches(gedcom, /1 CHIL @I3@/g)).toBe(2)
  })

  it('a relation pointing at an unknown id is ignored and forms no new FAM', () => {
    const members = [member({ id: 'a', name: 'Sendiri' })]
    const relationships = [
      rel('r1', 'a', 'ghost', 'spouse'),
      rel('r2', 'ghost', 'a', 'parent'),
    ]
    const { gedcom, stats } = exportGedcom70({ members, relationships, exportedAt: EXPORTED_AT })
    expect(stats.families).toBe(0)
    expect(countMatches(gedcom, /0 @F\d+@ FAM/g)).toBe(0)
  })

  it('clean mode redacts living members without a shared flag: NAME replaced, BIRT dropped, topology intact', () => {
    const { members, relationships } = coupleWithChild()
    const full = exportGedcom70({
      members, relationships, exportedAt: EXPORTED_AT, privacyMode: 'full',
    })
    const clean = exportGedcom70({
      members, relationships, exportedAt: EXPORTED_AT, privacyMode: 'clean',
    })
    // All three are living without privacyStatus: all redacted in clean mode.
    expect(clean.gedcom).toContain('1 NAME [Living]')
    expect(clean.gedcom).not.toContain('1 NAME Anak')
    expect(clean.gedcom).not.toContain('2 DATE 1 JAN 1990')
    // FAM topology is unchanged by redaction.
    expect(countMatches(clean.gedcom, /0 @F\d+@ FAM/g)).toBe(
      countMatches(full.gedcom, /0 @F\d+@ FAM/g),
    )
    expect(countMatches(clean.gedcom, /1 CHIL @\w+@/g)).toBe(
      countMatches(full.gedcom, /1 CHIL @\w+@/g),
    )
    expect(clean.stats.families).toBe(full.stats.families)
    // Full mode still contains the original name.
    expect(full.gedcom).toContain('1 NAME Anak')
    expect(full.gedcom).not.toContain('[Living]')
  })

  it('death: a recorded date writes DEAT DATE, no date writes DEAT Y', () => {
    const members = [
      member({ id: 'a', name: 'Punya Tanggal', isAlive: false, deathDate: '5 MAR 2020' }),
      member({ id: 'b', name: 'Tanpa Tanggal', isAlive: false }),
    ]
    const { gedcom } = exportGedcom70({ members, relationships: [], exportedAt: EXPORTED_AT })
    expect(gedcom).toContain('1 DEAT')
    expect(gedcom).toContain('2 DATE 5 MAR 2020')
    expect(gedcom).toContain('1 DEAT Y')
  })

  it('SEX mapping: male M, female F, other X', () => {
    const members = [
      member({ id: 'a', name: 'Laki', gender: 'male' }),
      member({ id: 'b', name: 'Perempuan', gender: 'female' }),
      member({ id: 'c', name: 'Lainnya', gender: 'other' }),
    ]
    const { gedcom } = exportGedcom70({ members, relationships: [], exportedAt: EXPORTED_AT })
    expect(gedcom).toContain('1 SEX M')
    expect(gedcom).toContain('1 SEX F')
    expect(gedcom).toContain('1 SEX X')
  })

  it('non-http(s) photoUrl is skipped and counted in stats.skippedPhotos', () => {
    const members = [
      member({ id: 'a', name: 'Blob', photoUrl: 'blob:http://localhost/abc' }),
    ]
    const { gedcom, stats } = exportGedcom70({ members, relationships: [], exportedAt: EXPORTED_AT })
    expect(stats.skippedPhotos).toBe(1)
    expect(gedcom).not.toContain('OBJE')
  })

  it('a couple with divorced status yields MARR Y and DIV Y in one FAM', () => {
    const members = [
      member({ id: 'a', name: 'Mantan Satu', maritalStatus: 'divorced' }),
      member({ id: 'b', name: 'Mantan Dua', gender: 'female', maritalStatus: 'divorced' }),
    ]
    const relationships = [rel('r1', 'a', 'b', 'spouse')]
    const { gedcom } = exportGedcom70({ members, relationships, exportedAt: EXPORTED_AT })
    expect(countMatches(gedcom, /1 MARR Y/g)).toBe(1)
    expect(countMatches(gedcom, /1 DIV Y/g)).toBe(1)
  })

  it('S1F4-A: birthDate prefixed with ABT/BEF/AFT is exported as a GEDCOM 7 DateValue', () => {
    const members = [
      member({ id: 'a', name: 'Lahir Kira', birthDate: 'ABT 1945' }),
      member({ id: 'b', name: 'Lahir Sebelum', gender: 'female', birthDate: 'BEF MAR 1900' }),
      member({ id: 'c', name: 'Lahir Sesudah', gender: 'other', birthDate: 'AFT 12 JAN 1900' }),
    ]
    const { gedcom } = exportGedcom70({ members, relationships: [], exportedAt: EXPORTED_AT })
    expect(gedcom).toContain('2 DATE ABT 1945')
    expect(gedcom).toContain('2 DATE BEF MAR 1900')
    expect(gedcom).toContain('2 DATE AFT 12 JAN 1900')
  })

  it('S1F4-A: a BET..AND range birthDate is exported intact with both sides preserved', () => {
    const members = [
      member({ id: 'a', name: 'Lahir Rentang', birthDate: 'BET 1900 AND 1910' }),
      member({ id: 'b', name: 'Lahir Rentang Campur', gender: 'female', birthDate: 'BET 12 MAR 1945 AND JUN 1950' }),
    ]
    const { gedcom } = exportGedcom70({ members, relationships: [], exportedAt: EXPORTED_AT })
    expect(gedcom).toContain('2 DATE BET 1900 AND 1910')
    expect(gedcom).toContain('2 DATE BET 12 MAR 1945 AND JUN 1950')
  })

  it('S1F4-A: a loose-precision prefixed deathDate is normalized too, DEAT Y is not written', () => {
    const members = [
      member({ id: 'a', name: 'Wafat Kira', isAlive: false, deathDate: 'ABT 3 JUN 2001' }),
    ]
    const { gedcom } = exportGedcom70({ members, relationships: [], exportedAt: EXPORTED_AT })
    expect(gedcom).toContain('1 DEAT')
    expect(gedcom).toContain('2 DATE ABT 3 JUN 2001')
    expect(gedcom).not.toContain('1 DEAT Y')
  })

  it('S1F4-A: an ISO 8601 birthDate is exported with GEDCOM month names', () => {
    const members = [
      member({ id: 'a', name: 'Iso', birthDate: '1945-03-12' }),
    ]
    const { gedcom } = exportGedcom70({ members, relationships: [], exportedAt: EXPORTED_AT })
    expect(gedcom).toContain('2 DATE 12 MAR 1945')
  })

  it('S1F4-A: an unparseable date string is still written verbatim (raw fallback)', () => {
    const members = [
      member({ id: 'a', name: 'Kira Kira', birthDate: 'kira-kira 1945', isAlive: false, deathDate: 'sekitar tahun 2000' }),
    ]
    const { gedcom } = exportGedcom70({ members, relationships: [], exportedAt: EXPORTED_AT })
    expect(gedcom).toContain('2 DATE kira-kira 1945')
    expect(gedcom).toContain('2 DATE sekitar tahun 2000')
  })
})

  it('RESN PRIVACY only in full mode for living members with private consent (v128-ii-c)', () => {
    const base = {
      treeId: 'tree-1',
      birthDate: '1 JAN 1990',
      gender: 'male' as const,
      isAlive: true,
      generation: 1,
      maritalStatus: 'single' as const,
    }
    const mk = (id: string, privacyStatus: 'shared' | 'private' | undefined) =>
      member({ id, name: `Orang ${id}`, privacyStatus, ...base })
    const rels = [
      rel('r1', 'p', 'q', 'spouse'),
    ]

    // Full mode + living + private: exactly one RESN PRIVACY on that INDI.
    const fullPrivate = exportGedcom70({
      members: [mk('p', 'private'), mk('q', 'shared')],
      relationships: rels,
      exportedAt: EXPORTED_AT,
      privacyMode: 'full',
    })
    expect(countMatches(fullPrivate.gedcom, /1 RESN PRIVACY/g)).toBe(1)

    // Full mode + shared: no RESN (explicit consent, no restriction).
    const fullShared = exportGedcom70({
      members: [mk('p', 'shared'), mk('q', 'shared')],
      relationships: rels,
      exportedAt: EXPORTED_AT,
      privacyMode: 'full',
    })
    expect(fullShared.gedcom).not.toContain('1 RESN')

    // Full mode + empty consent: no RESN (the byte-exact fixture stays safe).
    const fullNoStatus = exportGedcom70({
      members: [mk('p', undefined), mk('q', undefined)],
      relationships: rels,
      exportedAt: EXPORTED_AT,
      privacyMode: 'full',
    })
    expect(fullNoStatus.gedcom).not.toContain('1 RESN')

    // Clean mode + private: no RESN (the member is redacted instead).
    const cleanPrivate = exportGedcom70({
      members: [mk('p', 'private'), mk('q', 'shared')],
      relationships: rels,
      exportedAt: EXPORTED_AT,
      privacyMode: 'clean',
    })
    expect(cleanPrivate.gedcom).not.toContain('1 RESN')

    // Deceased (deathDate present, isAlive false) + private in full mode: no RESN.
    const deceased = member({
      ...base,
      id: 'd', name: 'Almarhum', privacyStatus: 'private',
      isAlive: false, deathDate: '2 FEB 2001', birthDate: '1 JAN 1930',
    })
    const fullDeceased = exportGedcom70({
      members: [deceased],
      relationships: [],
      exportedAt: EXPORTED_AT,
      privacyMode: 'full',
    })
    expect(fullDeceased.gedcom).not.toContain('1 RESN')
  })
