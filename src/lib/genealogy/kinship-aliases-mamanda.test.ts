import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'

/**
 * Guard test lemma mamanda (gel42, kind parent-sibling depth 1 national standard,
 * honorific register, test-only).
 * Two first-hand sources 16 Oct 2026: KBBI III mirror kbbi.web.id/mamanda
 * (ma·man·da1 n mamak (for takzim); paman, homograph numbered) plus
 * Wiktionary ID pageid 95382 revid 1218192 via api.php (block Language
 * Indonesia noun honorific mamak (for takzim); paman, reference R:KBBI
 * Daring, rfv flag imported recorded honestly precedent pattern pakde ponakan).
 * Guard: homograph mamanda2 seni theatre rakyat Kalimantan Selatan not
 * mapped, etymology mama plus -nda only note, group paman none
 * diffusion (paman mamak pakde paklik makcik remains its own key), standard
 * national without a qualifier without a region, honorific register pattern adinda.
 * Total map 144 becomes 145.
 */
describe('kinship-aliases mamanda (gel42)', () => {
  const GUARD_KEYS = 145

  it('1. positive: mamanda live kind parent-sibling depth 1', () => {
    const e = KINSHIP_ALIASES['mamanda']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent-sibling')
    expect(e.depth).toBe(1)
    expect(resolveAlias('mamanda')?.kind).toBe('parent-sibling')
  })

  it('2. honorific register, national standard: without a region without a qualifier (pattern makcik + adinda)', () => {
    const e = KINSHIP_ALIASES['mamanda']
    expect(e.register).toBe('hormat')
    expect(e.region).toBeUndefined()
    expect(e.qualifier).toBeUndefined()
  })

  it('3. negation homograph theatre: concept mamanda2 none separate key', () => {
    expect(KINSHIP_ALIASES['mamanda2']).toBeUndefined()
    expect(resolveAlias('seni teater mamanda')).toBeNull()
  })

  it('4. anti-diffusion: paman remains its own key kind same', () => {
    const p = KINSHIP_ALIASES['paman']
    expect(p).toBeDefined()
    expect(p.kind).toBe('parent-sibling')
    expect(p).not.toBe(KINSHIP_ALIASES['mamanda'])
  })

  it('5. anti-diffusion: mamak Minangkabau remains its own key with qualifier', () => {
    const m = KINSHIP_ALIASES['mamak']
    expect(m).toBeDefined()
    expect(m.kind).toBe('parent-sibling')
    expect(m.qualifier).toBe('minangkabau')
  })

  it('6. anti-diffusion: makcik remains its own key national standard similar pattern', () => {
    const mk = KINSHIP_ALIASES['makcik']
    expect(mk).toBeDefined()
    expect(mk.kind).toBe('parent-sibling')
    expect(mk.register).toBeUndefined()
  })

  it('7. anti-diffusion: pakde paklik budhe bude remains intact', () => {
    for (const k of ['pakde', 'paklik', 'budhe', 'bude']) {
      expect(KINSHIP_ALIASES[k]).toBeDefined()
      expect(KINSHIP_ALIASES[k].kind).toBe('parent-sibling')
    }
  })

  it('8. resolveAlias consistent', () => {
    const r = resolveAlias('mamanda')
    expect(r).not.toBeNull()
    expect(r!.depth).toBe(1)
  })

  it('9. order insertion group paman: mamanda between mamak and paman', () => {
    const keys = Object.keys(KINSHIP_ALIASES)
    expect(keys[keys.indexOf('mamanda') - 1]).toBe('mamak')
    expect(keys[keys.indexOf('mamanda') + 1]).toBe('paman')
  })

  it('10. none duplicate and none in blacklist', () => {
    const keys = Object.keys(KINSHIP_ALIASES)
    expect(new Set(keys).size).toBe(keys.length)
    expect(aliasKinds()).toContain('mamanda')
  })

  it('11. etymology only note: no key derivative mama-nda, mama Karo remains intact', () => {
    expect(KINSHIP_ALIASES['nda']).toBeUndefined()
    const m = KINSHIP_ALIASES['mama']
    expect(m).toBeDefined()
    expect(m.kind).toBe('parent-sibling')
    expect(m.region).toBe('Karo')
  })

  it('12. total map exactly 145 and aliasKinds 145 after gel42 (GUARD_KEYS bump 144 becomes 145)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(GUARD_KEYS)
    expect(aliasKinds().length).toBe(GUARD_KEYS)
  })
})
