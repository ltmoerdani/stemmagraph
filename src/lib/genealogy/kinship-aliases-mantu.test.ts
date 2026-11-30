import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, resolveAlias } from './kinship-aliases'

/**
 * Guard test key mantu (v253xxix wave ten, test-only).
 * Two sources (riset-069 first-hand 13 Oct 2026):
 * Official KBBI VI kemendikdasmen man.tu two word classes: n menantu;
 * v cak marry off anak, mengadakan pesta marriage anak, example
 * Pak Camat will mantu next week. Single, no numbered homograph.
 * Wiktionary ID pageid 95509 revid 1462853 (9 Jul 2026): id n menantu
 * plus v cak marry off anak; etymology Jawa Ancient mantu reference
 * Zoetmulder; block mui-plm, bew, jv menantu; block test istri or
 * suami from anak we.
 * guard POLYSEMY KBBI: sense verb cak marry off anak not mapped
 * as kinship relation, only noun which becomes kind property.
 * guard cross-language homonym Wiktionary not mapped: block Mandailing
 * (mui-plm), Batak Dairi (bew), Jawa (jv), Tese (test) all sense
 * same noun menantu, one key Indonesia sufficiently.
 * Official KBBI spelling with dots man.tu not used as a key (pattern budhe
 * from bu.de). Nonstandard form minantu remains recorded in the note menantu.
 * Live entry exists in kinship-aliases.ts alphabetical insertion between mang and
 * menantu; this test locks kind property without depth without a qualifier
 * without a region, group affine 6 keys, and guard against polysemy homonym.
 */

describe('kinship-aliases mantu (v253xxix wave ten)', () => {
  it('1. live entry: kind property, without depth qualifier region', () => {
    const e = KINSHIP_ALIASES['mantu']
    expect(e).toBeDefined()
    expect(e.kind).toBe('property')
    expect(e.depth).toBeUndefined()
    expect(e.qualifier).toBeUndefined()
    expect(e.region).toBeUndefined()
  })

  it('2. resolution variants: mantu, Mantu, MANTU, space mantu space resolve to the same entry', () => {
    const base = resolveAlias('mantu')
    expect(base).not.toBeNull()
    expect(base?.kind).toBe('property')
    expect(resolveAlias('Mantu')).toEqual(base)
    expect(resolveAlias('MANTU')).toEqual(base)
    expect(resolveAlias('  mantu ')).toEqual(base)
  })

  it('3. dotted spelling man.tu does not become a key (pattern budhe from bu.de), guard negative', () => {
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('man.tu')
    expect(resolveAlias('man.tu')).toBeNull()
  })

  it('4. group affine standard consistent: property exact 6 keys with mantu alphabetical insertion', () => {
    const props = Object.keys(KINSHIP_ALIASES)
      .filter((k) => KINSHIP_ALIASES[k]?.kind === 'property')
      .sort()
    expect(props).toEqual(['besan', 'biras', 'ipar', 'mantu', 'menantu', 'mertua', 'semenda'])
  })

  it('5. alphabetical position insertion between mang and menantu, mantu key standalone not duplicate menantu', () => {
    const keys = Object.keys(KINSHIP_ALIASES)
    expect(keys.indexOf('mang')).toBeLessThan(keys.indexOf('mantu'))
    expect(keys.indexOf('mantu')).toBeLessThan(keys.indexOf('menantu'))
    expect(KINSHIP_ALIASES['menantu']).toBeDefined()
    expect(KINSHIP_ALIASES['mantu']).not.toBe(KINSHIP_ALIASES['menantu'])
  })

  it('6. guard polysemy verb: sentence activity mantu and form memantu is not mapped as a relation', () => {
    expect(resolveAlias('akan mantu minggu depan')).toBeNull()
    expect(resolveAlias('memantu')).toBeNull()
    expect(resolveAlias('pesta mantu')).toBeNull()
  })

  it('7. guard nonstandard form minantu and se-mantu none as key', () => {
    expect(KINSHIP_ALIASES['minantu']).toBeUndefined()
    expect(resolveAlias('minantu')).toBeNull()
    expect(KINSHIP_ALIASES['semantu']).toBeUndefined()
  })

  it('8. note source complete: KBBI VI plus Wiktionary revid 1462853, polysemy and homonym recorded', () => {
    const note = KINSHIP_ALIASES['mantu']?.note ?? ''
    expect(note).toContain('1462853')
    expect(note).toContain('KBBI VI')
    expect(note).toContain('GUARD POLISEMI')
    expect(note).toContain('GUARD HOMONIM ANTARBAHASA')
    expect(note).toContain('man.tu')
  })

  it('9. non-regression group affine and sibling: menantu mertua besan ipar semenda sedulur remains intact', () => {
    for (const k of ['menantu', 'mertua', 'besan', 'ipar', 'semenda']) {
      expect(KINSHIP_ALIASES[k]?.kind).toBe('property')
      expect(resolveAlias(k)).not.toBeNull()
    }
    expect(KINSHIP_ALIASES['sedulur']?.kind).toBe('sibling')
  })
})
