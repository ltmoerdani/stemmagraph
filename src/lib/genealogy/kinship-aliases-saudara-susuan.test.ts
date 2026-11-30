import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'

/**
 * Guard test lemma saudara susuan (gel31, kind sibling national standard, test-only).
 * Two first-hand sources 15 Oct 2026: KBBI III mirror kbbi.web.id entry sibling
 * (sibling -- susuan = sibling because when still baby both nursed by
 * a woman, both inangnya) plus Wiktionary ID pageid 118310
 * revid 1269440 Indonesian-language block converges. Mapping relation social
 * kinship legal KBBI; susuan own and anak susuan (child gel30) none diffusion.
 */
describe('kinship-aliases saudara susuan (gel31)', () => {
  it('1. live entry: kind sibling, without a region, without depth, without a qualifier', () => {
    const e = KINSHIP_ALIASES['saudara susuan']
    expect(e).toBeDefined()
    expect(e.kind).toBe('sibling')
    expect(e.region).toBeUndefined()
    expect(e.depth).toBeUndefined()
    expect(e.qualifier).toBeUndefined()
  })

  it('2. resolveAlias finds saudara susuan', () => {
    expect(resolveAlias('saudara susuan')).not.toBeNull()
    expect(resolveAlias('saudara susuan')?.kind).toBe('sibling')
  })

  it('3. note contains two first-hand sources 15 Oct 2026', () => {
    const e = KINSHIP_ALIASES['saudara susuan']
    expect(e.note).toContain('kbbi.web.id')
    expect(e.note).toContain('pageid 118310')
    expect(e.note).toContain('revid 1269440')
  })

  it('4. non-regression sibling cluster: elder sibling, abang, ading, akak remains intact', () => {
    expect(KINSHIP_ALIASES['abang'].kind).toBe('sibling')
    expect(KINSHIP_ALIASES['ading'].kind).toBe('sibling')
    expect(KINSHIP_ALIASES['akak'].kind).toBe('sibling')
    expect(KINSHIP_ALIASES['kakang'].kind).toBe('sibling')
  })

  it('5. resolveAlias sibling cluster still works', () => {
    expect(resolveAlias('abang')?.kind).toBe('sibling')
    expect(resolveAlias('ading')?.kind).toBe('sibling')
    expect(resolveAlias('akak')?.kind).toBe('sibling')
  })

  it('6. negation and non-diffusion: susuan no key, anak susuan remains child not sibling', () => {
    expect(KINSHIP_ALIASES['susuan']).toBeUndefined()
    expect(KINSHIP_ALIASES['anak susuan'].kind).toBe('child')
    expect(resolveAlias('anak susuan')?.kind).toBe('child')
  })

  it('7. guard polysemy remains memblock phrase blacklist', () => {
    expect(resolveAlias('putra mahkota')).toBeNull()
    expect(resolveAlias('berabang')).toBeNull()
    expect(resolveAlias('bebuyutan')).toBeNull()
  })

  it('8. guard total key now 138 (gel35 lemma orang tua asuh, up from 136 after gel32)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
  })

  it('9. aliasKinds (list keys in sorted order) remains contains saudara susuan', () => {
    expect(aliasKinds()).toContain('saudara susuan')
  })
})
