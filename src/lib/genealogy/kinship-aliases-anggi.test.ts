import { describe, expect, it } from 'vitest'
import { resolveAlias, KINSHIP_ALIASES, KINSHIP_ALIASES_REGIONAL } from './kinship-aliases'
import { expectNoteContains, regionalEntry, regionalNote } from './__tests__/alias-entry'

describe('kinship-aliases anggi Simalungun (v216-i, kind sibling, younger sibling kandung gender-neutral, TWO SOURCES)', () => {
  it('1. positive: anggi Simalungun kind sibling, depth 1, region Simalungun', () => {
    const r = resolveAlias('anggi', 'Simalungun')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Simalungun')
  })

  it('2. case-insensitive and trim: ANGGI and " Anggi " equal to anggi', () => {
    expect(resolveAlias('ANGGI', 'Simalungun')).toEqual(resolveAlias('anggi', 'Simalungun'))
    expect(resolveAlias('  Anggi ', 'Simalungun')).toEqual(resolveAlias('anggi', 'Simalungun'))
  })

  it('3. without a region returns null, there is no entry in the global map', () => {
    expect(resolveAlias('anggi')).toBeNull()
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('anggi')
  })

  it('4. region non-Simalungun (Karo, Toba, Jawa) returns null', () => {
    expect(resolveAlias('anggi', 'Karo')).toBeNull()
    expect(resolveAlias('anggi', 'Toba')).toBeNull()
    expect(resolveAlias('anggi', 'Jawa')).toBeNull()
  })

  it('5. note contains TWO SOURCES external: Wiktionary EN and Dictionary Simalungun-Indonesia 2015', () => {
    expectNoteContains('Simalungun', 'anggi', [
      'Wiktionary EN',
      'little brother or sister',
      'oldid 84794146',
    ])
    expectNoteContains('Simalungun', 'anggi', [
      'Kamus Bahasa Simalungun-Indonesia 2015',
      'Balai Bahasa Sumatra Utara',
    ])
  })

  it('6. note contains marker layer language separate and reference draft goal', () => {
    expectNoteContains('Simalungun', 'anggi', [
      'layer bahasa Simalungun terpisah',
      'gender-netral',
      'reports/draft-goal-v216i-stg-anggi-2026-10-03',
    ])
  })

  it('7. form data is valid: the note is non-empty, without em dash and without a double minus', () => {
    const note = regionalNote('Simalungun', 'anggi')
    expect(note.length).toBeGreaterThan(0)
    expect(note).not.toContain('\u2014')
    expect(note).not.toContain('--')
  })

  it('8. negative lock homonym: sense Indonesia (makanan berbumbu) and Tagalog (air hujan) not mapped', () => {
    // Homonym across language: anggi in Indonesian means makanan berbumbu,
    // in Tagalog means air hujan. Both not kinship and does not become entry.
    // Only sense kinship Simalungun which mapped, and only as sibling.
    const r = regionalEntry('Simalungun', 'anggi')
    expect(r.kind).toBe('sibling')
    expect(r.kind).not.toBe('pernikahan')
    expect(regionalNote('Simalungun', 'anggi')).not.toContain('air hujan')
    expect(regionalNote('Simalungun', 'anggi')).not.toContain('makanan berbumbu')
  })

  it('9. negative lock layer: anggi there is no in Toba or Karo', () => {
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL.Toba)).not.toContain('anggi')
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL.Karo)).not.toContain('anggi')
  })

  it('10. non-regression: boru, tulang, iboto Toba and kaka Karo remains resolved', () => {
    expect(resolveAlias('boru', 'Toba')?.kind).toBe('pernikahan')
    expect(resolveAlias('tulang', 'Toba')?.kind).toBe('parent-sibling')
    expect(resolveAlias('iboto', 'Toba')?.kind).toBe('sibling')
    expect(resolveAlias('kaka', 'Karo')).not.toBeNull()
  })

  it('11. guard region Simalungun: exactly two keys (abang, anggi), sorted', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Simalungun).sort()
    expect(keys).toHaveLength(2)
    expect(keys).toEqual(['abang', 'anggi'])
  })

  it('12. guard list region: Karo, Simalungun, Toba', () => {
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL).sort()).toEqual(['Karo', 'Langkat', 'Simalungun', 'Toba']) // v252-ix bump: Langkat entered)
  })

  it('13. idempotent: resolveAlias deterministic and equal to entry map, qualifier undefined', () => {
    const a = resolveAlias('anggi', 'Simalungun')
    const b = resolveAlias('anggi', 'Simalungun')
    expect(a).toEqual(b)
    expect(b).toEqual(KINSHIP_ALIASES_REGIONAL.Simalungun['anggi'])
    expect(regionalEntry('Simalungun', 'anggi').qualifier).toBeUndefined()
  })
})
