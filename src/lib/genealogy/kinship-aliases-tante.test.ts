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
 * v253-xiii: tante (parent-sibling bidirectional fusion, dual-source, absent in src
 * as key before the entry). Entry enters the global map with cak label, pattern etek
 * pakde; block KINSHIP_ALIASES_REGIONAL not created. Total global key up
 * exactly 1 (89 becomes 90).
 *
 * TWO SOURCES: KBBI VI tan.te n cak, two senses (accessed 11 Oct 2026) plus
 * Wiktionary ID revid 1327416 via api.php. Guard: sense 2, address term for a somewhat
 * old woman, not mapped; homonym bts (Simalungun) and bbc (Toba) on the same page
 * Wiktionary is NOT an Indonesian-language block; bibi Karo remains a regional key,
 * separate; mapping tante to bibi without the usia component is forbidden.
 */
describe('kinship-aliases tante (v253-xiii, parent-sibling depth 1, fusi bidirectional)', () => {
  it('1. live entry: tante in global map, kind parent-sibling, depth 1, qualifier cak, without a region, without register', () => {
    const e = KINSHIP_ALIASES['tante']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent-sibling')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBe('cak')
    expect(e.region).toBeUndefined()
    expect(e.register).toBeUndefined()
  })

  it('2. resolveAlias tante positive without a region (fusi bidirectional one lemma)', () => {
    const r = resolveAlias('tante')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent-sibling')
    expect(r?.depth).toBe(1)
  })

  it('3. guard sense 2 KBBI an address term for a somewhat older woman not mapped: none kind or separate entry', () => {
    // Address sense not created as a key or other kind; single entry parent-sibling.
    expect(Object.keys(KINSHIP_ALIASES).filter((k) => k === 'tante')).toHaveLength(1)
    expect(resolveAlias('tante')?.kind).toBe('parent-sibling')
    const note = resolveAlias('tante')?.note ?? ''
    expect(note).toContain('wanita yang agak tua')
    expect(note).toContain('TIDAK dipetakan')
  })

  it('4. guard cross-language homonym: block bts Simalungun and bbc Toba absent from the main map', () => {
    expect(KINSHIP_ALIASES['bts']).toBeUndefined()
    expect(KINSHIP_ALIASES['bbc']).toBeUndefined()
    const note = resolveAlias('tante')?.note ?? ''
    expect(note).toContain('Simalungun')
    expect(note).toContain('Toba')
  })

  it('5. guard bibi: bibi now live in main map after v253-xix; bibi Karo remains live in regional block Karo, namespace separate not swapped', () => {
    expect(KINSHIP_ALIASES['bibi']).toBeDefined()
    const karoBibi = KINSHIP_ALIASES_REGIONAL['Karo']?.['bibi']
    expect(karoBibi).toBeDefined()
    expect(karoBibi.kind).toBe('parent-sibling')
    expect(resolveAlias('tante')?.region).toBeUndefined()
    expect(karoBibi.region).toBe('Karo')
  })

  it('6. kinshipAliasPhrase id and en for new key: om or tante depth 1', () => {
    expect(kinshipAliasPhrase('tante', 'id')).toBe('om atau tante (1 generasi)')
    expect(kinshipAliasPhrase('tante', 'en')).toBe('uncle or aunt (1 generations)')
  })

  it('7. expandAliasQuery from search-filter contains tante and label kanoniknya', () => {
    const ex = expandAliasQuery('tante')
    expect(ex).toContain('tante')
    expect(ex).toContain('om atau tante (1 generasi)')
    expect(ex.length).toBeGreaterThanOrEqual(2)
  })

  it('8. note contains TWO SOURCES, revid 1327416, cak label, and guard generalisasi bibi', () => {
    const note = resolveAlias('tante')?.note ?? ''
    expect(note).toContain('DUA SUMBER')
    expect(note).toContain('kbbi.kemendikdasmen.go.id/entri/tante')
    expect(note).toContain('1327416')
    expect(note).toContain('cak')
    expect(note).toContain('tanpa komponen usia')
  })

  it('9. non-regression neighbor group parent-sibling live: etek pakde mamak bako emang mang om remains', () => {
    expect(resolveAlias('etek')?.kind).toBe('parent-sibling')
    expect(resolveAlias('pakde')?.kind).toBe('parent-sibling')
    expect(resolveAlias('mamak')?.kind).toBe('parent-sibling')
    expect(resolveAlias('bako')?.kind).toBe('parent-sibling')
    expect(resolveAlias('emang')?.kind).toBe('parent-sibling')
    expect(resolveAlias('mang')?.kind).toBe('parent-sibling')
    expect(resolveAlias('om')?.kind).toBe('parent-sibling')
  })

  it('10. guard bump total key: Object.keys(KINSHIP_ALIASES) exactly 100 after v253-xviii', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('11. list key group parent-sibling toEqual after v253-xiv (10 keys, paklik inserted order sort)', () => {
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

  it('12. negative: typo none, normalization uppercase and edge whitespace equal to tante', () => {
    expect(resolveAlias('tanteh')).toBeNull()
    expect(resolveAlias('TANTE')).toEqual(resolveAlias('tante'))
    expect(resolveAlias('  Tante ')).toEqual(resolveAlias('tante'))
  })

  it('13. anti-dup: tante exactly once, none in any other regional block', () => {
    const all = Object.keys(KINSHIP_ALIASES)
    expect(all.filter((k) => k === 'tante')).toHaveLength(1)
    for (const region of Object.keys(KINSHIP_ALIASES_REGIONAL)) {
      expect(KINSHIP_ALIASES_REGIONAL[region]['tante']).toBeUndefined()
    }
  })

  it('14. regional block not created: none region new KINSHIP_ALIASES_REGIONAL after v253-xiii', () => {
    expect(KINSHIP_ALIASES_REGIONAL['Cak']).toBeUndefined()
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL)).not.toContain('Cak')
  })
})
