// PHRASE DATE GEDCOM 7 round-trip unit test (v465 unit C2).
//
// v7 canonical shape: a date phrase is the PHRASE substructure under DATE
// (the DATE payload may be empty), not an inline payload. Application storage
// convention: the phrase text is bridged to the inline INT form (v459b convention)
// so the raw exporter path preserves the content verbatim.
// Spec source: https://gedcom.io/terms/v7/type-Date.html

import { describe, expect, it } from 'vitest'
import { importIndividuals } from './importIndividuals'
import { exportGedcom70 } from './exportGedcom70'
import type { FamilyMemberRecord } from '../adapters/types'

const HEAD = ['0 HEAD', '1 GEDC', '2 VERS 7.0']
const EXPORTED_AT = new Date('2026-10-26T00:00:00Z')

function gedcomOf(lines: string[]): string {
  return [...HEAD, ...lines].join('\n')
}

describe('v465-C2 phrase DATE', () => {
  it('import of an empty DATE payload + PHRASE sub yields the convention INT', () => {
    const doc = gedcomOf([
      '0 @I1@ INDI',
      '1 NAME Phrase /Kasis/',
      '1 BIRT',
      '2 DATE',
      '3 PHRASE sekitar waktu pindah desa',
    ])
    const result = importIndividuals(doc)
    const stored = result[0].birthDate as { originalDateString: string }
    expect(stored.originalDateString).toBe('INT sekitar waktu pindah desa')
  })

  it('inline DATE INT import still works (regression)', () => {
    const doc = gedcomOf([
      '0 @I1@ INDI',
      '1 NAME Inline /Kasis/',
      '1 BIRT',
      '2 DATE INT musim tanam 1949',
    ])
    const result = importIndividuals(doc)
    const stored = result[0].birthDate as { originalDateString: string }
    expect(stored.originalDateString).toBe('INT musim tanam 1949')
  })

  it('round-trip import, export, import: the phrase content stays intact', () => {
    const doc = gedcomOf([
      '0 @I1@ INDI',
      '1 NAME Phrase /Kasis/',
      '1 BIRT',
      '2 DATE',
      '3 PHRASE sekitar waktu pindah desa',
    ])
    const imported = importIndividuals(doc)
    const stored = imported[0].birthDate as { originalDateString: string }
    // ImportedIndividual.name is optional in the parser contract; member
    // records require a string, so narrow it first (fail hard when missing).
    const importedName = imported[0].name
    if (importedName === undefined) throw new Error('imported NAME must be filled')
    const m: FamilyMemberRecord = {
      id: 'm1',
      treeId: 'tree-1',
      name: importedName,
      birthDate: stored.originalDateString,
      gender: 'male',
      isAlive: true,
      generation: 1,
      maritalStatus: 'single',
    }
    const gedcom = exportGedcom70({
      members: [m],
      relationships: [],
      exportedAt: EXPORTED_AT,
    }).gedcom
    expect(gedcom).toContain('2 DATE INT sekitar waktu pindah desa')
    const second = importIndividuals(gedcom)
    const stored2 = second[0].birthDate as { originalDateString: string }
    expect(stored2.originalDateString).toBe('INT sekitar waktu pindah desa')
  })
})
