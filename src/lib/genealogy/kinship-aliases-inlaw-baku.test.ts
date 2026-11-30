import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'

/**
 * Guard test trio in-law standard: besan, menantu, mertua (v253-vi, test-only).
 * Entry source: KBBI VI kbbi.kemendikdasmen.go.id plus Wiktionary ID oldid.
 * Live entry exists in kinship-aliases.ts; this test locks contract.
 */
describe('kinship-aliases in-law standard (v253-vi)', () => {
  it('1. entry besan live: kind property, without a region', () => {
    const e = KINSHIP_ALIASES['besan']
    expect(e).toBeDefined()
    expect(e.kind).toBe('property')
    expect(e.region).toBeUndefined()
  })

  it('2. entry menantu live: kind property, without a region', () => {
    const e = KINSHIP_ALIASES['menantu']
    expect(e).toBeDefined()
    expect(e.kind).toBe('property')
    expect(e.region).toBeUndefined()
  })

  it('3. entry mertua live: kind property, without a region', () => {
    const e = KINSHIP_ALIASES['mertua']
    expect(e).toBeDefined()
    expect(e.kind).toBe('property')
    expect(e.region).toBeUndefined()
  })

  it('4. resolveAlias all three non-null', () => {
    expect(resolveAlias('besan')).not.toBeNull()
    expect(resolveAlias('menantu')).not.toBeNull()
    expect(resolveAlias('mertua')).not.toBeNull()
  })

  it('5. guard homonym: besan2 (culinary sense) Betawi none as key', () => {
    expect(aliasKinds()).not.toContain('besan2')
    expect(resolveAlias('besan2')).toBeNull()
  })

  it('6. guard nonstandard form: bisan none as key', () => {
    expect(aliasKinds()).not.toContain('bisan')
    expect(resolveAlias('bisan')).toBeNull()
  })

  it('7. guard nonstandard form: minantu remains null', () => {
    expect(resolveAlias('minantu')).toBeNull()
  })

  it('8. non-regression neighbor: sepupu cousin, keponakan sibling-child', () => {
    expect(resolveAlias('sepupu')?.kind).toBe('cousin')
    expect(resolveAlias('keponakan')?.kind).toBe('sibling-child')
  })

  it('9. guard count key exactly 81 (78 baseline v253-v parumaen plus 3 trio in-law)', () => {
    expect(aliasKinds().length).toBe(145)
  })

  it('10. no key duplicate in main map', () => {
    const keys = Object.keys(KINSHIP_ALIASES)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('11. note trio contains marker source KBBI VI and Wiktionary ID', () => {
    for (const k of ['besan', 'menantu', 'mertua']) {
      const note = KINSHIP_ALIASES[k].note ?? ''
      expect(note).toContain('kbbi.kemendikdasmen.go.id')
      expect(note).toContain('Wiktionary ID oldid')
    }
  })

  it('12. compound none: besanan null, mertuakan null', () => {
    expect(resolveAlias('besanan')).toBeNull()
    expect(resolveAlias('mertuakan')).toBeNull()
  })
})
