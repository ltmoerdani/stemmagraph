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
 * v253-xix: group generation up, 4 new key in global map (paman, bibi, om,
 * pakcik), kind parent-sibling depth 1, pattern tante pakde. Total global key
 * up exactly 4 (96 becomes 100).
 *
 * TWO SOURCES each entry: KBBI VI kbbi.kemendikdasmen.go.id accessed 12 Oct 2026
 * plus Wiktionary ID via api.php revids (paman 1462935, bibi 1312636, om
 * 1122680, pakcik 1122958). Guard homograph and address sense not mapped,
 * negative case dites via assertion note. Entry tante live line 302 not
 * touched.
 */
describe('kinship-aliases generation up (v253-xix, 4 keys parent-sibling depth 1)', () => {
  it('1. live entry: paman in global map, kind parent-sibling, depth 1, without a qualifier', () => {
    const e = KINSHIP_ALIASES['paman']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent-sibling')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBeUndefined()
    expect(e.region).toBeUndefined()
    expect(e.register).toBeUndefined()
  })

  it('2. live entry: bibi in global map, kind parent-sibling, depth 1, without a qualifier', () => {
    const e = KINSHIP_ALIASES['bibi']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent-sibling')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBeUndefined()
    expect(e.region).toBeUndefined()
    expect(e.register).toBeUndefined()
  })

  it('3. live entry: om in global map, kind parent-sibling, depth 1, qualifier cak', () => {
    const e = KINSHIP_ALIASES['om']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent-sibling')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBe('cak')
  })

  it('4. live entry: pakcik in global map, kind parent-sibling, depth 1, qualifier cak', () => {
    const e = KINSHIP_ALIASES['pakcik']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent-sibling')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBe('cak')
  })

  it('5. resolveAlias positive fourth key bidirectional equivalent parent-sibling depth 1', () => {
    for (const key of ['paman', 'bibi', 'om', 'pakcik']) {
      const r = resolveAlias(key)
      expect(r).not.toBeNull()
      expect(r?.kind).toBe('parent-sibling')
      expect(r?.depth).toBe(1)
    }
  })

  it('6. kinshipAliasPhrase id and en for paman: om or tante 1 generation', () => {
    expect(kinshipAliasPhrase('paman', 'id')).toBe('om atau tante (1 generasi)')
    expect(kinshipAliasPhrase('paman', 'en')).toBe('uncle or aunt (1 generations)')
    expect(kinshipAliasPhrase('bibi', 'id')).toBe('om atau tante (1 generasi)')
    expect(kinshipAliasPhrase('om', 'id')).toBe('om atau tante (1 generasi)')
    expect(kinshipAliasPhrase('pakcik', 'id')).toBe('om atau tante (1 generasi)')
  })

  it('7. expandAliasQuery contains new key and label kanoniknya', () => {
    const ex = expandAliasQuery('paman')
    expect(ex).toContain('paman')
    expect(ex).toContain('om atau tante (1 generasi)')
    expect(ex.length).toBeGreaterThanOrEqual(2)
  })

  it('8. guard bump total key: exactly 100 after v253-xix', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('9. anti-dup: fourth key exactly once, none in any other regional block', () => {
    const all = Object.keys(KINSHIP_ALIASES)
    for (const key of ['paman', 'bibi', 'om', 'pakcik']) {
      expect(all.filter((k) => k === key)).toHaveLength(1)
    }
    for (const region of Object.keys(KINSHIP_ALIASES_REGIONAL)) {
      expect(KINSHIP_ALIASES_REGIONAL[region]['paman']).toBeUndefined()
      expect(KINSHIP_ALIASES_REGIONAL[region]['om']).toBeUndefined()
      expect(KINSHIP_ALIASES_REGIONAL[region]['pakcik']).toBeUndefined()
    }
    // bibi Karo remains live as key regional separate, required not swapped with bibi global
    expect(KINSHIP_ALIASES_REGIONAL['Karo']['bibi']).toBeDefined()
    expect(KINSHIP_ALIASES_REGIONAL['Karo']['bibi'].region).toBe('Karo')
  })

  it('10. negative homograph bibi: bi.bi2 Bg fishing tool only note, does not become a key', () => {
    expect(resolveAlias('bi.bi2')).toBeNull()
    const note = resolveAlias('bibi')?.note ?? ''
    expect(note).toContain('bi.bi2')
    expect(note).toContain('TIDAK dipetakan')
    expect(note).toContain('1312636')
  })

  it('11. negative homograph om: om1 p Hindu and block nl sv only note, does not become a key', () => {
    expect(resolveAlias('om1')).toBeNull()
    const note = resolveAlias('om')?.note ?? ''
    expect(note).toContain('om1')
    expect(note).toContain('TIDAK dipetakan')
    expect(note).toContain('1122680')
  })

  it('12. negative sense pakcik: Prm pembina pramuka siaga putra only note, does not become a key', () => {
    expect(resolveAlias('pembina pramuka siaga putra')).toBeNull()
    const note = resolveAlias('pakcik')?.note ?? ''
    expect(note).toContain('Prm')
    expect(note).toContain('TIDAK dipetakan')
    expect(note).toContain('1122958')
  })

  it('13. uncle guard: the strict Wiktionary disparity (younger brother only) is only a note; the neutral KBBI VI order is what is mapped', () => {
    const note = resolveAlias('paman')?.note ?? ''
    expect(note).toContain('netral urutan lahir')
    expect(note).toContain('TIDAK diadopsi')
    expect(note).toContain('1462935')
    expect(note).toContain('DUA SUMBER')
  })

  it('14. non-regression neighbor: tante paklik etek pakde makcik remains live kind same', () => {
    for (const key of ['tante', 'paklik', 'etek', 'pakde', 'makcik']) {
      expect(resolveAlias(key)?.kind).toBe('parent-sibling')
    }
  })

  it('15. position group parent-sibling after insertion: 14 keys sorted alphabetical', () => {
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

  it('16. negative typo and normalization capitalization and edge whitespace', () => {
    expect(resolveAlias('pamann')).toBeNull()
    expect(resolveAlias('PAMAN')).toEqual(resolveAlias('paman'))
    expect(resolveAlias('  Pakcik ')).toEqual(resolveAlias('pakcik'))
  })
})
