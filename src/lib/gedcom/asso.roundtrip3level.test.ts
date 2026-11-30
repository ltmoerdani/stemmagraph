// AC5 v468 test: ASSO round-trip across three different superstructure
// levels (event level under BIRT, INDI record level, FAM record level) plus
// the case of ASSO without ROLE. The intent and the list of superstructures
// follow evidence wake-361 (wake-361 addendum, ASSO page
// https://gedcom.io/terms/v7/ASSO.html): a valid ASSO attaches to an event,
// to a record-INDI, and to a record-FAM.
//
// Design decision (verified against the v465/v466 code before writing the
// assertions, not assumed): the importIndividuals + exportGedcom70 path
// currently supports only two-way ASSO at the INDI record level. The
// importer only reads ASSO on direct children of the INDI record
// (associationsOf), and the exporter only writes ASSO under INDI
// (addAssociations). So the event-level and FAM-level cases below document
// the actual behaviour: ASSO in those positions does not round-trip (quiet,
// no throw), and the assertions keep that model boundary visible. The INDI
// record-level case tests full fidelity of target pointer + ROLE + PHRASE.
//
// ASSO without ROLE case: the importer skips with an honest log (not a
// throw, matching the intent of fragment .ac5-a.txt), the exporter skips
// silently; the re-import result only carries associations that have ROLE.
// The importIndividuals logger is an optional callback, so this path stays
// silent with respect to the console.

import { describe, expect, it } from 'vitest'
import { importIndividuals } from './importIndividuals'
import { exportGedcom70 } from './exportGedcom70'
import { resolveAssoRole } from './assoRole'
import type { FamilyMemberRecord } from '../adapters/types'

const HEAD = ['0 HEAD', '1 GEDC', '2 VERS 7.0']
const EXPORTED_AT = new Date('2026-10-26T00:00:00Z')

function gedcomOf(lines: string[]): string {
  return [...HEAD, ...lines].join('\n')
}

function makeMember(
  overrides: Partial<FamilyMemberRecord> = {},
): FamilyMemberRecord {
  return {
    id: 'm1',
    treeId: 'tree-1',
    name: 'Budi Santoso',
    birthDate: '1 JAN 1970',
    gender: 'male',
    isAlive: true,
    generation: 1,
    maritalStatus: 'single',
    ...overrides,
  }
}

