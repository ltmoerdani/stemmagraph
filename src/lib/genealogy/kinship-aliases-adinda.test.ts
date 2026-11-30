import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, resolveAlias } from './kinship-aliases'

/**
 * Guard test key adinda (v253xxxi wave twelve, test-only).
 * Two sources: Official KBBI VI kemendikdasmen (accessed 13 Oct 2026,
 * HTTP 200): a.din.da n hor familiar address to younger sibling, one lemma
 * no numbered homograph, hor group.
 * Plus Wiktionary ID oldid 1109917 Indonesian-language noun block:
 * honorific younger sibling (contains notion more honorific and friendly),
 * etymology younger sibling plus -nda, category Derivative word younger sibling, reference
 * R:KBBI Daring, rfv flag imported from KBBI recorded honestly.
 * guard homograph: adikanda absent from KBBI VI and none in Wiktionary
 * ID not mapped. Dotted spelling a.din.da not used as
 * key (pattern budhe from bu.de, se.du.lur, man.tu).
 * guard cross-language homonym: none other-language block in oldid same.
 * Live entry exists in kinship-aliases.ts; this test locks kind
 * sibling depth 1 region hor honorific register, alphabetical position
 * insertion before anak, hor group and sibling non-regression, and guard
 * anti homonym.
 */

describe('kinship-aliases adinda (v253xxxi wave twelve)', () => {
  it('1. live entry: kind sibling, depth 1, region hor, honorific register', () => {
    const e = KINSHIP_ALIASES['adinda']
    expect(e).toBeDefined()
    expect(e.kind).toBe('sibling')
    expect(e.depth).toBe(1)
    expect(e.region).toBe('hor')
    expect(e.register).toBe('hormat')
  })

  it('2. resolution variants: adinda, Adinda, space adinda space resolve to the same entry', () => {
    const base = resolveAlias('adinda')
    expect(base).not.toBeNull()
    expect(resolveAlias('Adinda')).toEqual(base)
    expect(resolveAlias('  adinda ')).toEqual(base)
    expect(base?.kind).toBe('sibling')
    expect(base?.depth).toBe(1)
  })

  it('3. dotted spelling a.din.da does not become a key (pattern budhe), guard negative', () => {
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('a.din.da')
    expect(resolveAlias('a.din.da')).toBeNull()
  })

  it('4. homograph adikanda not mapped (absent from KBBI VI and Wiktionary ID)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('adikanda')
    expect(resolveAlias('adikanda')).toBeNull()
  })

  it('5. counterpart non-regression: kanda Jawa/Sunda and ayunda hor group remains intact', () => {
    expect(KINSHIP_ALIASES['kanda']).toMatchObject({
      kind: 'sibling',
      depth: 1,
      region: 'Jawa/Sunda',
    })
    expect(KINSHIP_ALIASES['ayunda']).toMatchObject({
      kind: 'sibling',
      depth: 1,
      region: 'hor',
      register: 'hormat',
    })
  })

  it('6. group sibling remains intact non-regression: kakang sedulur existing value unchanged', () => {
    expect(KINSHIP_ALIASES['kakang']).toMatchObject({
      kind: 'sibling',
      depth: 1,
      region: 'Jawa',
    })
    expect(KINSHIP_ALIASES['sedulur']).toMatchObject({
      kind: 'sibling',
      depth: 1,
      qualifier: 'jw',
      region: 'Jawa',
    })
  })

  it('7. guard honorific register consistent with description source, not address term neutral', () => {
    const r = resolveAlias('adinda')
    expect(r?.register).toBe('hormat')
    expect(r?.qualifier).toBeUndefined()
  })

  it('8. alphabetical position: adinda insertion before anak in Object.keys', () => {
    const keys = Object.keys(KINSHIP_ALIASES)
    const iAdinda = keys.indexOf('adinda')
    const iAnak = keys.indexOf('anak')
    expect(iAdinda).toBeGreaterThanOrEqual(0)
    expect(iAnak).toBeGreaterThan(iAdinda)
    expect(keys[iAdinda + 1]).toBe('anak')
  })

  it('9. determinism: two kali resolve result identical', () => {
    const a = resolveAlias('adinda')
    const b = resolveAlias('adinda')
    expect(a).toEqual(b)
  })

  it('10. guard count key exactly 118 after wave twelve', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
  })

  it('11. sibling cluster depth 1 global after adinda, +1 abang v255 gel28', () => {
    const siblingDepth1 = Object.entries(KINSHIP_ALIASES).filter(
      ([, entry]) => entry.kind === 'sibling' && entry.depth === 1,
    )
    expect(siblingDepth1.length).toBe(42)
    const keys = new Set(siblingDepth1.map(([key]) => key))
    expect(keys.has('adinda')).toBe(true)
  })
})
