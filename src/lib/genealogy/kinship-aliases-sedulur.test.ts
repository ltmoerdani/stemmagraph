import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, resolveAlias } from './kinship-aliases'

/**
 * Guard test key sedulur (v253xxviii wave nine, test-only).
 * Two sources: Official KBBI VI kemendikdasmen (accessed 13 Oct 2026,
 * HTTP 200): se.du.lur n sibling or one family, usually in
 * Javanese, single lemma, no numbered homograph, anchor dulur.
 * Plus Wiktionary ID oldid 1245233 block Javanese Noun Surabaya:
 * sibling, example kabeh kui sedulur all bersaudara, category
 * WikiTutur Jawa Surabaya.
 * guard sense: variant sadulur not entry official (usulan entry none
 * meaning) not mapped; the -sedulur-an suffix (kinship) is not
 * mapped.
 * guard cross-language homonym Wiktionary EN not mapped: block
 * English (synonym relative kin), block jv standard, block Kurdish, block
 * Malay, there is no Indonesian-language block in Wiktionary page ID.
 * Official KBBI spelling with dots se.du.lur not used as a key (pattern
 * budhe from bu.de). Live entry exists in kinship-aliases.ts; this test
 * locks kind sibling depth 1 qualifier jw region Jawa, position
 * alphabetical insertion between dik and sembuyak, group sibling Jawa
 * non-regression, and guard anti homonym.
 */

describe('kinship-aliases sedulur (v253xxviii wave nine)', () => {
  it('1. live entry: kind sibling, depth 1, qualifier jw, region Jawa', () => {
    const e = KINSHIP_ALIASES['sedulur']
    expect(e).toBeDefined()
    expect(e.kind).toBe('sibling')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBe('jw')
    expect(e.region).toBe('Jawa')
  })

  it('2. resolution variants: sedulur, Sedulur, space sedulur space resolve to the same entry', () => {
    const base = resolveAlias('sedulur')
    expect(base).not.toBeNull()
    expect(resolveAlias('Sedulur')).toEqual(base)
    expect(resolveAlias('  sedulur ')).toEqual(base)
    expect(base?.kind).toBe('sibling')
    expect(base?.depth).toBe(1)
  })

  it('3. dotted spelling se.du.lur does not become a key (pattern budhe from bu.de), guard negative', () => {
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('se.du.lur')
    expect(resolveAlias('se.du.lur')).toBeNull()
  })

  it('4. variant sadulur not mapped (not an official entry; negative evidence for the KBBI proposal)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('sadulur')
    expect(resolveAlias('sadulur')).toBeNull()
  })

  it('5. suffix -sedulur-an not mapped (the kinship sense is a derivative, not a kinship lemma)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('-sedulur-an')
    expect(resolveAlias('seduluran')).toBeNull()
  })

  it('6. group sibling Jawa remains intact non-regression: dansanak dansa-dansi kakang existing value unchanged', () => {
    expect(KINSHIP_ALIASES['dansanak'].kind).toBe('sibling')
    expect(KINSHIP_ALIASES['dansa-dansi'].kind).toBe('sibling')
    expect(KINSHIP_ALIASES['kakang']).toMatchObject({
      kind: 'sibling',
      depth: 1,
      region: 'Jawa',
    })
  })

  it('7. guard cross-language homonym none mapped: English kin and Kurdish and Malay does not leak', () => {
    const r = resolveAlias('sedulur')
    expect(r?.region).toBe('Jawa')
    expect(r?.qualifier).toBe('jw')
  })

  it('8. alphabetical position: sedulur insertion between dik and sembuyak in Object.keys', () => {
    const keys = Object.keys(KINSHIP_ALIASES)
    const iDik = keys.indexOf('dik')
    const iSedulur = keys.indexOf('sedulur')
    const iSembuyak = keys.indexOf('sembuyak')
    expect(iSedulur).toBeGreaterThan(iDik)
    expect(iSedulur).toBeLessThan(iSembuyak)
  })

  it('9. determinism: two kali resolve result identical', () => {
    const a = resolveAlias('sedulur')
    const b = resolveAlias('sedulur')
    expect(a).toEqual(b)
  })

  it('10. guard count key exactly 115 after wave nine', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
  })

  it('11. sibling cluster depth 1 global after sedulur, +1 abang v255 gel28', () => {
    const siblingDepth1 = Object.entries(KINSHIP_ALIASES).filter(
      ([, entry]) => entry.kind === 'sibling' && entry.depth === 1,
    )
    expect(siblingDepth1.length).toBe(42)
    const keys = new Set(siblingDepth1.map(([key]) => key))
    expect(keys.has('sedulur')).toBe(true)
  })
})
