// RESN export wiring test (v135): memberResn on ExportGedcom70Input
// is connected to resolveExportResn (resn-export-filter). Coverage:
// byte identity without memberResn, CONFIDENTIAL writes no RESN tag
// at all, PRIVACY/LOCKED pass normalized, event precedence
// over the record, old behaviour when input is nil, comma multi-values, and
// coverage of the exportGedzip path.

import { describe, expect, it } from 'vitest'
import { unzipSync } from 'fflate'
import { exportGedcom70 } from './exportGedcom70'
import { exportGedzip, GEDZIP_ENTRY_NAME } from './exportGedzip'
import type {
  FamilyMemberRecord,
  MemberRelationship,
} from '../adapters/types'

const EXPORTED_AT = new Date('2026-09-21T00:00:00Z')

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

function solo(members: FamilyMemberRecord[]): {
  members: FamilyMemberRecord[]
  relationships: MemberRelationship[]
} {
  return { members, relationships: [] }
}

function resnLines(gedcom: string): string[] {
  return gedcom
    .split('\n')
    .filter((line) => line.includes('RESN'))
}

// Living member with 'private' consent: the RESN PRIVACY record path
// in full mode (v128-ii-c).
function privateLiving(id = 'm1'): FamilyMemberRecord {
  return member({ id, privacyStatus: 'private' })
}

describe('exportGedcom70 RESN wiring (v135)', () => {
  it('t1: without memberResn the output is byte-identical for omit vs undefined', () => {
    const input = solo([privateLiving()])
    const a = exportGedcom70({
      ...input,
      privacyMode: 'full',
      exportedAt: EXPORTED_AT,
    }).gedcom
    const b = exportGedcom70({
      ...input,
      privacyMode: 'full',
      exportedAt: EXPORTED_AT,
      memberResn: undefined,
    }).gedcom
    expect(b).toBe(a)
    // The existing record path still writes PRIVACY.
    expect(resnLines(a)).toEqual(['1 RESN PRIVACY'])
  })

  it('t2: CONFIDENTIAL is dropped entirely, no empty RESN tag', () => {
    const gedcom = exportGedcom70({
      members: [privateLiving()],
      relationships: [],
      privacyMode: 'full',
      exportedAt: EXPORTED_AT,
      memberResn: { m1: 'CONFIDENTIAL' },
    }).gedcom
    // Event CONFIDENTIAL overrides record PRIVACY then is dropped
    // by the filter: the RESN structure disappears entirely (notes/303).
    expect(resnLines(gedcom)).toEqual([])
    expect(gedcom).not.toContain('RESN')
  })

  it('t3: PRIVACY from memberResn passes through normalized', () => {
    const gedcom = exportGedcom70({
      members: [member({ id: 'm1' })],
      relationships: [],
      privacyMode: 'full',
      exportedAt: EXPORTED_AT,
      memberResn: { m1: 'privacy' },
    }).gedcom
    expect(resnLines(gedcom)).toEqual(['1 RESN PRIVACY'])
  })

  it('t4: LOCKED from memberResn passes through normalized', () => {
    const gedcom = exportGedcom70({
      members: [member({ id: 'm1' })],
      relationships: [],
      privacyMode: 'full',
      exportedAt: EXPORTED_AT,
      memberResn: { m1: 'locked' },
    }).gedcom
    expect(resnLines(gedcom)).toEqual(['1 RESN LOCKED'])
  })

  it('t5: event precedence over record RESN', () => {
    const base = {
      members: [privateLiving()],
      relationships: [],
      privacyMode: 'full' as const,
      exportedAt: EXPORTED_AT,
    }
    // The event LOCKED wins: the PRIVACY record is not written.
    const locked = exportGedcom70({
      ...base,
      memberResn: { m1: 'LOCKED' },
    }).gedcom
    expect(resnLines(locked)).toEqual(['1 RESN LOCKED'])
    // The event CONFIDENTIAL wins and is then dropped: no RESN.
    const confident = exportGedcom70({
      ...base,
      memberResn: { m1: 'CONFIDENTIAL' },
    }).gedcom
    expect(resnLines(confident)).toEqual([])
  })

  it('t6: empty memberResn preserves the old behaviour', () => {
    const full = exportGedcom70({
      members: [
        member({ id: 'm1' }),
        member({ id: 'm2', privacyStatus: 'shared' }),
      ],
      relationships: [],
      privacyMode: 'full',
      exportedAt: EXPORTED_AT,
      memberResn: {},
    }).gedcom
    // No private status and no memberResn: no RESN.
    expect(resnLines(full)).toEqual([])
    // Clean mode never writes a record RESN.
    const clean = exportGedcom70({
      members: [privateLiving()],
      relationships: [],
      privacyMode: 'clean',
      exportedAt: EXPORTED_AT,
    }).gedcom
    expect(resnLines(clean)).toEqual([])
  })

  it('t7: comma multi-values and arrays are normalized, deduped, ordered', () => {
    const base = {
      members: [member({ id: 'm1' })],
      relationships: [],
      privacyMode: 'full' as const,
      exportedAt: EXPORTED_AT,
    }
    const comma = exportGedcom70({
      ...base,
      memberResn: { m1: 'LOCKED, PRIVACY, LOCKED' },
    }).gedcom
    expect(resnLines(comma)).toEqual(['1 RESN LOCKED, PRIVACY'])
    const arr = exportGedcom70({
      ...base,
      memberResn: { m1: ['LOCKED', 'locked'] },
    }).gedcom
    expect(resnLines(arr)).toEqual(['1 RESN LOCKED'])
  })

  it('t8: exportGedzip forwards memberResn into the archive', () => {
    const result = exportGedzip({
      members: [privateLiving()],
      relationships: [],
      privacyMode: 'full',
      exportedAt: EXPORTED_AT,
      memberResn: { m1: 'LOCKED' },
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const files = unzipSync(result.zip)
    const text = new TextDecoder().decode(files[GEDZIP_ENTRY_NAME])
    expect(resnLines(text)).toEqual(['1 RESN LOCKED'])
  })

  it('t9: memberResn for an unknown id has no effect', () => {
    const gedcom = exportGedcom70({
      members: [member({ id: 'm1' })],
      relationships: [],
      privacyMode: 'full',
      exportedAt: EXPORTED_AT,
      memberResn: { m9: 'LOCKED' },
    }).gedcom
    expect(resnLines(gedcom)).toEqual([])
  })
})
