// Unit tests for the export privacy gate (S-15 AC-4b).
//
// Three groups of invariants:
// 1. Safe default: an unknown (or empty) privacyStatus on a living member
//    falls to the 'redact' decision, not 'full'.
// 2. Conservative in deciding living: incomplete data (alive flag but a death
//    date present, or not alive with no death date) counts as living so it is
//    damped, not leaked.
// 3. The gate does not touch topology: the numbers report consistently, and on
//    the GEDCOM mapper clean mode has the same FAM/CHIL counts as full mode
//    (redaction only replaces the INDI payload and does not widen or shrink the
//    family structure).

import { describe, expect, it } from 'vitest'
import {
  buildExportPrivacyReport,
  evaluateMemberPrivacy,
  isLiving,
  type ExportPrivacyMember,
} from './exportPrivacyGate'
import { exportGedcom70 } from '../gedcom/exportGedcom70'
import type {
  FamilyMemberRecord,
  MemberRelationship,
} from '../adapters/types'

describe('evaluateMemberPrivacy: safe default', () => {
  it('a living member without privacyStatus (not recorded) is redacted', () => {
    const living: ExportPrivacyMember = { isAlive: true }
    expect(evaluateMemberPrivacy(living)).toBe('redact')
  })

  it('an unknown privacyStatus is treated like private and cannot widen the export', () => {
    // Simulates corrupt data from the storage layer: a value outside the union.
    const malformed = {
      isAlive: true,
      privacyStatus: 'public-yakin',
    } as unknown as ExportPrivacyMember
    expect(evaluateMemberPrivacy(malformed)).toBe('redact')
  })

  it('living with the shared flag is exported in full, the private flag is redacted', () => {
    expect(evaluateMemberPrivacy({ isAlive: true, privacyStatus: 'shared' })).toBe('full')
    expect(evaluateMemberPrivacy({ isAlive: true, privacyStatus: 'private' })).toBe('redact')
  })

  it('a deceased member is always exported in full regardless of the flag', () => {
    expect(
      evaluateMemberPrivacy({ isAlive: false, deathDate: '5 MAR 2020', privacyStatus: 'private' }),
    ).toBe('full')
    expect(
      evaluateMemberPrivacy({ isAlive: false, deathDate: '5 MAR 2020' }),
    ).toBe('full')
  })
})

describe('isLiving: conservative with incomplete data', () => {
  it('the alive flag still counts as living even with a leftover death date', () => {
    expect(isLiving({ isAlive: true, deathDate: '5 MAR 2020' })).toBe(true)
  })

  it('not alive without a death date counts as living (safe direction: redact)', () => {
    expect(isLiving({ isAlive: false, deathDate: undefined })).toBe(true)
  })

  it('not alive with a death date counts as deceased', () => {
    expect(isLiving({ isAlive: false, deathDate: '5 MAR 2020' })).toBe(false)
  })
})

describe('buildExportPrivacyReport: consistent totals', () => {
  it('the total always equals the sum of the three categories', () => {
    const members: ExportPrivacyMember[] = [
      { isAlive: false, deathDate: '1 JAN 2001' },
      { isAlive: true, privacyStatus: 'shared' },
      { isAlive: true },
      { isAlive: true, privacyStatus: 'private' },
      { isAlive: true, privacyStatus: 'shared' },
    ]
    const report = buildExportPrivacyReport(members)
    expect(report.total).toBe(5)
    expect(report.deceased).toBe(1)
    expect(report.livingFull).toBe(2)
    expect(report.livingRedacted).toBe(2)
    expect(report.livingFull + report.livingRedacted + report.deceased).toBe(report.total)
  })
})

describe('the privacy gate does not change FAM topology', () => {
  function sampleTree(): {
    members: FamilyMemberRecord[]
    relationships: MemberRelationship[]
  } {
    const base = {
      treeId: 'tree-1',
      birthDate: '1 JAN 1990',
      gender: 'male' as const,
      generation: 1,
      maritalStatus: 'single' as const,
    }
    const members: FamilyMemberRecord[] = [
      { ...base, id: 'a', name: 'Kakek', isAlive: false, deathDate: '1 JAN 2020' },
      { ...base, id: 'b', name: 'Ayah', isAlive: true },
      { ...base, id: 'c', name: 'Ibu', isAlive: true, gender: 'female' },
      { ...base, id: 'd', name: 'Cucu', isAlive: true, generation: 2 },
    ]
    const relationships: MemberRelationship[] = [
      { id: 'r1', treeId: 'tree-1', memberId: 'b', relatedId: 'c', type: 'spouse' },
      { id: 'r2', treeId: 'tree-1', memberId: 'b', relatedId: 'd', type: 'parent' },
    ]
    return { members, relationships }
  }

  it('clean mode keeps the same FAM, CHIL, FAMS, and FAMC counts as full mode', () => {
    const { members, relationships } = sampleTree()
    const exportedAt = new Date('2026-08-22T00:00:00Z')
    const full = exportGedcom70({ members, relationships, exportedAt, privacyMode: 'full' })
    const clean = exportGedcom70({ members, relationships, exportedAt, privacyMode: 'clean' })
    const famCount = (s: string) => (s.match(/0 @F\d+@ FAM/g) ?? []).length
    const childCount = (s: string) => (s.match(/1 CHIL @I\d+@/g) ?? []).length
    const famsCount = (s: string) => (s.match(/1 FAMS @F\d+@/g) ?? []).length
    const famcCount = (s: string) => (s.match(/1 FAMC @F\d+@/g) ?? []).length
    expect(famCount(clean.gedcom)).toBe(famCount(full.gedcom))
    expect(childCount(clean.gedcom)).toBe(childCount(full.gedcom))
    expect(famsCount(clean.gedcom)).toBe(famsCount(full.gedcom))
    expect(famcCount(clean.gedcom)).toBe(famcCount(full.gedcom))
    expect(clean.stats.families).toBe(full.stats.families)
    expect(clean.stats.individuals).toBe(full.stats.individuals)
  })
})
