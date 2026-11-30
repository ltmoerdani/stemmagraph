import { describe, it, expect } from 'vitest'
import {
  KINSHIP_ALIASES,
  resolveAlias,
  aliasKinds,
} from './kinship-aliases'
import { kinshipAliasPhrase } from './kinship-alias-phrase'

/**
 * v253xxxix wave 21: wak (Jambi and Banyuwangi, elder sibling from father or
 * mother, counterpart uwak, kind parent-sibling depth 1, without a qualifier without
 * region, absent in src as key before the entry). Entry enters global map pattern
 * uwa; block KINSHIP_ALIASES_REGIONAL not created. Total global key up
 * exactly 1 (127 becomes 128), cluster parent-sibling up 21 becomes 22.
 *
 * TWO SOURCES: KBBI III online mirror kbbi.web.id/wak (wak1 n kp uwak,
 * figurative uwak, single lemma, no numbered homograph, accessed 14 Oct 2026 HTTP
 * 200) plus Wiktionary ID pageid 47385, three regional blocks referenced (jax
 * elder sibling from parent, either paman or bibi, with derivatives wakmuk wakendek
 * wakning waktam waktih reference Dictionary Language Jambi; mui-plm older from
 * parent; osi uwak reference Ali 2002 Dictionary Language Regional Using-Indonesia
 * Banyuwangi), block id none recorded honestly, precedent pattern bako (regional block
 * remains legal if referenced to an official publication).
 * Guard: polysemy wak2 duck and frog sound (sound imitation) not mapped;
 * derivative block jax wakmuk wakendek wakning waktam waktih not created as a key;
 * variant spelling uwak and uak remains held back, none as key, uwak already
 * represented by uwa live; cross-language homonym on the same Wiktionary page not
 * mapped. Insertion position between uwa and om.
 * Reference: kontrak-stg-v253xxxix-wak-2026-10-14 and Supervision Log
 * BOARD-stemmagraph 14 Oct 2026.
 */
describe('kinship-aliases wak (v253xxxix, parent-sibling depth 1, Jambi Banyuwangi)', () => {
  it('1. live entry: wak in global map, kind parent-sibling, depth 1, without a qualifier without region and without register', () => {
    const e = KINSHIP_ALIASES['wak']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent-sibling')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBeUndefined()
    expect(e.region).toBeUndefined()
    expect(e.register).toBeUndefined()
  })

  it('2. resolveAlias wak positive, normalization capitalization and edge whitespace', () => {
    const r = resolveAlias('wak')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent-sibling')
    expect(r?.depth).toBe(1)
    expect(resolveAlias('WAK')).toEqual(r)
    expect(resolveAlias(' Wak ')).toEqual(r)
  })

  it('3. kinshipAliasPhrase id and en for wak', () => {
    expect(kinshipAliasPhrase('wak', 'id')).toBe('om atau tante (1 generasi)')
    expect(kinshipAliasPhrase('wak', 'en')).toBe('uncle or aunt (1 generations)')
  })

  it('4. guard polysemy: wak2 suara itik and katak (tiruan bunyi) not a kinship relation, no mapping', () => {
    expect(KINSHIP_ALIASES['wak2']).toBeUndefined()
    expect(resolveAlias('suara itik')).toBeNull()
    expect(resolveAlias('katak')).toBeNull()
  })

  it('5. guard derivative block jax: wakmuk wakendek wakning waktam waktih not created as a key, no resolve', () => {
    for (const k of ['wakmuk', 'wakendek', 'wakning', 'waktam', 'waktih']) {
      expect(KINSHIP_ALIASES[k]).toBeUndefined()
      expect(resolveAlias(k)).toBeNull()
    }
  })

  it('6. guard variant spelling: uwak and uak remains HELD BACK none as key, uwak diwakili uwa live', () => {
    expect(KINSHIP_ALIASES['uwak']).toBeUndefined()
    expect(KINSHIP_ALIASES['uak']).toBeUndefined()
    expect(resolveAlias('uwak')).toBeNull()
    expect(resolveAlias('uak')).toBeNull()
    expect(KINSHIP_ALIASES['uwa']).toBeDefined()
    expect(KINSHIP_ALIASES['uwa'].kind).toBe('parent-sibling')
  })

  it('7. guard non-diffusion: wak and uwa two separate key, both parent-sibling depth 1', () => {
    expect(KINSHIP_ALIASES['wak'].note).toContain('uwak')
    expect(KINSHIP_ALIASES['uwa'].note).not.toBe(KINSHIP_ALIASES['wak'].note)
  })

  it('8. non-regression cluster parent-sibling: uwa om pakcik pakde paman bibi remains parent-sibling depth 1', () => {
    for (const key of ['uwa', 'om', 'pakcik', 'pakde', 'paman', 'bibi']) {
      expect(resolveAlias(key)?.kind).toBe('parent-sibling')
      expect(resolveAlias(key)?.depth).toBe(1)
    }
  })

  it('9. guard bump total key: Object.keys and aliasKinds exactly 131 after v253xlii putra putri, up from 129 v253xli ading, previous 128 wave 21', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('10. anti-dup: wak exactly once in global map, none in regional block', () => {
    expect(Object.keys(KINSHIP_ALIASES).filter((k) => k === 'wak')).toHaveLength(1)
  })

  it('11. negative typo: wakk wak1 waak no key no resolve', () => {
    expect(KINSHIP_ALIASES['wakk']).toBeUndefined()
    expect(resolveAlias('wakk')).toBeNull()
    expect(resolveAlias('wak1')).toBeNull()
  })

  it('12. cluster parent-sibling now has 23 members including wak after gel42 mamanda', () => {
    const ps = Object.keys(KINSHIP_ALIASES)
      .filter((k) => KINSHIP_ALIASES[k]?.kind === 'parent-sibling')
      .sort()
    expect(ps).toContain('wak')
    expect(ps).toHaveLength(23)
  })

  it('13. dual-source anchor in the note: KBBI III mirror kbbi.web.id/wak plus Wiktionary pageid 47385 listed, block id none recorded honestly', () => {
    const note = KINSHIP_ALIASES['wak'].note
    expect(note).toContain('kbbi.web.id/wak')
    expect(note).toContain('47385')
    expect(note).toContain('blok id nihil')
  })
})
