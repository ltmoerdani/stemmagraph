import { describe, it, expect } from 'vitest'
import { Gender, DEFAULT_GENDER, normalizeGender, toGedcomSex, resolveSexGed } from './gender'

describe('Gender default', () => {
  it('DEFAULT_GENDER is U (unknown)', () => {
    expect(DEFAULT_GENDER).toBe('U')
  })
})

describe('normalizeGender: full mapping', () => {
  it('male and m become M', () => {
    expect(normalizeGender('male')).toBe('M')
    expect(normalizeGender('M')).toBe('M')
    expect(normalizeGender(' Male ')).toBe('M')
  })

  it('female and f become F', () => {
    expect(normalizeGender('female')).toBe('F')
    expect(normalizeGender('F')).toBe('F')
    expect(normalizeGender(' Female ')).toBe('F')
  })

  it('other, x, nonbinary, non-binary become X', () => {
    expect(normalizeGender('other')).toBe('X')
    expect(normalizeGender('x')).toBe('X')
    expect(normalizeGender('nonbinary')).toBe('X')
    expect(normalizeGender('non-binary')).toBe('X')
  })

  it('null, undefined, empty, and foreign text fall to the default U', () => {
    expect(normalizeGender(null)).toBe('U')
    expect(normalizeGender(undefined)).toBe('U')
    expect(normalizeGender('')).toBe('U')
    expect(normalizeGender('tidak dikenal')).toBe('U')
  })
})

describe('toGedcomSex: enumset SEX GEDCOM 7', () => {
  it('identity for the four valid values M, F, X, U', () => {
    const values: Gender[] = ['M', 'F', 'X', 'U']
    for (const value of values) {
      expect(toGedcomSex(value)).toBe(value)
    }
  })
})

describe('resolveSexGed: prefer verbatim, fallback gender (v262)', () => {
  it('a valid sexGed U is used verbatim even when gender says otherwise', () => {
    expect(resolveSexGed('U', 'male')).toBe('U')
  })

  it('a valid sexGed X is used verbatim', () => {
    expect(resolveSexGed('X', 'male')).toBe('X')
  })

  it('valid sexGed M and F are used verbatim', () => {
    expect(resolveSexGed('M', 'female')).toBe('M')
    expect(resolveSexGed('F', 'male')).toBe('F')
  })

  it("a foreign sexGed 'zzz' falls back to gender", () => {
    expect(resolveSexGed('zzz', 'male')).toBe('M')
    expect(resolveSexGed('zzz', 'other')).toBe('X')
  })

  it('null and undefined fall back to gender', () => {
    expect(resolveSexGed(null, 'other')).toBe('X')
    expect(resolveSexGed(undefined, 'female')).toBe('F')
  })

  it('gender fallback male yields M and a null fallback yields U', () => {
    expect(resolveSexGed(null, 'male')).toBe('M')
    expect(resolveSexGed(undefined, null)).toBe('U')
    expect(resolveSexGed('', undefined)).toBe('U')
  })

  it('case-sensitive: lowercase u is not in the enumset, falls back', () => {
    expect(resolveSexGed('u', 'male')).toBe('M')
    expect(resolveSexGed('m', 'other')).toBe('X')
  })
})
