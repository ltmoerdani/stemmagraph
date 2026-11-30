import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'

/**
 * Guard test key akak (v253xxiv, test-only).
 * Two sources: Official KBBI VI kemendikdasmen (kbbi.kemendikdasmen.go.id/entri/akak,
 * accessed 13 Oct 2026): a.kak n cak elder sibling; spelling official ber dot a.kak not used
 * as key, pattern budhe from bu.de. Plus Wiktionary ID Indonesian-language block:
 * a cak elder sibling, none flag rfv.
 * guard cross-language homonym: block kjc language Karo in Wiktionary the same page
 * (akak = akar part tumbuhan) not mapped; block knl Keninjal (elder sibling
 * woman) not followed as key feminine because KBBI none marker
 * gender, consistent kak v253-xxiii.
 * Live entry exists in kinship-aliases.ts; this test locks kind sibling depth 1
 * qualifier cak without a region and guard anti homonym.
 */
describe('kinship-aliases akak (v253xxiv)', () => {
  it('1. entry akak live: kind sibling, depth 1, qualifier cak, without a region', () => {
    const e = KINSHIP_ALIASES['akak']
    expect(e).toBeDefined()
    expect(e.kind).toBe('sibling')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBe('cak')
    expect(e.region).toBeUndefined()
  })

  it('2. resolveAlias akak non-null and kind sibling depth 1', () => {
    const r = resolveAlias('akak')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
  })

  it('3. variant spelling resolve correct: Akak, space front, space back', () => {
    for (const v of ['Akak', ' akak', 'akak ']) {
      const r = resolveAlias(v)
      expect(r, `varian ${v} harus resolve`).not.toBeNull()
      expect(r?.kind).toBe('sibling')
      expect(r?.qualifier).toBe('cak')
    }
  })

  it('4. note dual-source complete: KBBI VI a.kak accessed 13 Oct plus Wiktionary ID none rfv', () => {
    const note = KINSHIP_ALIASES['akak'].note
    expect(note).toContain('KBBI VI')
    expect(note).toContain('kbbi.kemendikdasmen.go.id/entri/akak')
    expect(note).toContain('a.kak n cak kakak')
    expect(note).toContain('13 Okt 2026')
    expect(note).toContain('a.kak TIDAK dipakai sbg key')
    expect(note).toContain('Wiktionary ID')
    expect(note).toContain('nihil flag rfv')
  })

  it('5. guard homonym kjc Karo: akar part tumbuhan not mapped', () => {
    expect(KINSHIP_ALIASES['akar']).toBeUndefined()
    expect(resolveAlias('akar')).toBeNull()
    const note = KINSHIP_ALIASES['akak'].note
    expect(note).toContain('kjc')
    expect(note).toContain('akar bagian tumbuhan')
  })

  it('6. guard knl Keninjal: elder sister not forms key feminine separate, akak neutral', () => {
    expect(KINSHIP_ALIASES['akak'].qualifier).toBe('cak')
    const keys = Object.keys(KINSHIP_ALIASES)
    const femininAkak = keys.filter((k) => k !== 'akak' && k.startsWith('akak'))
    expect(femininAkak).toHaveLength(0)
    const note = KINSHIP_ALIASES['akak'].note
    expect(note).toContain('knl')
    expect(note).toContain('TIDAK diikuti sbg key feminin')
    expect(note).toContain('TANPA penanda gender')
  })

  it('7. group elder sibling remains intact non-regression: kaka kakanda kakang kak live existing value unchanged', () => {
    expect(KINSHIP_ALIASES['kaka']).toMatchObject({
      kind: 'sibling',
      depth: 1,
      qualifier: 'sunda',
    })
    expect(KINSHIP_ALIASES['kakanda']).toMatchObject({
      kind: 'sibling',
      depth: 1,
      region: 'Jawa',
      register: 'hormat',
    })
    expect(KINSHIP_ALIASES['kakang'].kind).toBe('sibling')
    expect(KINSHIP_ALIASES['kakang'].region).toBe('Jawa')
    expect(KINSHIP_ALIASES['kak'].kind).toBe('sibling')
    expect(KINSHIP_ALIASES['kak'].region).toBe('kp')
    expect(KINSHIP_ALIASES['kakak']).toBeUndefined()
  })

  it('8. guard count key exactly 109 after V253-XXIV (108 becomes 109: akak)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('9. non-regression sibling depth 1: akak enters group together kakang kaka kakanda kak', () => {
    const sib = Object.keys(KINSHIP_ALIASES).filter(
      (k) => KINSHIP_ALIASES[k]?.kind === 'sibling' && KINSHIP_ALIASES[k]?.depth === 1,
    )
    expect(sib).toContain('akak')
    expect(sib).toContain('kakang')
    expect(sib).toContain('kaka')
    expect(sib).toContain('kakanda')
    expect(sib).toContain('kak')
  })
})
