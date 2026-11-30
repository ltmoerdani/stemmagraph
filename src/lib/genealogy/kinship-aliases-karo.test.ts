import { describe, expect, it } from 'vitest'

import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'

describe('alias Karo (v185-i)', () => {
  it('agi resolve to sibling depth 1 region Karo', () => {
    const e = resolveAlias('agi')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('sibling')
    expect(e?.depth).toBe(1)
    expect(e?.region).toBe('Karo')
  })

  it('Agi normalized case-insensitive', () => {
    const e = resolveAlias('Agi')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('sibling')
    expect(e?.depth).toBe(1)
    expect(e?.region).toBe('Karo')
  })

  it('turang resolve to sibling depth 1 region Karo', () => {
    const e = resolveAlias('turang')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('sibling')
    expect(e?.depth).toBe(1)
    expect(e?.region).toBe('Karo')
  })

  it(' Turang with space ter-trim', () => {
    const e = resolveAlias(' Turang ')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('sibling')
    expect(e?.region).toBe('Karo')
  })

  it('negative old dibalik v222-i: kalimbubu now registered kind marriage Karo', () => {
    const e = resolveAlias('kalimbubu', 'Karo')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('pernikahan')
    expect(e?.depth).toBe(1)
  })

  it('negative: aguni none, homonym Wiktionary not an alias registered', () => {
    expect(resolveAlias('aguni')).toBeNull()
  })

  it('negative: empty string and space none', () => {
    expect(resolveAlias('')).toBeNull()
    expect(resolveAlias('   ')).toBeNull()
  })

  it('aliasKinds contains agi and turang sorted', () => {
    const kinds = aliasKinds()
    expect(kinds).toContain('agi')
    expect(kinds).toContain('turang')
    expect(kinds.indexOf('agi')).toBeLessThan(kinds.indexOf('turang'))
    const sorted = [...kinds].sort()
    expect(kinds).toEqual(sorted)
  })

  it('determinism: two address term result identical deep equal', () => {
    const a = resolveAlias('turang')
    const b = resolveAlias('turang')
    expect(a).toEqual(b)
  })

  it('negative: kaka is not also registered as entry Karo, area Karo: 2 basis v185-i, +2 sembuyak senina v186-i = 4, +1 nande v187-i = 5, +4 bapa mama mami permen v188-i = 9', () => {
    const kaka = resolveAlias('kaka')
 if (kaka !== null) {
      expect(kaka.region).not.toBe('Karo')
    }
    const karo = Object.entries(KINSHIP_ALIASES).filter(
      ([, e]) => e.region === 'Karo',
    )
    expect(karo.length).toBe(9)
    expect(karo.map(([k]) => k).sort()).toEqual(['agi', 'bapa', 'mama', 'mami', 'nande', 'permen', 'sembuyak', 'senina', 'turang'])
  })

  it('structure entry agi exactly 4 field kind depth region note', () => {
    const e = resolveAlias('agi')
    expect(e).not.toBeNull()
    expect(Object.keys(e as object).sort()).toEqual(['depth', 'kind', 'note', 'region'])
    expect(e?.note).toContain('Wiktionary btx')
  })

  it('structure entry turang exactly 4 field kind depth region note', () => {
    const e = resolveAlias('turang')
    expect(e).not.toBeNull()
    expect(Object.keys(e as object).sort()).toEqual(['depth', 'kind', 'note', 'region'])
    expect(e?.note).toContain('Kamus Bahasa Karo-Indonesia 2001')
  })
})
