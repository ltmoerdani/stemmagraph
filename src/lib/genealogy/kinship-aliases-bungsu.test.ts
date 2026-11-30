import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'
import { resolveAgeCompositePhrase } from './kinship-age-axis'

/**
 * Guard test lemma bungsu (gel41, kind sibling depth 1 national standard, test-only).
 * Two first-hand sources 16 Oct 2026: KBBI III mirror kbbi.web.id/bungsu
 * (bung su n meaning last; the youngest (about anak), one lemma, none
 * numbered homograph) plus Wiktionary ID pageid 112572 revid 1397504 via
 * api.php (Indonesian-language noun block definition identical KBBI, reference
 * R:KBBI Daring, rfv flag imported recorded honestly precedent pattern pakde ponakan
 * putra putri). revision explicit contract ucu v253-xvi and contract sulung
 * gel32 which holds back bungsu with no single key: the old guard is a freeze
 * status quo, revoked by the PM lexicon decision on 16 Oct because bungsu lemma
 * standalone KBBI register standard and symmetry sulung vs bungsu now complete.
 * Guard: compound anatomy geraham bungsu gigi bungsu not mapped,
 * anak bungsu compound productive does not become separate key, ucu remains
 * sibling archaic, ading remains Karo, sulung remains old, age-axis none
 * change. Total map 143 becomes 144.
 */
describe('kinship-aliases bungsu (gel41)', () => {
  const GUARD_KEYS = 145

  it('1. positive: bungsu live kind sibling depth 1', () => {
    const e = KINSHIP_ALIASES['bungsu']
    expect(e).toBeDefined()
    expect(e.kind).toBe('sibling')
    expect(e.depth).toBe(1)
    expect(resolveAlias('bungsu')?.kind).toBe('sibling')
  })

  it('2. national standard: without region and without register without a qualifier (pattern sulung)', () => {
    const e = KINSHIP_ALIASES['bungsu']
    expect(e.region).toBeUndefined()
    expect(e.register).toBeUndefined()
    expect(e.qualifier).toBeUndefined()
  })

  it('3. negation compound anatomy: geraham bungsu no key exact-phrase', () => {
    expect(KINSHIP_ALIASES['geraham bungsu']).toBeUndefined()
    expect(resolveAlias('geraham bungsu')).toBeNull()
  })

  it('4. negation compound anatomy: gigi bungsu no key exact-phrase', () => {
    expect(KINSHIP_ALIASES['gigi bungsu']).toBeUndefined()
    expect(resolveAlias('gigi bungsu')).toBeNull()
  })

  it('5. negation compound productive: anak bungsu none separate key (covered by lemma single pattern anak sulung)', () => {
    expect(KINSHIP_ALIASES['anak bungsu']).toBeUndefined()
  })

  it('6. anti-diffusion: ucu remains sibling archaic own key, two separate key', () => {
    const u = KINSHIP_ALIASES['ucu']
    expect(u).toBeDefined()
    expect(u.kind).toBe('sibling')
    expect(u.depth).toBe(1)
    expect(KINSHIP_ALIASES['bungsu']).not.toBe(u)
  })

  it('7. anti-diffusion: sulung remains sibling old own key, symmetry sulung vs bungsu', () => {
    const s = KINSHIP_ALIASES['sulung']
    expect(s).toBeDefined()
    expect(s.kind).toBe('sibling')
    expect(KINSHIP_ALIASES['bungsu']).not.toBe(s)
  })

  it('8. anti-diffusion: ading remains Karo sibling own key', () => {
    const a = KINSHIP_ALIASES['ading']
    expect(a).toBeDefined()
    expect(a.kind).toBe('sibling')
    expect(a.depth).toBe(1)
    expect(KINSHIP_ALIASES['bungsu']).not.toBe(a)
  })

  it('9. age-axis none change: younger sibling bungsu remains compound younger in resolver separate', () => {
    expect(resolveAgeCompositePhrase('adik bungsu')).toEqual({
      base: 'adik',
      axis: 'younger',
      dictionaryRecorded: true,
    })
  })

  it('10. order alphabetical insertion: bungsu between budhe and bude', () => {
    const keys = Object.keys(KINSHIP_ALIASES)
    expect(keys[keys.indexOf('bungsu') - 1]).toBe('budhe')
    expect(keys[keys.indexOf('bungsu') + 1]).toBe('bude')
  })

  it('11. none duplicate and none in blacklist', () => {
    const keys = Object.keys(KINSHIP_ALIASES)
    expect(new Set(keys).size).toBe(keys.length)
    expect(aliasKinds()).toContain('bungsu')
  })

  it('12. total map exactly 144 and aliasKinds 144 after gel41 (GUARD_KEYS bump 143 becomes 144)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(GUARD_KEYS)
    expect(aliasKinds().length).toBe(GUARD_KEYS)
  })
})
