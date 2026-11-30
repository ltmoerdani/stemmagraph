import { describe, expect, it } from 'vitest'
import { resolveAlias, KINSHIP_ALIASES, KINSHIP_ALIASES_REGIONAL } from './kinship-aliases'
import { expectNoteContains, regionalEntry, regionalNote } from './__tests__/alias-entry'

describe('kinship-aliases abang Simalungun (v218-i, kind sibling, elder brother, single anchor)', () => {
  it('1. positive: abang Simalungun kind sibling, depth 1, region Simalungun', () => {
    const r = resolveAlias('abang', 'Simalungun')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Simalungun')
  })

  it('2. case-insensitive and trim: ABANG and " Abang " equal to abang', () => {
    expect(resolveAlias('ABANG', 'Simalungun')).toEqual(resolveAlias('abang', 'Simalungun'))
    expect(resolveAlias('  Abang ', 'Simalungun')).toEqual(resolveAlias('abang', 'Simalungun'))
  })

  it('3. other region (Toba, Karo) fallback to global entry (revision gel28 rev 2, initially null)', () => {
    // Revision transparent gel28: since lemma global abang enters main map,
    // region without regional entry return the entry global (region undefined).
    const toba = resolveAlias('abang', 'Toba')
    expect(toba).not.toBeNull()
    expect(toba?.kind).toBe('sibling')
    expect(toba?.region).toBeUndefined()
    const karo = resolveAlias('abang', 'Karo')
    expect(karo).not.toBeNull()
    expect(karo?.kind).toBe('sibling')
    expect(karo?.region).toBeUndefined()
  })

  it('4. without a region return the entry GLOBAL and exists in main map (revision gel28 rev 2, initially null and no key)', () => {
    // Revision transparent gel28: abang now global key standard in KINSHIP_ALIASES.
    const r = resolveAlias('abang')
    expect(r).not.toBeNull()
    expect(r).toEqual(KINSHIP_ALIASES['abang'])
    expect(r?.kind).toBe('sibling')
    expect(Object.keys(KINSHIP_ALIASES)).toContain('abang')
  })

  it('5. note contains anchor dictionary Simalungun-Indonesia 2015 and marker single anchor', () => {
    expectNoteContains('Simalungun', 'abang', [
      'Kamus Bahasa Simalungun-Indonesia 2015',
      'Balai Bahasa Sumut',
      'SINGLE ANCHOR',
      'kakak laki-laki',
    ])
  })

  it('6. note records Wiktionary EN not counted as a second source and guard KBBI homonym', () => {
    expectNoteContains('Simalungun', 'abang', [
      'TIDAK dihitung sumber kedua',
      'Zufri Hidayat et al. 2015',
      'abang2 Jawa',
      'abang3 Lay',
      'abang5 Ldy',
    ])
  })

  it('7. non-regression: anggi Simalungun remains intact as sibling depth 1', () => {
    const r = resolveAlias('anggi', 'Simalungun')
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Simalungun')
    expect(regionalNote('Simalungun', 'anggi')).toContain('little brother or sister')
  })

  it('8. KBBI homonym abang Jawa Lay Ldy absent from the regional map other; other region fallback GLOBAL consistent (revision gel28 rev 2, initially null)', () => {
    // Revision transparent gel28: assertion null Toba/Karo/Jawa replaced fallback
    // global entry; no abang in the regional map for Toba or Karo remains preserved.
    expect(resolveAlias('abang', 'Toba')?.region).toBeUndefined()
    expect(resolveAlias('abang', 'Karo')?.region).toBeUndefined()
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL.Toba)).not.toContain('abang')
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL.Karo)).not.toContain('abang')
    expect(resolveAlias('abang', 'Jawa')).toEqual(KINSHIP_ALIASES['abang'])
    expect(regionalEntry('Simalungun', 'abang').kind).toBe('sibling')
  })

  it('9. form data is valid: the note is non-empty, without em dash and without a double minus', () => {
    const note = regionalNote('Simalungun', 'abang')
    expect(note.length).toBeGreaterThan(0)
    expect(note).not.toContain('\u2014')
    expect(note).not.toContain('--')
  })
})
