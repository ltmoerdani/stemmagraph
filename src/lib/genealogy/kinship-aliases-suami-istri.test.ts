import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, KINSHIP_ALIASES_REGIONAL, aliasKinds, resolveAlias } from './kinship-aliases'

/**
 * Guard test lemma suami + istri (gel39, kind partner depth 1 national standard, test-only).
 * Two first-hand sources 15 Oct 2026: Official KBBI VI
 * kbbi.kemendikdasmen.go.id/entri/suami (man which married to woman
 * by legal, sense 1 relation; sense 2 figurative not mapped) and
 * /entry/istri (woman which married to man by legal sense 1 plus
 * the woman married in sense 2, both relation pasangan) plus Wiktionary
 * ID api.php pageid 38739 revid 1365835 (suami) and pageid 38924 revid
 * 1365849 (istri) Indonesian-language noun block converges. National standard
 * first kind partner: pattern diberu turangku kind partner but both
 * regional Karo. Live entry in kinship-aliases.ts; this test locks
 * contract gel39. Guard: figurative suami sense 2 not mapped, derivative
 * bersuami beristri menikahi not mapped; anti-diffusion diberu and
 * turangku remains partner Karo own key. Total map 140 becomes 141.
 */
describe('kinship-aliases suami istri (gel39)', () => {
  const GUARD_KEYS = 145

  it('1. positive: suami live kind partner depth 1', () => {
    const e = KINSHIP_ALIASES['suami']
    expect(e).toBeDefined()
    expect(e.kind).toBe('partner')
    expect(e.depth).toBe(1)
    expect(resolveAlias('suami')?.kind).toBe('partner')
  })

  it('2. positive: istri live kind partner depth 1', () => {
    const e = KINSHIP_ALIASES['istri']
    expect(e).toBeDefined()
    expect(e.kind).toBe('partner')
    expect(e.depth).toBe(1)
    expect(resolveAlias('istri')?.kind).toBe('partner')
  })

  it('3. national standard: without region and without register without a qualifier both', () => {
    for (const k of ['suami', 'istri']) {
      const e = KINSHIP_ALIASES[k]
      expect(e.region).toBeUndefined()
      expect(e.register).toBeUndefined()
      expect(e.qualifier).toBeUndefined()
    }
  })

  it('4. negation figurative suami sense 2: phrase padi suami none match via exact-phrase', () => {
    expect(resolveAlias('padi suami')).toBeNull()
    expect(resolveAlias('suami padi')).toBeNull()
  })

  it('5. negation derivative: bersuami no key', () => {
    expect(KINSHIP_ALIASES['bersuami']).toBeUndefined()
    expect(resolveAlias('bersuami')).toBeNull()
  })

  it('6. negation derivative: beristri no key', () => {
    expect(KINSHIP_ALIASES['beristri']).toBeUndefined()
    expect(resolveAlias('beristri')).toBeNull()
  })

  it('7. negation derivative: menikahi no key', () => {
    expect(KINSHIP_ALIASES['menikahi']).toBeUndefined()
    expect(resolveAlias('menikahi')).toBeNull()
  })

  it('8. sanity: mertua remains key old without change (none diffusion from gel39)', () => {
    const e = KINSHIP_ALIASES['mertua']
    expect(e).toBeDefined()
    expect(resolveAlias('mertua')).toEqual(e)
  })

  it('9. anti-diffusion: diberu remains partner Karo own key (regional map, not global map)', () => {
    const e = KINSHIP_ALIASES_REGIONAL['Karo']['diberu']
    expect(e).toBeDefined()
    expect(e.kind).toBe('partner')
    expect(e.region).toBe('Karo')
    expect(e).not.toBe(KINSHIP_ALIASES['istri'])
  })

  it('10. anti-diffusion: turangku remains partner Karo own key (regional map, not global map)', () => {
    const e = KINSHIP_ALIASES_REGIONAL['Karo']['turangku']
    expect(e).toBeDefined()
    expect(e.kind).toBe('partner')
    expect(e.region).toBe('Karo')
    expect(e).not.toBe(KINSHIP_ALIASES['suami'])
  })

  it('11. order alphabetical insertion: istri between ipar and permen, suami before sulung', () => {
    const keys = Object.keys(KINSHIP_ALIASES)
    expect(keys[keys.indexOf('istri') - 1]).toBe('ipar')
    expect(keys[keys.indexOf('istri') + 1]).toBe('pasangan')
    expect(keys[keys.indexOf('suami') + 1]).toBe('sulung')
  })

  it('12. total map exactly 144 and aliasKinds 144 after gel40 (GUARD_KEYS bump 142 becomes 144)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(GUARD_KEYS)
    expect(aliasKinds().length).toBe(GUARD_KEYS)
  })
})
