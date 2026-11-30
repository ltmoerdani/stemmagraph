import { describe, it, expect } from 'vitest'
import {
  KINSHIP_ALIASES,
  KINSHIP_ALIASES_REGIONAL,
  resolveAlias,
  aliasKinds,
} from './kinship-aliases'
import { kinshipAliasPhrase } from './kinship-alias-phrase'
import { expandAliasQuery } from './search-filter'

/**
 * v253-xv: makcik (Indonesia general register akr, kind parent-sibling depth 1,
 * dual-source, absent in src as key before the entry). Entry enters global map
 * pattern tante pakde; block KINSHIP_ALIASES_REGIONAL not created. Total key
 * global up exactly 1 (91 becomes 92).
 *
 * TWO SOURCES: KBBI III online mirror kbbi.web.id/makcik (mak.cik n mak small;
 * bibi, single, no homograph, accessed 12 Oct 2026) plus Wiktionary ID revid
 * 1217714 via api.php (Indonesian-language noun block mak small; bibi,
 * converges). anchor KBBI third edition: entry absent from KBBI VI, anchor edisi
 * III recorded honestly in header this. Guard: block jax Melayu Jambi (younger sibling
 * woman from father, tag rfv) not mapped; key pakcik remains not
 * created; gloss makcik on entry etek and bibi Karo is glos only.
 */
describe('kinship-aliases makcik (v253-xv, parent-sibling depth 1, register akr Indonesia general)', () => {
  it('1. live entry: makcik in global map, kind parent-sibling, depth 1, without a qualifier without region and without register', () => {
    const e = KINSHIP_ALIASES['makcik']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent-sibling')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBeUndefined()
    expect(e.region).toBeUndefined()
    expect(e.register).toBeUndefined()
  })

  it('2. resolveAlias makcik positive bidirectional equivalent aunt', () => {
    const r = resolveAlias('makcik')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent-sibling')
    expect(r?.depth).toBe(1)
  })

  it('3. kinshipAliasPhrase id and en for makcik: om or tante 1 generation', () => {
    expect(kinshipAliasPhrase('makcik', 'id')).toBe('om atau tante (1 generasi)')
    expect(kinshipAliasPhrase('makcik', 'en')).toBe('uncle or aunt (1 generations)')
  })

  it('4. expandAliasQuery from search-filter contains makcik and label kanoniknya', () => {
    const ex = expandAliasQuery('makcik')
    expect(ex).toContain('makcik')
    expect(ex).toContain('om atau tante (1 generasi)')
    expect(ex.length).toBeGreaterThanOrEqual(2)
  })

  it('5. pakcik now live after v253-xix; guard contract pakde updated becomes positive', () => {
    expect(resolveAlias('pakcik')).not.toBeNull()
    expect(KINSHIP_ALIASES['pakcik']).toBeDefined()
    expect(Object.keys(KINSHIP_ALIASES)).toContain('pakcik')
  })

  it('6. guard block jax Wiktionary not mapped as key', () => {
    expect(resolveAlias('adik perempuan dari bapak')).toBeNull()
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('adik perempuan dari bapak')
    const note = resolveAlias('makcik')?.note ?? ''
    expect(note).toContain('jax')
    expect(note).toContain('BUKAN blok bahasa Indonesia')
  })

  it('7. guard anchor KBBI III in the note: none entry KBBI VI recorded honestly, dual source and revid listed', () => {
    const note = resolveAlias('makcik')?.note ?? ''
    expect(note).toContain('kbbi.web.id/makcik')
    expect(note).toContain('KBBI III')
    expect(note).toContain('nihil di KBBI VI')
    expect(note).toContain('DUA SUMBER')
    expect(note).toContain('1217714')
  })

  it('8. non-regression neighbor: tante, paklik, etek, pakde remains live kind same; om now live after v253-xix', () => {
    expect(resolveAlias('tante')?.kind).toBe('parent-sibling')
    expect(resolveAlias('paklik')?.kind).toBe('parent-sibling')
    expect(resolveAlias('etek')?.kind).toBe('parent-sibling')
    expect(resolveAlias('pakde')?.kind).toBe('parent-sibling')
    expect(resolveAlias('om')?.kind).toBe('parent-sibling')
  })

  it('9. guard bump total key: Object.keys(KINSHIP_ALIASES) and aliasKinds exactly 100 after v253-xviii', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('10. anti-dup: makcik exactly once, none in any other regional block', () => {
    const all = Object.keys(KINSHIP_ALIASES)
    expect(all.filter((k) => k === 'makcik')).toHaveLength(1)
    for (const region of Object.keys(KINSHIP_ALIASES_REGIONAL)) {
      expect(KINSHIP_ALIASES_REGIONAL[region]['makcik']).toBeUndefined()
    }
  })

  it('11. negative typo and normalization capitalization and edge whitespace', () => {
    expect(resolveAlias('makcikk')).toBeNull()
    expect(resolveAlias('MAKCIK')).toEqual(resolveAlias('makcik'))
    expect(resolveAlias('  Makcik ')).toEqual(resolveAlias('makcik'))
  })

  it('12. alphabetical position insertion block parent-sibling: between mama and mamak, group complete 11 keys', () => {
    const ps = Object.keys(KINSHIP_ALIASES)
      .filter((k) => KINSHIP_ALIASES[k]?.kind === 'parent-sibling')
      .sort()
    expect(ps).toEqual([
      'bako',
      'bibi',
      'bude',
      'budhe',
      'bulik',
      'emang',
      'engku',
      'etek',
      'makcik',
      'mama',
      'mamak',
      'mamanda',
      'mami',
      'mang',
      'om',
      'pakcik',
      'pakde',
      'pakdhe',
      'paklik',
      'paman',
      'tante',
      'uwa',
    'wak',    ])
    expect(ps).toHaveLength(23)
  })

  it('13. gloss makcik on entry etek and bibi Karo remains glos, bibi now live in global map after v253-xix', () => {
    const note = resolveAlias('makcik')?.note ?? ''
    expect(note).toContain('GLOS saja tidak diubah')
    expect(KINSHIP_ALIASES['bibi']).toBeDefined()
  })
})
