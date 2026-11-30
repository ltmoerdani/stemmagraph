import { describe, expect, it } from 'vitest'
import { roundTrip } from './genealogical-date'
import {
  birthDateToJson,
  deathDateToJson,
  mapLegacyGender,
  migrateMemberDates,
} from './migration-map'

describe('mapLegacyGender', () => {
  it('maps male to M', () => {
    expect(mapLegacyGender('male')).toBe('M')
  })

  it('maps FEMALE to F case-insensitively', () => {
    expect(mapLegacyGender('FEMALE')).toBe('F')
  })

  it('maps other to X', () => {
    expect(mapLegacyGender('other')).toBe('X')
  })

  it('accepts the abbreviations m and f', () => {
    expect(mapLegacyGender('m')).toBe('M')
    expect(mapLegacyGender('f')).toBe('F')
  })

  it('maps unknown input to U', () => {
    expect(mapLegacyGender('misterius')).toBe('U')
  })

  it('maps null and non-string to U', () => {
    expect(mapLegacyGender(null)).toBe('U')
    expect(mapLegacyGender(42)).toBe('U')
  })
})

describe('birthDateToJson', () => {
  it('parses a single year to exact', () => {
    expect(birthDateToJson('1920')).toEqual({ modifier: 'exact', year: 1920, quality: null })
  })

  it('parses ABT 1850 to about', () => {
    expect(birthDateToJson('ABT 1850')).toEqual({ modifier: 'about', year: 1850, quality: null })
  })

  it('parses FROM 1900 TO 1910 to a from-to period', () => {
    expect(birthDateToJson('FROM 1900 TO 1910')).toEqual({
      modifier: 'from',
      year: 1900,
      year2: 1910,
      quality: null,
    })
  })

  it('roundTrip FROM-TO yields an equivalent structure', () => {
    const pertama = birthDateToJson('FROM 1900 TO 1910')
    const kedua = roundTrip('FROM 1900 TO 1910')
    expect(pertama).toEqual(kedua)
  })

  it('stores the whole phrase when parsing fails, with no year', () => {
    expect(birthDateToJson('sometime in June')).toEqual({
      modifier: 'exact',
      phrase: 'sometime in June',
      quality: null,
    })
  })

  it('returns null for empty and non-string input', () => {
    expect(birthDateToJson(null)).toBeNull()
    expect(birthDateToJson('')).toBeNull()
    expect(birthDateToJson(1900)).toBeNull()
  })
})

describe('deathDateToJson', () => {
  it('parses BEFORE 1950 to to', () => {
    expect(deathDateToJson('BEFORE 1950')).toEqual({ modifier: 'to', year: 1950, quality: null })
  })

  it('stores the death phrase in the structure', () => {
    const hasil = deathDateToJson('died in the winter')
    expect(hasil?.phrase).toBe('died in the winter')
    expect(hasil?.modifier).toBe('exact')
  })
})

describe('migrateMemberDates dedup safety', () => {
  it('two persons with different ids yield mutually independent results', () => {
    const a = migrateMemberDates({ id: 'p1', birthDate: 'ABT 1850', deathDate: '1901' })
    const b = migrateMemberDates({ id: 'p2', birthDate: 'FROM 1900 TO 1910', deathDate: null })

    expect(a.id).toBe('p1')
    expect(b.id).toBe('p2')
    expect(a.birthDateGed?.year).toBe(1850)
    expect(b.birthDateGed?.year).toBe(1900)
    expect(b.birthDateGed?.year2).toBe(1910)
    expect(a.deathDateGed?.year).toBe(1901)
    expect(b.deathDateGed).toBeNull()
  })

  it('results across persons do not share object references', () => {
    const a = migrateMemberDates({ id: 'p1', birthDate: 'ABT 1850' })
    const b = migrateMemberDates({ id: 'p2', birthDate: 'ABT 1850' })

    expect(a.birthDateGed).not.toBe(b.birthDateGed)
  })
})
