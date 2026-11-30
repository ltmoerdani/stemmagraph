import { describe, expect, it } from 'vitest'
import {
  KINSHIP_ALIASES_REGIONAL,
  resolveAlias,
} from './kinship-aliases'

describe('kinship-aliases kalimbubu singalo perbibin Karo (v237-i, marriage depth 1, FOUR SOURCES)', () => {
  it('resolve key compound canonical kalimbubu singalo perbibin', () => {    const r = resolveAlias('kalimbubu singalo perbibin', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('pernikahan')
    expect(r?.depth).toBe(1)
  })

  it('perbibin bare not match outside compound (negative homonym)', () => {
    expect(resolveAlias('perbibin', 'Karo')).toBeNull()
  })

  it('singalo perbibin without kalimbubu not match (compound required complete)', () => {
    expect(resolveAlias('singalo perbibin', 'Karo')).toBeNull()
  })

  it('kalimbubu perbibin without singalo not match', () => {
    expect(resolveAlias('kalimbubu perbibin', 'Karo')).toBeNull()
  })

  it('kalimbubu singalo ulu emas remains separate entry, not an alias perbibin', () => {
    const r = resolveAlias('kalimbubu singalo ulu emas', 'Karo')
    expect(r).not.toBeNull()
    expect(
      KINSHIP_ALIASES_REGIONAL.Karo['kalimbubu singalo ulu emas'],
    ).not.toBe(KINSHIP_ALIASES_REGIONAL.Karo['kalimbubu singalo perbibin'])
  })

  it('non-regression: singalo bere-bere and singalo perkempun remains resolve old entry depth 2', () => {
    const r1 = resolveAlias('kalimbubu singalo bere-bere', 'Karo')
    expect(r1).not.toBeNull()
    expect(r1?.kind).toBe('pernikahan')
    expect(r1?.depth).toBe(2)
    const r2 = resolveAlias('kalimbubu singalo perkempun', 'Karo')
    expect(r2).not.toBeNull()
    expect(r2?.kind).toBe('pernikahan')
    expect(r2?.depth).toBe(2)
  })

  it('guard alphabetical position: perbibin insertion between bere-bere and perkempun', () => {
    const sorted = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo).sort()
    const i = sorted.indexOf('kalimbubu singalo perbibin')
    expect(sorted[i - 1]).toBe('kalimbubu singalo bere-bere')
    expect(sorted[i + 1]).toBe('kalimbubu singalo perkempun')
  })

  it('guard: object Karo up exactly 33 becomes 34 keys, without duplicates', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo)
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys.length).toBe(36) // v239-i bump 35 jadi 36 (alias perkembaren); v238-i bump 34 jadi 35 (alias kalimbubu singalo perninin); v237-i bump 33 jadi 34 (alias kalimbubu singalo perbibin); v236-i bump 32 jadi 33 (singalo ulu emas); v235-i bump 31 jadi 32 (anak beru menteri); v234-i bump 30 jadi 31 (puang ni puang)
  })
})
