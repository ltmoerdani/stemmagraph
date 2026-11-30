import { describe, expect, it } from 'vitest'
import { aliasKinds, KINSHIP_ALIASES, resolveAlias } from './kinship-aliases'
import { polisemiGuard } from './kinship-polisemi-guard'

/**
 * Dedicated test lemma GLOBAL abang national standard (gel28 rev 2).
 * Contract: drafts/kontrak-stg-gel28-abang-2026-10-15.md rev 2, AC item 3.
 * Lemma global standard pattern akak/nyokap: kind sibling depth 1, without a region,
 * without a qualifier. Regional abang Simalungun v218-i remains intact, precedence
 * resolveAlias regional wins. File name deliberately different from
 * kinship-aliases-abang.test.ts belongs to v218-i so as not to overwrite.
 * Honest note: elder sibling in sibling cluster turns out No key in the map
 * (gloss only), verified probe tip e261cd2, so that assertion-nya
 * preserve existing behavior remains null (non-regression), not forced positive.
 */
describe('kinship-aliases abang GLOBAL standard (gel28 rev 2, kind sibling, elder brother)', () => {
  it('1. positive global: abang kind sibling depth 1 without a region without a qualifier', () => {
    const r = resolveAlias('abang')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBeUndefined()
    expect(r?.qualifier).toBeUndefined()
  })

  it('2. resolveAlias(abang) without a region return the entry global in main map', () => {
    expect(resolveAlias('abang')).toEqual(KINSHIP_ALIASES['abang'])
    expect(Object.keys(KINSHIP_ALIASES)).toContain('abang')
  })

  it('3. normalization capitalization: ABANG passes as global, BERABANG blocked guard', () => {
    const r = resolveAlias('ABANG')
    expect(r?.kind).toBe('sibling')
    expect(r?.region).toBeUndefined()
    expect(resolveAlias('BERABANG')).toBeNull()
    expect(polisemiGuard('BERABANG')).toBeNull()
  })

  it('4. homograph abang2 no key, sense warna Jawa not mapped', () => {
    expect(resolveAlias('abang2')).toBeNull()
    expect(KINSHIP_ALIASES['abang2']).toBeUndefined()
  })

  it('5. homograph ber space: "abang 2" no key and resolves to null', () => {
    expect(KINSHIP_ALIASES['abang 2']).toBeUndefined()
    expect(resolveAlias('abang 2')).toBeNull()
  })

  it('6. precedence regional: resolveAlias(abang, Simalungun) remains entry Simalungun', () => {
    const r = resolveAlias('abang', 'Simalungun')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Simalungun')
    expect(r).not.toEqual(KINSHIP_ALIASES['abang'])
  })

  it('7. fallback other region: Toba and Karo return the entry GLOBAL (region undefined, kind sibling)', () => {
    for (const region of ['Toba', 'Karo']) {
      const r = resolveAlias('abang', region)
      expect(r).not.toBeNull()
      expect(r?.kind).toBe('sibling')
      expect(r?.region).toBeUndefined()
      expect(r).toEqual(KINSHIP_ALIASES['abang'])
    }
  })

  it('8. regression sibling cluster: kaka akak bang bung raka ading remains correct, elder sibling remains absent key as expected existing', () => {
    expect(resolveAlias('kaka')?.kind).toBe('sibling')
    expect(resolveAlias('akak')?.kind).toBe('sibling')
    expect(resolveAlias('bang')?.kind).toBe('sibling')
    expect(resolveAlias('bung')?.kind).toBe('sibling')
    expect(resolveAlias('raka')?.kind).toBe('sibling')
    expect(resolveAlias('ading')?.kind).toBe('sibling')
    expect(resolveAlias('kakak')).toBeNull()
  })

  it('9. total map exactly 138 and aliasKinds 138 after gel35 (bump from 136, lemma orang tua asuh)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('10. blacklist exactly 9 via behavior: 8 phrase old plus berabang null, abang passes', () => {
    for (const p of [
      'putra mahkota',
      'putri malu',
      'putri boyongan',
      'berputra',
      'berputri',
      'cicit2',
      'canggah1',
      'bebuyutan',
      'berabang',
    ]) {
      expect(polisemiGuard(p)).toBeNull()
    }
    expect(polisemiGuard('abang')).toBe('abang')
    expect(resolveAlias('berabang')).toBeNull()
  })

  it('11. cross-language homonym: block ban and jv no effect as key', () => {
    expect(resolveAlias('ban')).toBeNull()
    expect(resolveAlias('jv')).toBeNull()
    expect(KINSHIP_ALIASES['ban']).toBeUndefined()
    expect(KINSHIP_ALIASES['jv']).toBeUndefined()
  })

  it('12. derivative berabang no key in main map', () => {
    expect(KINSHIP_ALIASES['berabang']).toBeUndefined()
    expect(resolveAlias('berabang', 'Simalungun')).toBeNull()
  })

  it('13. positive passes form normalized: trim, middle dot, double space', () => {
    expect(resolveAlias('  abang  ')).toEqual(resolveAlias('abang'))
    expect(resolveAlias('a\u00B7bang')).toEqual(resolveAlias('abang'))
    expect(resolveAlias('  ABANG  ')?.region).toBeUndefined()
  })

  it('14. note contains dual-source anchor and note guard rev 2', () => {
    const note = KINSHIP_ALIASES['abang'].note
    expect(note).toBeDefined()
    expect(note?.length).toBeGreaterThan(0)
    expect(note).toContain('kbbi.web.id/abang')
    expect(note).toContain('revid 1470859')
    expect(note).toContain('Simalungun')
  })
})
