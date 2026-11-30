// mapGender unit test (S1F2-B): canonical values, abbreviation and Indonesian
// variants, case/whitespace, and the unbiased guarantee (empty, null,
// undefined, unknown always 'unknown', never male/female).

import { describe, expect, it } from 'vitest'
import { mapGender } from './mapGender'

describe('mapGender - canonical values', () => {
  it('accepts male and female as-is', () => {
    expect(mapGender('male')).toBe('male')
    expect(mapGender('female')).toBe('female')
  })

  it('case-insensitive: MALE, Female, FeMaLe', () => {
    expect(mapGender('MALE')).toBe('male')
    expect(mapGender('Female')).toBe('female')
    expect(mapGender('FeMaLe')).toBe('female')
  })

  it('trims surrounding spaces before mapping', () => {
    expect(mapGender('  male ')).toBe('male')
    expect(mapGender('\tfemale\n')).toBe('female')
  })
})

describe('mapGender - variants and abbreviations', () => {
  it('the M and F abbreviations in any capitalization', () => {
    expect(mapGender('M')).toBe('male')
    expect(mapGender('m')).toBe('male')
    expect(mapGender('F')).toBe('female')
    expect(mapGender('f')).toBe('female')
  })

  it('English variants: man, boy, woman, girl', () => {
    expect(mapGender('man')).toBe('male')
    expect(mapGender('boy')).toBe('male')
    expect(mapGender('woman')).toBe('female')
    expect(mapGender('girl')).toBe('female')
  })

  it('Indonesian variants: laki-laki, lelaki, pria, laki laki', () => {
    expect(mapGender('laki-laki')).toBe('male')
    expect(mapGender('Laki-Laki')).toBe('male')
    expect(mapGender('lelaki')).toBe('male')
    expect(mapGender('pria')).toBe('male')
    expect(mapGender('laki laki')).toBe('male')
  })

  it('Indonesian variants: perempuan, wanita, cewek', () => {
    expect(mapGender('perempuan')).toBe('female')
    expect(mapGender('Wanita')).toBe('female')
    expect(mapGender('cewek')).toBe('female')
  })

  it('collapses double internal spaces: "laki   laki"', () => {
    expect(mapGender('laki   laki')).toBe('male')
  })
})

describe('mapGender - unbiased', () => {
  it('an unknown value returns unknown, never falling back to male/female', () => {
    expect(mapGender('helicopter')).toBe('unknown')
    expect(mapGender('X')).toBe('unknown')
    expect(mapGender('laki-lakix')).toBe('unknown')
  })

  it('an empty string and whitespace only return unknown', () => {
    expect(mapGender('')).toBe('unknown')
    expect(mapGender('   ')).toBe('unknown')
  })

  it('null and undefined return unknown', () => {
    expect(mapGender(null)).toBe('unknown')
    expect(mapGender(undefined)).toBe('unknown')
  })
})
