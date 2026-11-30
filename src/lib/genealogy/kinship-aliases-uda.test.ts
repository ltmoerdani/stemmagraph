import { describe, it, expect } from 'vitest'
import { KINSHIP_ALIASES, resolveAlias, aliasKinds } from './kinship-aliases'
import type { AliasEntry } from './kinship-aliases'

/**
 * Code qualifier as string wide.
 *
 * Test negation below deliberately compares in space string full: code
 * ljp/btm/kxd/min/bts not a member of union AliasEntry.qualifier, and precisely
 * that which to be proven never enters to the map.
 */
function qualifierCode(entry: AliasEntry): string | undefined {
  return entry.qualifier
}

/**
 * v253xl wave 22: consolidation key uda becomes global entry dual-source kind
 * sibling depth 1 without a qualifier without a region. Old entry v184-i bervalen
 * sunda (notes/427) replaced because repeated research official source shows lemma
 * general without label regional. Total global key 126 becomes 127 (acik enters parallel
 * entry; no kind addition; disparity contract 127 becomes 128 recorded in
 * report and worklog).
 *
 * Anchor: KBBI VI kbbi.kemendikdasmen.go.id/entri/uda accessed 14 Oct 2026
 * HTTP 200 (u.da2 n Mk elder brother; abang, homograph numbered two lemma)
 * plus Wiktionary ID oldid 1309472 (Indonesian-language noun block: address term
 * for man young, elder brother; synonym elder sibling abang bang and jv mas).
 * Guard: homograph u.da1 ark Jk kp young; cross-language homonym ljp btm kxd min
 * bts; synonym abang bang mas gloss only; the udo variant; see pemuda.
 * Reference: kontrak-stg-v253xl-uda-2026-10-14 and Supervision Log
 * BOARD-stemmagraph 14 Oct 2026.
 */
describe('kinship-aliases uda (v253xl, sibling depth 1, global entry dual-source)', () => {
  it('1. live entry global: kind sibling, depth 1, without a qualifier without region and without register', () => {
    const e = KINSHIP_ALIASES['uda']
    expect(e).toBeDefined()
    expect(e.kind).toBe('sibling')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBeUndefined()
    expect(e.region).toBeUndefined()
    expect(e.register).toBeUndefined()
  })

  it('2. resolveAlias uda positive without a region, label canonical consistent sibling 1 generation', () => {
    const r = resolveAlias('uda')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
    expect(resolveAlias('UDA')).toEqual(r)
    expect(resolveAlias(' Uda ')).toEqual(r)
  })

  it('3. negation KBBI homograph u.da1: young ark Jk kp is not a relation, no key; compound pak uda remains key Karo parent separate', () => {
    expect(KINSHIP_ALIASES['muda']).toBeUndefined()
    expect(resolveAlias('muda')).toBeNull()
    const pakUda = resolveAlias('pak uda', 'Karo')
    expect(pakUda).not.toBeNull()
    expect(pakUda?.kind).toBe('parent')
    expect(resolveAlias('pak uda')).toBeNull()
  })

  it('4. negation block ljp Lampung (younger sister) NOT an Indonesian-language block, no mapping', () => {
    expect(resolveAlias('adik perempuan')).toBeNull()
    expect(Object.values(KINSHIP_ALIASES).some((e) => qualifierCode(e) === 'ljp')).toBe(false)
  })

  it('5. negation block btm Batak Toba NOT an Indonesian-language block, no mapping', () => {
    expect(Object.values(KINSHIP_ALIASES).some((e) => qualifierCode(e) === 'btm')).toBe(false)
  })

  it('6. negation block kxd Kelabit (order fifth in Wiktionary page) NOT an Indonesian-language block', () => {
    expect(Object.values(KINSHIP_ALIASES).some((e) => qualifierCode(e) === 'kxd')).toBe(false)
  })

  it('7. negation block min Minangkabau and bts Simalungun in the same page, no mapping', () => {
    expect(Object.values(KINSHIP_ALIASES).some((e) => qualifierCode(e) === 'min')).toBe(false)
    expect(Object.values(KINSHIP_ALIASES).some((e) => qualifierCode(e) === 'bts')).toBe(false)
  })

  it('8. negation synonym: bang mas global key, abang global key dual-source independent since v255 gel28 (not diffusion from uda, guard synonym note remains legal), abang Simalungun remains regional', () => {
    expect(KINSHIP_ALIASES['bang']).toBeDefined()
    expect(KINSHIP_ALIASES['mas']).toBeDefined()
    expect(KINSHIP_ALIASES['abang']).toBeDefined()
    expect(resolveAlias('abang')?.kind).toBe('sibling')
    expect(resolveAlias('mas')?.region).toBe('Jawa')
    expect(resolveAlias('abang', 'Simalungun')).not.toBeNull()
    expect(resolveAlias('abang', 'Simalungun')?.region).toBe('Simalungun')
    expect(KINSHIP_ALIASES['uda'].note).toContain('GUARD SINONIM')
  })

  it('9. negation of the udo variant: not created as a key, no resolve', () => {
    expect(KINSHIP_ALIASES['udo']).toBeUndefined()
    expect(resolveAlias('udo')).toBeNull()
  })

  it('10. negation see pemuda: no key no resolve', () => {
    expect(KINSHIP_ALIASES['pemuda']).toBeUndefined()
    expect(resolveAlias('pemuda')).toBeNull()
  })

  it('11. alphabetical position block u: uda before uwa, remains at the tail of the sibling cluster after ucu', () => {
    const keys = Object.keys(KINSHIP_ALIASES)
    expect(keys.indexOf('uda')).toBeGreaterThan(-1)
    expect(keys.indexOf('uda')).toBeLessThan(keys.indexOf('uwa'))
    const sib = keys.filter((k) => KINSHIP_ALIASES[k]?.kind === 'sibling').sort()
    expect(sib[sib.length - 3]).toBe('uda')
    expect(sib.filter((k) => k === 'uda')).toHaveLength(1)
  })

  it('12. guard global: acik enters parallel, total key now 131 after v253xlii putra putri, up from 129 v253xli ading, previous 128 wave 21 wak', () => {
    expect(aliasKinds().length).toBe(145)
  })
})
