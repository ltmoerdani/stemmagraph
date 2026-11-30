import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'

/**
 * Guard test lemma sulung (gel32, kind sibling depth 1 national standard, test-only).
 * Two first-hand sources 15 Oct 2026: KBBI III mirror kbbi.web.id entry sulung
 * ((anak) meaning eldest, example anak sulung, single lemma, no numbered homograph)
 * plus Wiktionary ID pageid 50045 revid 1369557 Indonesian-language block converges.
 * Seniority pattern inverse to the ucu/ading semantics; compound anak sulung no key
 * separate (covered by lemma resolution single); gloss bungsu remains absent key.
 */
describe('kinship-aliases sulung (gel32)', () => {
  it('1. live entry: kind sibling, depth 1, without a region, without a qualifier', () => {
    const e = KINSHIP_ALIASES['sulung']
    expect(e).toBeDefined()
    expect(e.kind).toBe('sibling')
    expect(e.depth).toBe(1)
    expect(e.region).toBeUndefined()
    expect(e.qualifier).toBeUndefined()
  })

  it('2. resolveAlias finds sulung', () => {
    expect(resolveAlias('sulung')).not.toBeNull()
    expect(resolveAlias('sulung')?.kind).toBe('sibling')
    expect(resolveAlias('sulung')?.depth).toBe(1)
  })

  it('3. note contains two first-hand sources 15 Oct 2026', () => {
    const e = KINSHIP_ALIASES['sulung']
    expect(e.note).toContain('kbbi.web.id')
    expect(e.note).toContain('pageid 50045')
    expect(e.note).toContain('revid 1369557')
  })

  it('4. non-regression sibling cluster: ucu, ading, abang, adinda, senina, sembuyak remains intact', () => {
    expect(KINSHIP_ALIASES['ucu'].kind).toBe('sibling')
    expect(KINSHIP_ALIASES['ading'].kind).toBe('sibling')
    expect(KINSHIP_ALIASES['abang'].kind).toBe('sibling')
    expect(KINSHIP_ALIASES['adinda'].kind).toBe('sibling')
    expect(KINSHIP_ALIASES['senina'].kind).toBe('sibling')
    expect(KINSHIP_ALIASES['sembuyak'].kind).toBe('sibling')
  })

  it('5. pattern seniority: sulung parallel ucu and ading as sibling depth 1 without a region', () => {
    for (const key of ['sulung', 'ucu', 'ading']) {
      expect(KINSHIP_ALIASES[key].kind).toBe('sibling')
      expect(KINSHIP_ALIASES[key].depth).toBe(1)
      expect(KINSHIP_ALIASES[key].region).toBeUndefined()
    }
  })

  it('6. negation anak sulung none separate key; revision gel41: bungsu now symmetry sulung, two separate key', () => {
    expect(KINSHIP_ALIASES['anak sulung']).toBeUndefined()
    expect(resolveAlias('anak sulung')).toBeNull()
    const b = KINSHIP_ALIASES['bungsu']
    expect(b).toBeDefined()
    expect(b.kind).toBe('sibling')
    expect(KINSHIP_ALIASES['sulung']).toBeDefined()
    expect(KINSHIP_ALIASES['sulung']).not.toBe(b)
  })

  it('7. guard polysemy remains memblock phrase blacklist', () => {
    expect(resolveAlias('putra mahkota')).toBeNull()
    expect(resolveAlias('berabang')).toBeNull()
    expect(resolveAlias('bebuyutan')).toBeNull()
  })

  it('8. guard total key up 136 becomes 138 (gel35, lemma orang tua asuh)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
  })

  it('9. aliasKinds (list keys in sorted order) remains contains sulung', () => {
    expect(aliasKinds()).toContain('sulung')
    expect(aliasKinds().length).toBe(145)
  })
})
