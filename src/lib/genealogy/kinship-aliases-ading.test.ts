import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, KINSHIP_ALIASES_REGIONAL, aliasKinds, resolveAlias } from './kinship-aliases'

/**
 * Guard test key ading (v253xli, test-only).
 * Two sources SOURCES verified: KBBI III mirror kbbi.web.id/ading
 * accessed 14 Oct 2026 HTTP 200 (ading n cak younger sibling, one lemma none homograph
 * numbered, no label regional) plus Wiktionary ID revid 1292120 via api.php
 * (Indonesian-language block n cak younger sibling, reference R:KBBI Daring, flag rfv recorded
 * honest). Cak register only in the note, without a qualifier, without a region, pattern
 * entry akak.
 * guard cross-language homonym Wiktionary not mapped: block bjn Banjar
 * (younger sibling, adinda), ilo Ilocano, bve Bima, bkr Bakumpai, pse Ogan (younger sibling plus
 * variants adeng, adieng).
 * Sense basis: ading = younger sibling, sibling depth 1, not parent-child.
 * Live entry exists in kinship-aliases.ts sibling cluster near akak, order
 * alphabetical internal map: ading before akak.
 */
describe('kinship-aliases ading (v253xli)', () => {
  it('1. entry ading live: kind sibling, depth 1, without a qualifier, without a region', () => {
    const e = KINSHIP_ALIASES['ading']
    expect(e).toBeDefined()
    expect(e.kind).toBe('sibling')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBeUndefined()
    expect(e.region).toBeUndefined()
  })

  it('2. resolveAlias ading non-null sibling depth 1, not parent-child', () => {
    const r = resolveAlias('ading')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
    expect(r?.kind).not.toBe('parent')
    expect(r?.kind).not.toBe('child')
  })

  it('3. note contains sense basis younger sibling, source ganda, and cak register only in the note', () => {
    const note = KINSHIP_ALIASES['ading'].note ?? ''
    expect(note).toContain('adik')
    expect(note).toContain('sibling depth 1')
    expect(note).toContain('BUKAN parent-child')
    expect(note).toContain('kbbi.web.id/ading')
    expect(note).toContain('1292120')
    expect(note).toContain('cak')
    expect(note).toContain('flag rfv dicatat jujur')
  })

  it('4. guard cross-language homonym Wiktionary: code block bjn ilo bve bkr pse none as key', () => {
    const note = KINSHIP_ALIASES['ading'].note ?? ''
    expect(note).toContain('bjn Banjar')
    expect(note).toContain('ilo Ilocano')
    expect(note).toContain('bve Bima')
    expect(note).toContain('bkr Bakumpai')
    expect(note).toContain('pse Ogan')
    expect(KINSHIP_ALIASES['bjn']).toBeUndefined()
    expect(KINSHIP_ALIASES['ilo']).toBeUndefined()
    expect(KINSHIP_ALIASES['bve']).toBeUndefined()
    expect(KINSHIP_ALIASES['bkr']).toBeUndefined()
    expect(KINSHIP_ALIASES['pse']).toBeUndefined()
    for (const region of Object.keys(KINSHIP_ALIASES_REGIONAL)) {
      expect(KINSHIP_ALIASES_REGIONAL[region]['ading']).toBeUndefined()
    }
  })

  it('5. adeng and adieng variant block pse not a key', () => {
    expect(KINSHIP_ALIASES['adeng']).toBeUndefined()
    expect(KINSHIP_ALIASES['adieng']).toBeUndefined()
    expect(resolveAlias('adeng')).toBeNull()
    expect(resolveAlias('adieng')).toBeNull()
  })

  it('6. non-diffusion: younger sibling remains not key while ading key (revision gel41: bungsu now key sibling own)', () => {
    expect(KINSHIP_ALIASES['adik']).toBeUndefined()
    expect(resolveAlias('adik')).toBeNull()
    expect(KINSHIP_ALIASES['ading']).toBeDefined()
    expect(resolveAlias('ading')?.kind).toBe('sibling')
    expect(resolveAlias('bungsu')?.kind).toBe('sibling')
  })

  it('7. substring misleading in the note kalimbubu not dup key ading', () => {
    const kalimbubu = KINSHIP_ALIASES_REGIONAL['Karo']['kalimbubu']
    expect(kalimbubu).toBeDefined()
    expect(kalimbubu.note).toContain('misleading')
    expect(resolveAlias('misleading')).toBeNull()
    const all = Object.keys(KINSHIP_ALIASES)
    expect(all.filter((k) => k === 'ading')).toHaveLength(1)
  })

  it('8. adinda not separate new key from item this, existing entry hor not touched', () => {
    const adinda = KINSHIP_ALIASES['adinda']
    expect(adinda).toBeDefined()
    expect(adinda.kind).toBe('sibling')
    expect(adinda.depth).toBe(1)
    expect(adinda.region).toBe('hor')
    expect(adinda.register).toBe('hormat')
    const all = Object.keys(KINSHIP_ALIASES)
    expect(all.filter((k) => k === 'adinda')).toHaveLength(1)
    expect(all.filter((k) => k === 'ading')).toHaveLength(1)
  })

  it('9. alphabetical order sibling cluster: ading menempati position before akak', () => {
    const all = Object.keys(KINSHIP_ALIASES)
    expect(all.indexOf('ading')).toBeGreaterThanOrEqual(0)
    expect(all.indexOf('ading')).toBeLessThan(all.indexOf('akak'))
  })

  it('10. non-regression sibling live: akak kak kakang remains old entry unchanged', () => {
    expect(KINSHIP_ALIASES['akak'].kind).toBe('sibling')
    expect(KINSHIP_ALIASES['akak'].qualifier).toBe('cak')
    expect(KINSHIP_ALIASES['kak'].region).toBe('kp')
    expect(KINSHIP_ALIASES['kakang'].region).toBe('Jawa')
    expect(resolveAlias('ading')?.qualifier).toBeUndefined()
  })

  it('11. guard bump total key: Object.keys and aliasKinds exactly 131 after v253xlii putra putri, up from 129 v253xli ading', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('12. note refers contract and normalization uppercase still matches', () => {
    const note = KINSHIP_ALIASES['ading'].note ?? ''
    expect(note).toContain('drafts/kontrak-stg-v253xli-ading-2026-10-14.md')
    expect(resolveAlias('Ading')?.kind).toBe('sibling')
    expect(resolveAlias('  ADING  ')?.kind).toBe('sibling')
  })
})
