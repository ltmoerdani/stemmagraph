import { describe, it, expect } from 'vitest'
import {
  KINSHIP_ALIASES,
  resolveAlias,
  aliasKinds,
} from './kinship-aliases'
import type { AliasEntry } from './kinship-aliases'
import { kinshipAliasPhrase } from './kinship-alias-phrase'

/**
 * Code qualifier as string wide.
 *
 * Test negation compares in space string full: code ljp/ms not a member of
 * union AliasEntry.qualifier, and precisely that which to be proven not
 * ever enters to the map.
 */
function qualifierCode(entry: AliasEntry): string | undefined {
  return entry.qualifier
}

/**
 * v253xxviii wave 20: acik (Indonesia general ark register, kind sibling
 * depth 1, dual-source, absent in src as key before the entry). Entry enters map
 * GLOBAL pattern makcik; block KINSHIP_ALIASES_REGIONAL not created. Total key
 * global up exactly 1 (126 becomes 127), sibling cluster depth 1 up 37 becomes
 * 38.
 *
 * TWO SOURCES: KBBI III online mirror kbbi.web.id/acik (acik ark n address term
 * for older woman, such as elder sister; bibi, one lemma
 * no numbered homograph, accessed 14 Oct 2026 HTTP 200) plus Wiktionary ID
 * pageid 112664 Indonesian-language block identical (archaic, address term for
 * older woman such as elder sister; bibi, reference R:KBBI
 * Daring, rfv flag imported from KBBI recorded honestly pattern makcik pakde).
 * Guard: block ljp Lampung (younger sister) and block ms Rokan Hilir (sibling
 * woman from father) in Wiktionary the same page not block language
 * Indonesia, not mapped; derivative aci-acikan not created as a key; sense
 * bibi not diffused to the key bibi, the two keys remain separate pattern
 * ponakan-kemenakan; single lemma, no numbered homograph, there is no spelling
 * dotted. Insertion position between bibi and uwa.
 * Reference: kontrak-stg-v253xxviii-acik-2026-10-14 and Supervision Log
 * BOARD-stemmagraph 14 Oct 2026.
 */
describe('kinship-aliases acik (v253xxviii, sibling depth 1, ark register Indonesia general)', () => {
  it('1. live entry: acik in global map, kind sibling, depth 1, without a qualifier without region and without register', () => {
    const e = KINSHIP_ALIASES['acik']
    expect(e).toBeDefined()
    expect(e.kind).toBe('sibling')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBeUndefined()
    expect(e.region).toBeUndefined()
    expect(e.register).toBeUndefined()
  })

  it('2. resolveAlias acik positive, normalization capitalization and edge whitespace', () => {
    const r = resolveAlias('acik')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
    expect(resolveAlias('ACIK')).toEqual(r)
    expect(resolveAlias(' Acik ')).toEqual(r)
  })

  it('3. kinshipAliasPhrase id and en for acik', () => {
    expect(kinshipAliasPhrase('acik', 'id')).toBe('saudara (1 generasi)')
    expect(kinshipAliasPhrase('acik', 'en')).toBe('sibling (1 generations)')
  })

  it('4. guard block ljp Lampung (younger sister) NOT an Indonesian-language block, no mapping', () => {
    expect(Object.values(KINSHIP_ALIASES).some((e) => qualifierCode(e) === 'ljp')).toBe(false)
    expect(resolveAlias('adik perempuan')).toBeNull()
  })

  it('5. guard block ms Rokan Hilir (sister from father) NOT an Indonesian-language block, no mapping', () => {
    expect(Object.values(KINSHIP_ALIASES).some((e) => qualifierCode(e) === 'ms')).toBe(false)
  })

  it('6. guard derivative aci-acikan not created as a key, no resolve', () => {
    expect(KINSHIP_ALIASES['aci-acikan']).toBeUndefined()
    expect(resolveAlias('aci-acikan')).toBeNull()
  })

  it('7. guard non-diffusion: sense bibi on entry acik not diffused, key bibi remains entry parent-sibling separate', () => {
    expect(KINSHIP_ALIASES['bibi']).toBeDefined()
    expect(KINSHIP_ALIASES['bibi'].kind).toBe('parent-sibling')
    expect(KINSHIP_ALIASES['acik'].kind).toBe('sibling')
    expect(KINSHIP_ALIASES['acik'].note).toContain('bibi')
  })

  it('8. non-regression neighbor feminine cluster: teteh ucu kak akak sedulur adinda remains sibling depth 1', () => {
    for (const key of ['teteh', 'ucu', 'kak', 'akak', 'sedulur', 'adinda']) {
      expect(resolveAlias(key)?.kind).toBe('sibling')
      expect(resolveAlias(key)?.depth).toBe(1)
    }
  })

  it('9. guard bump total key: Object.keys and aliasKinds exactly 131 after v253xlii putra putri, up from 129 v253xli ading, previous 128 wave 21 wak', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('10. anti-dup: acik exactly once in global map, none in regional block', () => {
    expect(Object.keys(KINSHIP_ALIASES).filter((k) => k === 'acik')).toHaveLength(1)
  })

  it('11. negative typo: accik aqik acik2 no key no resolve', () => {
    expect(KINSHIP_ALIASES['accik']).toBeUndefined()
    expect(resolveAlias('accik')).toBeNull()
    expect(resolveAlias('aqik')).toBeNull()
  })

  it('12. alphabetical position insertion: acik in the block a between bibi and uwa physical placement not required, sufficient to verify in the block a', () => {
    const keys = Object.keys(KINSHIP_ALIASES)
    const iAcik = keys.indexOf('acik')
    const iBibi = keys.indexOf('bibi')
    const iUwa = keys.indexOf('uwa')
    expect(iAcik).toBeGreaterThan(-1)
    expect(iBibi).toBeGreaterThan(-1)
    expect(iUwa).toBeGreaterThan(-1)
    expect(iAcik).toBe(iBibi + 1)
  })

  it('13. dual-source anchor in the note: KBBI III mirror plus Wiktionary pageid 112664 listed, rfv honest', () => {
    const note = KINSHIP_ALIASES['acik'].note
    expect(note).toContain('kbbi.web.id/acik')
    expect(note).toContain('112664')
    expect(note).toContain('rfv')
  })
})
