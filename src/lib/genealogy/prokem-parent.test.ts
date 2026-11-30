import { describe, it, expect } from 'vitest'
import {
  KINSHIP_ALIASES,
  resolveAlias,
  aliasKinds,
} from './kinship-aliases'

/**
 * v253-xxi: parent-term wave two, 3 new keys uwa nyokap bokap
 * (PM contract v253-xxi 12 Oct 2026). Uwa parent-sibling depth 1 without a
 * qualifier without a region, dual-source Wiktionary ID revid 1244411 plus
 * Wikisastra jv revid 158484, two non-kinship KBBI VI lemmas guarded and not
 * mapped. Nyokap and bokap parent depth 1 qualifier cak prokem Jakarta,
 * dual-source KBBI VI plus Wiktionary ID revid 1231051 and 1466248.
 * The global key total rises by EXACTLY 3 (103 to 106).
 */
describe('kinship-aliases prokem parent uwa nyokap bokap (v253-xxi)', () => {
  it('1. three new keys live in Object.keys(KINSHIP_ALIASES)', () => {
    const keys = Object.keys(KINSHIP_ALIASES)
    expect(keys).toContain('uwa')
    expect(keys).toContain('nyokap')
    expect(keys).toContain('bokap')
  })

  it('2. resolveAlias uwa positive, kind parent-sibling', () => {
    const r = resolveAlias('uwa')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent-sibling')
  })

  it('3. resolveAlias nyokap and bokap positive, kind parent', () => {
    expect(resolveAlias('nyokap')?.kind).toBe('parent')
    expect(resolveAlias('bokap')?.kind).toBe('parent')
  })

  it('4. exact kind and depth per key, all three depth 1', () => {
    expect(KINSHIP_ALIASES['uwa']).toMatchObject({
      kind: 'parent-sibling',
      depth: 1,
    })
    expect(KINSHIP_ALIASES['nyokap']).toMatchObject({
      kind: 'parent',
      depth: 1,
    })
    expect(KINSHIP_ALIASES['bokap']).toMatchObject({
      kind: 'parent',
      depth: 1,
    })
  })

  it('5. qualifier cak for nyokap and bokap, uwa without qualifier without region', () => {
    expect(KINSHIP_ALIASES['nyokap']?.qualifier).toBe('cak')
    expect(KINSHIP_ALIASES['bokap']?.qualifier).toBe('cak')
    expect(KINSHIP_ALIASES['uwa']?.qualifier).toBeUndefined()
    expect(KINSHIP_ALIASES['uwa']?.region).toBeUndefined()
    expect(KINSHIP_ALIASES['nyokap']?.region).toBeUndefined()
    expect(KINSHIP_ALIASES['bokap']?.region).toBeUndefined()
  })

  it('6. global key-total guard EXACTLY 145: Object.keys and aliasKinds', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('7. negative guard KBBI VI uwa: u.wa1 polite address and u.wa2 Mee not mapped, uwa entry unmoved', () => {
    expect(resolveAlias('u.wa1')).toBeNull()
    expect(resolveAlias('u.wa2')).toBeNull()
    const note = KINSHIP_ALIASES['uwa']?.note ?? ''
    expect(note).toContain('u.wa1')
    expect(note).toContain('u.wa2')
    expect(note).toContain('teman sebaya')
    expect(KINSHIP_ALIASES['uwa']?.kind).toBe('parent-sibling')
  })

  it('8. guard that the uak and uwak variants stay HELD null (pakde.test lines 45-48 intact)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('uak')
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('uwak')
    expect(resolveAlias('uak')).toBeNull()
    expect(resolveAlias('uwak')).toBeNull()
  })

  it('9. guard Wiktionary uwa meaning 2 (address for an older non-relative) note only, not a key', () => {
    const note = KINSHIP_ALIASES['uwa']?.note ?? ''
    expect(note).toContain('orang yang lebih tua yang bukan kerabat')
    const uwaKeys = Object.keys(KINSHIP_ALIASES).filter((k) => k.includes('uwa'))
    expect(uwaKeys).toEqual(['uwa'])
    expect(resolveAlias('orang lebih tua')).toBeNull()
    expect(resolveAlias('kerabat')).toBeNull()
  })

  it('10. guard that the kenyokapan and kebokapan derivatives are null', () => {
    expect(resolveAlias('kenyokapan')).toBeNull()
    expect(resolveAlias('kebokapan')).toBeNull()
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('kenyokapan')
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('kebokapan')
  })

  it('11. reciprocal relation not swapped: nyokap bokap parent VS uwa parent-sibling', () => {
    expect(resolveAlias('nyokap')?.kind).not.toBe('parent-sibling')
    expect(resolveAlias('bokap')?.kind).not.toBe('parent-sibling')
    expect(resolveAlias('uwa')?.kind).not.toBe('parent')
    expect(resolveAlias('nyokap')?.kind).toBe('parent')
    expect(resolveAlias('bokap')?.kind).toBe('parent')
    expect(resolveAlias('uwa')?.kind).toBe('parent-sibling')
  })

  it('12. cross-language homograph guard on the Wiktionary uwa page: Betawi Banjar Hausa blocks not mapped, recorded in the note', () => {
    const note = KINSHIP_ALIASES['uwa']?.note ?? ''
    expect(note).toContain('Betawi')
    expect(note).toContain('Banjar')
    expect(note).toContain('Hausa')
    expect(KINSHIP_ALIASES['uwa']?.region).toBeUndefined()
  })

  it('13. uwa gender-neutral note only, no gender-derivative keys', () => {
    const note = KINSHIP_ALIASES['uwa']?.note ?? ''
    expect(note).toContain('netral gender')
    expect(resolveAlias('uwa laki')).toBeNull()
    expect(resolveAlias('uwa perempuan')).toBeNull()
    expect(resolveAlias('uwa laki-laki')).toBeNull()
    expect(resolveAlias('uwa perempuan')).toBeNull()
  })

  it('14. nyokap note: ibu gloss, prokem Jakarta, KBBI VI nyo.kap, antonym bokap, hypernym bonyok', () => {
    const note = KINSHIP_ALIASES['nyokap']?.note ?? ''
    expect(note).toContain('ibu')
    expect(note).toContain('prokem Jakarta')
    expect(note).toContain('nyo.kap')
    expect(note).toContain('antonim bokap')
    expect(note).toContain('bonyok')
    expect(note).toContain('1231051')
  })

  it('15. bokap note: ayah gloss, prokem Jakarta, KBBI VI bo.kap, Wiktionary adjective label recorded honestly', () => {
    const note = KINSHIP_ALIASES['bokap']?.note ?? ''
    expect(note).toContain('ayah')
    expect(note).toContain('prokem Jakarta')
    expect(note).toContain('bo.kap')
    expect(note).toContain('1466248')
    expect(note).toContain('keanehan leksikografis')
  })

  it('16. uwa note: dual-source revid 1244411 and Wikisastra jv 158484, Old Javanese etymology, older-sibling seniority in the note', () => {
    const note = KINSHIP_ALIASES['uwa']?.note ?? ''
    expect(note).toContain('1244411')
    expect(note).toContain('158484')
    expect(note).toContain('kakak dari ayah atau ibu')
    expect(note).toContain('Jawa Kuno')
    expect(note).toContain('senioritas')
  })

  it('17. standard normalization applies to all three keys: capitalization and edge spaces', () => {
    expect(resolveAlias('UWA')).toEqual(resolveAlias('uwa'))
    expect(resolveAlias('  Nyokap ')).toEqual(resolveAlias('nyokap'))
    expect(resolveAlias('BOKAP')).toEqual(resolveAlias('bokap'))
  })
})
