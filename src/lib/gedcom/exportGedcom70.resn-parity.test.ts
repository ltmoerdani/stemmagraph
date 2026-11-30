// exportPrivacyParity flag test (v135-ii): RESN PRIVACY is also stripped
// from export output when the flag is active. Coverage: byte identity when the flag
// is false or absent (merged v135 behaviour intact), dropping PRIVACY and
// CONFIDENTIAL when the flag is true, LOCKED still passes, multi-value combinations
// values, and flag propagation through the exportGedzip path.

import { describe, expect, it } from 'vitest'
import { unzipSync } from 'fflate'
import { exportGedcom70 } from './exportGedcom70'
import { exportGedzip, GEDZIP_ENTRY_NAME } from './exportGedzip'
import type { FamilyMemberRecord } from '../adapters/types'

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

describe('exportGedcom70 privacy parity flag (v135-ii)', () => {
  it('t1: absent flag and false flag produce identical bytes', () => {
    const input = {
      members: [privateLiving()],
      relationships: [],
      privacyMode: 'full' as const,
      exportedAt: EXPORTED_AT,
    }
    const absent = exportGedcom70(input).gedcom
    const explicitFalse = exportGedcom70({
      ...input,
      exportPrivacyParity: false,
    }).gedcom
    expect(explicitFalse).toBe(absent)
  })

  it('t2: flag false is byte-identical to merged behaviour (PRIVACY written)', () => {
    const input = {
      members: [privateLiving()],
      relationships: [],
      privacyMode: 'full' as const,
      exportedAt: EXPORTED_AT,
    }
    const baseline = exportGedcom70(input).gedcom
    const flagged = exportGedcom70({
      ...input,
      exportPrivacyParity: false,
      memberResn: { m1: 'LOCKED, PRIVACY' },
    }).gedcom
    const unflagged = exportGedcom70({
      ...input,
      memberResn: { m1: 'LOCKED, PRIVACY' },
    }).gedcom
    // Without the active flag, the result matches merged behaviour exactly:
    // multi-values are written normally, the PRIVACY record passes the filter.
    expect(flagged).toBe(unflagged)
    expect(resnLines(baseline)).toEqual(['1 RESN PRIVACY'])
    expect(resnLines(flagged)).toEqual(['1 RESN LOCKED, PRIVACY'])
  })

  it('t3: flag true strips record RESN PRIVACY completely', () => {
    const gedcom = exportGedcom70({
      members: [privateLiving()],
      relationships: [],
      privacyMode: 'full',
      exportedAt: EXPORTED_AT,
      exportPrivacyParity: true,
    }).gedcom
    expect(resnLines(gedcom)).toEqual([])
    expect(gedcom).not.toContain('RESN')
  })

  it('t4: flag true drops PRIVACY from memberResn (event level)', () => {
    const gedcom = exportGedcom70({
      members: [member({ id: 'm1' })],
      relationships: [],
      privacyMode: 'full',
      exportedAt: EXPORTED_AT,
      exportPrivacyParity: true,
      memberResn: { m1: 'privacy' },
    }).gedcom
    expect(resnLines(gedcom)).toEqual([])
    expect(gedcom).not.toContain('RESN')
  })

  it('t5: flag true with CONFIDENTIAL still yields no RESN tag', () => {
    const gedcom = exportGedcom70({
      members: [privateLiving()],
      relationships: [],
      privacyMode: 'full',
      exportedAt: EXPORTED_AT,
      exportPrivacyParity: true,
      memberResn: { m1: 'CONFIDENTIAL' },
    }).gedcom
    // CONFIDENTIAL is always dropped by the filter regardless of the flag value.
    expect(resnLines(gedcom)).toEqual([])
    expect(gedcom).not.toContain('RESN')
  })

  it('t6: flag true still writes LOCKED', () => {
    const gedcom = exportGedcom70({
      members: [member({ id: 'm1' })],
      relationships: [],
      privacyMode: 'full',
      exportedAt: EXPORTED_AT,
      exportPrivacyParity: true,
      memberResn: { m1: 'locked' },
    }).gedcom
    expect(resnLines(gedcom)).toEqual(['1 RESN LOCKED'])
  })

  it('t7: flag true on multi-values leaves only LOCKED', () => {
    const gedcom = exportGedcom70({
      members: [privateLiving()],
      relationships: [],
      privacyMode: 'full',
      exportedAt: EXPORTED_AT,
      exportPrivacyParity: true,
      memberResn: { m1: 'LOCKED, PRIVACY' },
    }).gedcom
    expect(resnLines(gedcom)).toEqual(['1 RESN LOCKED'])
  })

  it('t8: exportGedzip forwards the flag into the archive contents', () => {
    const result = exportGedzip({
      members: [privateLiving()],
      relationships: [],
      privacyMode: 'full',
      exportedAt: EXPORTED_AT,
      exportPrivacyParity: true,
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const files = unzipSync(result.zip)
    const text = new TextDecoder().decode(files[GEDZIP_ENTRY_NAME])
    expect(resnLines(text)).toEqual([])
    // Comparison: without the flag, the same archive contains RESN PRIVACY.
    const unflagged = exportGedzip({
      members: [privateLiving()],
      relationships: [],
      privacyMode: 'full',
      exportedAt: EXPORTED_AT,
    })
    expect(unflagged.ok).toBe(true)
    if (!unflagged.ok) return
    const files2 = unzipSync(unflagged.zip)
    const text2 = new TextDecoder().decode(files2[GEDZIP_ENTRY_NAME])
    expect(resnLines(text2)).toEqual(['1 RESN PRIVACY'])
  })
})
