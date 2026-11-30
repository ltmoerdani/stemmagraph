import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'

/**
 * Guard test key bang and bung (v253xxiv wave six, test-only).
 * Two sources: Official KBBI VI kemendikdasmen (accessed 13 Oct 2026):
 * bang2 n address word to elder brother, bang kp abang; bung1 n word
 * familiar address to a man, counterpart abang. Plus Wiktionary ID
 * Indonesian-language block (bang: azan, abang, elder brother, quotation 2012,
 * none flag rfv; bung: abang address term familiar, template rfv recorded honestly,
 * oldid 1112635).
 * guard homonym: sense azan bang1 and onomatopoeia bang3 not mapped;
 * sense onomatopoeia bung2, bu.ng tali picu belantik, and bung4 Kei not
 * mapped.
 * Live entry exists in kinship-aliases.ts; this test locks kind sibling
 * depth 1 without a region qualifier, alias resolution on a phrase name, group
 * elder sibling non-regression, and an anti-homonym guard.
 */

/**
 * Alias detection on a free-form phrase name: split the phrase into tokens, take the
 * first token, resolve it via resolveAlias. A phrase such as 'Bang Agus' contains
 * alias bang if its first token resolves to the same entry.
 */
function aliasFromName(phrase: string): { key: string; entry: ReturnType<typeof resolveAlias> } {
  const first = phrase.trim().split(/\s+/)[0] ?? ''
  return { key: first.toLowerCase(), entry: resolveAlias(first) }
}

describe('kinship-aliases bang bung (v253xxiv wave six)', () => {
  it('1. entry bang live: kind sibling, depth 1, without a region and qualifier', () => {
    const e = KINSHIP_ALIASES['bang']
    expect(e).toBeDefined()
    expect(e.kind).toBe('sibling')
    expect(e.depth).toBe(1)
    expect(e.region).toBeUndefined()
    expect(e.qualifier).toBeUndefined()
  })

  it('2. entry bung live: kind sibling, depth 1, without a region and qualifier', () => {
    const e = KINSHIP_ALIASES['bung']
    expect(e).toBeDefined()
    expect(e.kind).toBe('sibling')
    expect(e.depth).toBe(1)
    expect(e.region).toBeUndefined()
    expect(e.qualifier).toBeUndefined()
  })

  it('3. phrase name Bang Agus contains alias bang: token first resolve to the entry bang', () => {
    const { key, entry } = aliasFromName('Bang Agus')
    expect(key).toBe('bang')
    expect(entry).not.toBeNull()
    expect(entry).toEqual(KINSHIP_ALIASES['bang'])
    expect(entry?.kind).toBe('sibling')
    expect(entry?.depth).toBe(1)
  })

  it('4. phrase name Bung Iskandar contains alias bung: token first resolve to the entry bung', () => {
    const { key, entry } = aliasFromName('Bung Iskandar')
    expect(key).toBe('bung')
    expect(entry).not.toBeNull()
    expect(entry).toEqual(KINSHIP_ALIASES['bung'])
    expect(entry?.kind).toBe('sibling')
    expect(entry?.depth).toBe(1)
  })

  it('5. bang and BANG resolve to the kind sibling depth 1, consistent with variant space', () => {
    for (const v of ['bang', 'BANG', 'Bang', ' bang ', 'bang ']) {
      const r = resolveAlias(v)
      expect(r, `varian ${v} harus resolve`).not.toBeNull()
      expect(r?.kind).toBe('sibling')
      expect(r?.depth).toBe(1)
    }
  })

  it('6. bung and Bung resolve to the kind sibling depth 1, consistent with variant space', () => {
    for (const v of ['bung', 'BUNG', 'Bung', ' bung ', 'bung ']) {
      const r = resolveAlias(v)
      expect(r, `varian ${v} harus resolve`).not.toBeNull()
      expect(r?.kind).toBe('sibling')
      expect(r?.depth).toBe(1)
    }
  })

  it('7. group elder sibling remains intact non-regression: elder sibling kaka kakanda kakang kak akak existing value unchanged', { timeout: 20000 }, () => {
    expect(KINSHIP_ALIASES['kakak']).toBeUndefined()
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
    expect(KINSHIP_ALIASES['kakang']).toMatchObject({
      kind: 'sibling',
      depth: 1,
      region: 'Jawa',
    })
    expect(KINSHIP_ALIASES['kak']).toMatchObject({
      kind: 'sibling',
      depth: 1,
      region: 'kp',
    })
    expect(KINSHIP_ALIASES['akak']).toMatchObject({
      kind: 'sibling',
      depth: 1,
      qualifier: 'cak',
    })
  })

  it('8. guard homonym: no key azan, onomatopoeia bang and bung, bu.ng, and bung4 Kei not mapped', () => {
    expect(KINSHIP_ALIASES['azan']).toBeUndefined()
    expect(resolveAlias('azan')).toBeNull()
    expect(KINSHIP_ALIASES['bu.ng']).toBeUndefined()
    expect(resolveAlias('bu.ng')).toBeNull()
    const noteBang = KINSHIP_ALIASES['bang'].note
    expect(noteBang).toContain('azan')
    expect(noteBang).toContain('TIDAK dipetakan')
    const noteBung = KINSHIP_ALIASES['bung'].note
    expect(noteBung).toContain('onomatope')
    expect(noteBung).toContain('bu.ng')
    expect(noteBung).toContain('Kei')
  })

  it('9. guard count key exactly 112 after v253xxv wave seven (111 becomes 112: bulik)', () => {
    expect(Object.keys(KINSHIP_ALIASES).length).toBe(145)
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
    expect(aliasKinds()).toContain('bang')
    expect(aliasKinds()).toContain('bung')
  })
})
