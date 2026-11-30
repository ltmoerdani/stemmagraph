// BIRT PLAC wiring test (S1F4-C): exportGedcom70 calls placePayload
// for birthPlace, and an empty birthPlace means no PLAC line.
// Cases are deliberately minimal; lib sanitization is already tested in placePayload.test.ts.

import { describe, expect, it } from 'vitest'
import { exportGedcom70 } from './exportGedcom70'
import type { FamilyMemberRecord } from '../adapters/types'

const EXPORTED_AT = new Date('2026-09-13T00:00:00Z')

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

function exportOne(overrides: Partial<FamilyMemberRecord> = {}): string {
  const { gedcom } = exportGedcom70({
    members: [makeMember(overrides)],
    relationships: [],
    exportedAt: EXPORTED_AT,
  })
  return gedcom
}

describe('exportGedcom70 BIRT PLAC wiring', () => {
  it('trims surrounding whitespace from birthPlace', () => {
    expect(exportOne({ birthPlace: '  Surabaya  ' })).toContain('2 PLAC Surabaya')
  })

  it('omits PLAC line when birthPlace is empty string', () => {
    expect(exportOne({ birthPlace: '' })).not.toContain('2 PLAC')
  })

  it('collapses internal tabs to a single space', () => {
    expect(exportOne({ birthPlace: 'Surabaya\tJawa Timur' })).toContain(
      '2 PLAC Surabaya Jawa Timur',
    )
  })
})

describe('exportGedcom70 RESI PLAC wiring', () => {
  it('payloads currentLocation through placePayload', () => {
    const gedcom = exportOne({
      currentLocation: '  Yogyakarta\tDI Yogyakarta  ',
      email: 'budi@example.com',
      phone: '+628123456789',
    })
    expect(gedcom).toContain('2 PLAC Yogyakarta DI Yogyakarta')
    expect(gedcom).toContain('2 EMAIL budi@example.com')
    expect(gedcom).toContain('2 PHON +628123456789')
  })

  it('omits RESI PLAC line for blank currentLocation and keeps EMAIL and PHON', () => {
    const gedcom = exportOne({
      currentLocation: '   ',
      email: 'budi@example.com',
      phone: '+628123456789',
    })
    expect(gedcom).not.toContain('2 PLAC')
    expect(gedcom).toContain('2 EMAIL budi@example.com')
    expect(gedcom).toContain('2 PHON +628123456789')
  })

  it('strips control characters from currentLocation', () => {
    expect(
      exportOne({ currentLocation: '  Bandung\t\u0007Jawa Barat ' }),
    ).toContain('2 PLAC Bandung Jawa Barat')
  })
})