describe('v468 AC5 ASSO round-trip across three superstructure levels', () => {
  it('case a: ASSO under a BIRT event (1 BIRT + 2 ASSO) does not round-trip, the two-way path is record level only', () => {
    const doc = gedcomOf([
      '0 @I1@ INDI',
      '1 NAME Budi /Santoso/',
      '1 BIRT',
      '2 DATE 1 JAN 1970',
      '2 ASSO @I2@',
      '3 ROLE WITN',
      '2 ASSO @I3@',
      '3 ROLE FRIEND',
      '0 @I2@ INDI',
      '1 NAME Siti /Aminah/',
      '0 @I3@ INDI',
      '1 NAME Andi /Pratama/',
    ])
    expect(doc).toContain('2 ASSO @I2@')
    const first = importIndividuals(doc)
    expect(first).toHaveLength(3)
    // Actual v466 behaviour: associationsOf only scans direct children of
    // the INDI record, so ASSO under BIRT never reaches the model.
    expect(first[0].associations).toBeUndefined()
    const res = exportGedcom70({
      members: [
        makeMember({ id: 'm1', name: first[0].name }),
        makeMember({ id: 'm2', name: 'Siti Aminah', gender: 'female' }),
        makeMember({ id: 'm3', name: 'Andi Pratama' }),
      ],
      relationships: [],
      exportedAt: EXPORTED_AT,
    })
    // Exporter v466 does not accept event-level ASSO, so the output has no ASSO.
    expect(res.gedcom).not.toContain('ASSO')
    const second = importIndividuals(res.gedcom)
    expect(second).toHaveLength(3)
    expect(second[0].associations).toBeUndefined()
  })

  it('case b: INDI record-level ASSO survives the trip intact, target pointer and ROLE equal the original payload', () => {
    const doc = gedcomOf([
      '0 @I1@ INDI',
      '1 NAME Budi /Santoso/',
      '1 ASSO @I2@',
      '2 ROLE WITN',
      '1 ASSO @I3@',
      '2 ROLE MULTIPLE',
      '3 PHRASE twin brother',
      '1 ASSO @VOID@',
      '2 ROLE OTHER',
      '3 PHRASE Mr Stockdale',
      '0 @I2@ INDI',
      '1 NAME Siti /Aminah/',
      '0 @I3@ INDI',
      '1 NAME Andi /Pratama/',
    ])
    const first = importIndividuals(doc)
    expect(first).toHaveLength(3)
    const awal = first[0].associations
    expect(awal).toHaveLength(3)
    expect(awal![0]).toMatchObject({ xref: 'I2', role: 'WITN' })
    expect(awal![1]).toMatchObject({ xref: 'I3', role: 'MULTIPLE', phrase: 'twin brother' })
    expect(awal![2]).toMatchObject({ xref: null, role: 'OTHER', phrase: 'Mr Stockdale' })
    expect(awal![0].roleResolved.known).toBe(true)
    expect(resolveAssoRole('WITN').value).toBe('WITN')

    const res = exportGedcom70({
      members: [
        makeMember({ id: 'm1', name: first[0].name, associations: awal }),
        makeMember({ id: 'm2', name: 'Siti Aminah', gender: 'female' }),
        makeMember({ id: 'm3', name: 'Andi Pratama' }),
      ],
      relationships: [],
      exportedAt: EXPORTED_AT,
    })
    const lines = res.gedcom.split('\n')
    expect(lines.filter((l) => l === '1 ASSO @I2@')).toHaveLength(1)
    expect(lines).toContain('2 ROLE WITN')
    expect(lines).toContain('1 ASSO @I3@')
    expect(lines).toContain('2 ROLE MULTIPLE')
    expect(lines).toContain('3 PHRASE twin brother')
    expect(lines).toContain('1 ASSO @VOID@')
    expect(lines).toContain('2 ROLE OTHER')
    expect(lines).toContain('3 PHRASE Mr Stockdale')

    const second = importIndividuals(res.gedcom)
    expect(second).toHaveLength(3)
    // Equal to the original payload: target xref pointer + ROLE (+ PHRASE) intact.
    expect(second[0].associations).toEqual(awal)
    expect(second[1].associations).toBeUndefined()
  })

  it('case c: ASSO directly on a FAM record does not round-trip, the FAM is rebuilt without ASSO', () => {
    const doc = gedcomOf([
      '0 @I1@ INDI',
      '1 NAME Budi /Santoso/',
      '0 @I2@ INDI',
      '1 NAME Siti /Aminah/',
      '1 SEX F',
      '0 @I3@ INDI',
      '1 NAME Andi /Pratama/',
      '0 @F1@ FAM',
      '1 HUSB @I1@',
      '1 WIFE @I2@',
      '1 ASSO @I3@',
      '2 ROLE FRIEND',
    ])
    const first = importIndividuals(doc)
    expect(first).toHaveLength(3)
    // The importer ignores FAM records entirely, so FAM ASSO never reaches the model.
    for (const indi of first) {
      expect(indi.associations).toBeUndefined()
    }
    const res = exportGedcom70({
      members: [
        makeMember({ id: 'm1', name: first[0].name }),
        makeMember({ id: 'm2', name: 'Siti Aminah', gender: 'female' }),
        makeMember({ id: 'm3', name: 'Andi Pratama' }),
      ],
      relationships: [
        { id: 'r1', treeId: 'tree-1', memberId: 'm1', relatedId: 'm2', type: 'spouse' },
      ],
      exportedAt: EXPORTED_AT,
    })
    // The FAM is still rebuilt from relationships, yet without ASSO.
    expect(res.stats.families).toBe(1)
    expect(res.gedcom).toContain('1 HUSB @I1@')
    expect(res.gedcom).toContain('1 WIFE @I2@')
    expect(res.gedcom).not.toContain('ASSO')
    const second = importIndividuals(res.gedcom)
    expect(second).toHaveLength(3)
    for (const indi of second) {
      expect(indi.associations).toBeUndefined()
    }
  })

  it('case d: ASSO without ROLE is skipped with a log on import, not rewritten on export, and re-imports clean', () => {
    const doc = gedcomOf([
      '0 @I1@ INDI',
      '1 NAME Budi /Santoso/',
      '1 ASSO @I2@',
      '2 ROLE WITN',
      '1 ASSO @I3@',
      '0 @I2@ INDI',
      '1 NAME Siti /Aminah/',
      '0 @I3@ INDI',
      '1 NAME Andi /Pratama/',
    ])
    const logs: string[] = []
    const first = importIndividuals(doc, (m) => logs.push(m))
    // No throw: all three INDI records are still read in full.
    expect(first).toHaveLength(3)
    // Only associations that carry ROLE are captured.
    expect(first[0].associations).toHaveLength(1)
    expect(first[0].associations![0]).toMatchObject({ xref: 'I2', role: 'WITN' })
    expect(logs.join(' ')).toContain('ASSO without ROLE skipped')

    const res = exportGedcom70({
      members: [
        makeMember({ id: 'm1', name: first[0].name, associations: first[0].associations }),
        makeMember({ id: 'm2', name: 'Siti Aminah', gender: 'female' }),
        makeMember({ id: 'm3', name: 'Andi Pratama' }),
      ],
      relationships: [],
      exportedAt: EXPORTED_AT,
    })
    const assoLines = res.gedcom.split('\n').filter((l) => l.includes('ASSO'))
    expect(assoLines).toEqual(['1 ASSO @I2@'])

    const second = importIndividuals(res.gedcom)
    expect(second).toHaveLength(3)
    expect(second[0].associations).toHaveLength(1)
    expect(second[0].associations![0]).toMatchObject({ xref: 'I2', role: 'WITN' })
  })
})
