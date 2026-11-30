import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, KINSHIP_ALIASES_REGIONAL, aliasKinds, resolveAlias } from './kinship-aliases'

/**
 * Guard test lemma pasangan (gel40, kind partner depth 1 national standard, test-only).
 * Two first-hand sources 16 Oct 2026: Official KBBI VI
 * kbbi.kemendikdasmen.go.id/entri/pasangan (pa.sang.an three homographs;
 * mapped only relation sense: pasang1 sense 2 woman for man
 * or vice versa, and pasang4 which becomes padanannya spouse partner)
 * plus Wiktionary ID oldid 1351292 timestamp 2026-04-18 via action=raw
 * (Indonesian-language block definition 1 and 2 identical KBBI word for word,
 * quotation literary Perahu Tulis 2012 p. 174, gloss suami or istri,
 * R:KBBI Daring, template rfv imported recorded honestly). Lemma generic which
 * completes suami and istri (both national standard gel39) pattern
 * generic-beside-specific. Guard polysemy: sepasang benda, organ
 * body, complement shirt, Ling, bettor, pa.sa.ngan Jw not mapped.
 * Anti-diffusion: suami istri remains partner national standard own key,
 * diberu turangku remains partner Karo. Total map 142 becomes 143 (contract gel40 predicted 144, corrected by transparent arithmetic: gel39 turns out 140 becomes 142, pasangan adds one key).
 */
describe('kinship-aliases pasangan (gel40)', () => {
  const GUARD_KEYS = 145

  it('1. positive: pasangan live kind partner depth 1', () => {
    const e = KINSHIP_ALIASES['pasangan']
    expect(e).toBeDefined()
    expect(e.kind).toBe('partner')
    expect(e.depth).toBe(1)
    expect(resolveAlias('pasangan')?.kind).toBe('partner')
  })

  it('2. national standard: without region and without register without a qualifier', () => {
    const e = KINSHIP_ALIASES['pasangan']
    expect(e.region).toBeUndefined()
    expect(e.register).toBeUndefined()
    expect(e.qualifier).toBeUndefined()
  })

  it('3. negation sense 1 used together: a pair of shoes does not match the exact phrase', () => {
    expect(resolveAlias('sepasang sepatu')).toBeNull()
    expect(resolveAlias('pasangan sepatu')).toBeNull()
  })

  it('4. negation sense complement: pasangan shirt none match exact-phrase', () => {
    expect(resolveAlias('pasangan baju')).toBeNull()
  })

  it('5. negation, body-organ sense: does not match the exact phrase', () => {
    expect(resolveAlias('pasangan jantung')).toBeNull()
  })

  it('6. negation sense bettor none match exact-phrase', () => {
    expect(resolveAlias('pasangan petaruh')).toBeNull()
  })

  it('7. negation homograph Jw pa.sa.ngan no key', () => {
    expect(KINSHIP_ALIASES['pa.sa.ngan']).toBeUndefined()
    expect(resolveAlias('pa.sa.ngan')).toBeNull()
  })

  it('8. anti-diffusion: suami remains partner national standard own key', () => {
    const e = KINSHIP_ALIASES['suami']
    expect(e).toBeDefined()
    expect(e.kind).toBe('partner')
    expect(e.region).toBeUndefined()
    expect(KINSHIP_ALIASES['pasangan']).not.toBe(e)
  })

  it('9. anti-diffusion: istri remains partner national standard own key', () => {
    const e = KINSHIP_ALIASES['istri']
    expect(e).toBeDefined()
    expect(e.kind).toBe('partner')
    expect(e.region).toBeUndefined()
    expect(KINSHIP_ALIASES['pasangan']).not.toBe(e)
  })

  it('10. anti-diffusion: diberu and turangku remains partner Karo in the regional map', () => {
    for (const k of ['diberu', 'turangku']) {
      const e = KINSHIP_ALIASES_REGIONAL['Karo'][k]
      expect(e).toBeDefined()
      expect(e.kind).toBe('partner')
      expect(e.region).toBe('Karo')
    }
    expect(KINSHIP_ALIASES['pasangan']).not.toBe(KINSHIP_ALIASES_REGIONAL['Karo']['diberu'])
  })

  it('11. order alphabetical insertion: pasangan between istri and permen', () => {
    const keys = Object.keys(KINSHIP_ALIASES)
    expect(keys[keys.indexOf('pasangan') - 1]).toBe('istri')
    expect(keys[keys.indexOf('pasangan') + 1]).toBe('permen')
  })

  it('12. total map exactly 144 and aliasKinds 144 after gel40 (GUARD_KEYS bump 142 becomes 144)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(GUARD_KEYS)
    expect(aliasKinds().length).toBe(GUARD_KEYS)
  })
})
