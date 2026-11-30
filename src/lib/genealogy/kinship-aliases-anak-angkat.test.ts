import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'

/**
 * Guard test for the lemma anak angkat (gel29, kind child, national standard, test-only).
 * Two first-hand sources 15 Oct 2026: KBBI III mirror kbbi.web.id (anak -- pungut =
 * anak angkat; orang tua angkat = a father or mother based on custom or law) plus
 * Wiktionary ID pageid 121299 revid 1284384 Indonesian-language block.
 * Live entry exists in kinship-aliases.ts; this test locks contract gel29.
 */
describe('kinship-aliases anak angkat (gel29)', () => {
  it('1. live entry: kind child, without a region, without depth, without a qualifier', () => {
    const e = KINSHIP_ALIASES['anak angkat']
    expect(e).toBeDefined()
    expect(e.kind).toBe('child')
    expect(e.region).toBeUndefined()
    expect(e.depth).toBeUndefined()
    expect(e.qualifier).toBeUndefined()
  })

  it('2. resolveAlias finds anak angkat', () => {
    expect(resolveAlias('anak angkat')).not.toBeNull()
    expect(resolveAlias('anak angkat')?.kind).toBe('child')
  })

  it('3. note contains two first-hand sources 15 Oct 2026', () => {
    const e = KINSHIP_ALIASES['anak angkat']
    expect(e.note).toContain('kbbi.web.id')
    expect(e.note).toContain('pageid 121299')
    expect(e.note).toContain('revid 1284384')
  })

  it('4. non-regression child cluster: anak, ananda, putra, putri remains intact', () => {
    expect(KINSHIP_ALIASES['anak'].kind).toBe('child')
    expect(KINSHIP_ALIASES['ananda'].kind).toBe('child')
    expect(KINSHIP_ALIASES['putra'].kind).toBe('child')
    expect(KINSHIP_ALIASES['putri'].kind).toBe('child')
  })

  it('5. non-regression neighbor: keponakan sibling-child, mertua property, mantu live', () => {
    expect(KINSHIP_ALIASES['keponakan'].kind).toBe('sibling-child')
    expect(KINSHIP_ALIASES['mertua'].kind).toBe('property')
    expect(KINSHIP_ALIASES['mantu']).toBeDefined()
  })

  it('6. negation: angkat, anak tiri, anak piara, anak pungut none as key', () => {
    expect(KINSHIP_ALIASES['angkat']).toBeUndefined()
    expect(KINSHIP_ALIASES['anak tiri']).toBeUndefined()
    expect(KINSHIP_ALIASES['anak piara']).toBeUndefined()
    expect(KINSHIP_ALIASES['anak pungut']).toBeUndefined()
  })

  it('7. negation: anak didik and parent none as key, anak asuh now live after gel36', () => {
    expect(KINSHIP_ALIASES['anak didik']).toBeUndefined()
    expect(KINSHIP_ALIASES['anak asuh']).toBeDefined()
    expect(KINSHIP_ALIASES['orang tua']).toBeUndefined()
  })

  it('8. guard total key now 138 after gel35 (136 since gel32, lemma orang tua asuh)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
  })

  it('9. aliasKinds (list keys in sorted order) remains contains anak angkat', () => {
    expect(aliasKinds()).toContain('anak angkat')
  })
})
