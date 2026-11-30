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
 * v253-xiv: paklik (paman register Jawa, kind parent-sibling, dual-source,
 * absent in src as key before the entry). Entry enters global map pattern pakde;
 * block KINSHIP_ALIASES_REGIONAL not created. Total global key up exactly
 * 1 (90 becomes 91).
 *
 * TWO SOURCES: KBBI VI pak.lik n Jw akr Two senses (accessed 11 Oct 2026) plus
 * Wiktionary ID revid 1040734 via api.php. Guard: sense 1 father cilik
 * kept separate and not mapped as a relation; only sense 2 is mapped
 * address term younger brother mother or father; Wiktionary menggabungkan second sense
 * in one line and that not followed; part Javanese in page
 * Wiktionary same NOT an Indonesian-language block so as not to mapped.
 */
describe('kinship-aliases paklik (v253-xiv, parent-sibling depth 1, register Jawa)', () => {
  it('1. live entry: paklik in global map, kind parent-sibling, depth 1, qualifier jw, region Jawa, without register', () => {
    const e = KINSHIP_ALIASES['paklik']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent-sibling')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBe('jw')
    expect(e.region).toBe('Jawa')
    expect(e.register).toBeUndefined()
  })

  it('2. resolveAlias paklik positive kind parent-sibling depth 1', () => {
    const r = resolveAlias('paklik')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent-sibling')
    expect(r?.depth).toBe(1)
  })

  it('3. kinshipAliasPhrase id and en for paklik: om or tante 1 generation', () => {
    expect(kinshipAliasPhrase('paklik', 'id')).toBe('om atau tante (1 generasi)')
    expect(kinshipAliasPhrase('paklik', 'en')).toBe('uncle or aunt (1 generations)')
  })

  it('4. expandAliasQuery from search-filter contains paklik', () => {
    const ex = expandAliasQuery('paklik')
    expect(ex).toContain('paklik')
    expect(ex.length).toBeGreaterThanOrEqual(2)
  })

  it('5. note contains guard sense father cilik not mapped plus revid 1040734', () => {
    const note = resolveAlias('paklik')?.note ?? ''
    expect(note).toContain('bapak cilik')
    expect(note).toContain('TIDAK dipetakan')
    expect(note).toContain('1040734')
    expect(note).toContain('DUA SUMBER')
    expect(note).toContain('kbbi.kemendikdasmen.go.id/entri/paklik')
  })

  it('6. non-regression neighbor group parent-sibling live: etek pakde mamak bako emang mang tante remains, om now live after v253-xix', () => {
    expect(resolveAlias('etek')?.kind).toBe('parent-sibling')
    expect(resolveAlias('pakde')?.kind).toBe('parent-sibling')
    expect(resolveAlias('mamak')?.kind).toBe('parent-sibling')
    expect(resolveAlias('bako')?.kind).toBe('parent-sibling')
    expect(resolveAlias('emang')?.kind).toBe('parent-sibling')
    expect(resolveAlias('mang')?.kind).toBe('parent-sibling')
    expect(resolveAlias('tante')?.kind).toBe('parent-sibling')
    expect(resolveAlias('om')?.kind).toBe('parent-sibling')
  })

  it('7. guard bump total key: Object.keys(KINSHIP_ALIASES) and aliasKinds exactly 100 after v253-xviii', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('8. list key group parent-sibling toEqual after v253-xiv (10 keys, paklik inserted order sort)', () => {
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

  it('9. anti-dup: paklik exactly once, none in any other regional block', () => {
    const all = Object.keys(KINSHIP_ALIASES)
    expect(all.filter((k) => k === 'paklik')).toHaveLength(1)
    for (const region of Object.keys(KINSHIP_ALIASES_REGIONAL)) {
      expect(KINSHIP_ALIASES_REGIONAL[region]['paklik']).toBeUndefined()
    }
    expect(KINSHIP_ALIASES_REGIONAL['Jawa']).toBeUndefined()
  })

  it('10. negative: typo paklikk none, normalization uppercase equal to paklik', () => {
    expect(resolveAlias('paklikk')).toBeNull()
    expect(resolveAlias('PAKLIK')).toEqual(resolveAlias('paklik'))
    expect(resolveAlias('  Paklik ')).toEqual(resolveAlias('paklik'))
  })

  it('11. guard sense 1 father cilik not created as a key or separate kind', () => {
    expect(KINSHIP_ALIASES['bapak cilik']).toBeUndefined()
    expect(resolveAlias('paklik')?.kind).toBe('parent-sibling')
    const note = resolveAlias('paklik')?.note ?? ''
    expect(note).toContain('DIPISAHKAN')
    expect(note).toContain('TIDAK diikuti')
  })

  it('12. guard part jv Wiktionary not mapped: none homonym block Jawa as key', () => {
    const note = resolveAlias('paklik')?.note ?? ''
    expect(note).toContain('BUKAN blok bahasa Indonesia')
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('Adik laki-laki bapak')
  })
})
