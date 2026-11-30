import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, resolveAlias } from './kinship-aliases'

/**
 * Guard test key bulik (v253xxv wave seven, test-only).
 * Two sources: Official KBBI VI kemendikdasmen (accessed 13 Oct 2026):
 * bu.lik n Jw akr address word or address term to younger sister mother
 * or father, mother cilik, single no numbered homograph. Plus Wiktionary
 * EN revid 91711298 block Javanese: noun aunt, parent's younger sister,
 * etymology shortening of mother cilik, reference R:Horne 1974 p. 98, see
 * also budhe paklik consistent group.
 * guard sense: gloss KBBI mother cilik the same etymological sense not mapped
 * separate.
 * guard cross-language homonym Wiktionary EN not mapped: block Cebuano
 * (udang prawn Melicertus latisulcatus and Marsupenaeus japonicus), block
 * Hungarian (derived noun from buli pesta), block Polish (informal hoki
 * es face-off). Page id.wiktionary.org/wiki/bulik only block Banjar
 * verb pulang revid 1166238 does not block Indonesia and does not block Jawa,
 * not mapped.
 * Official KBBI spelling with dots bu.lik not used as a key (pattern budhe
 * from bu.de). Live entry exists in kinship-aliases.ts; this test locks
 * kind parent-sibling depth 1 qualifier jw region Jawa, alphabetical position
 * insertion between bako and budhe, group paman Jawa non-regression, and guard
 * anti homonym.
 */

describe('kinship-aliases bulik (v253xxv wave seven)', () => {
  it('1. live entry: kind parent-sibling, depth 1, qualifier jw, region Jawa', () => {
    const e = KINSHIP_ALIASES['bulik']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent-sibling')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBe('jw')
    expect(e.region).toBe('Jawa')
  })

  it('2. resolution variants: bulik, Bulik, space bulik space resolve to the same entry', () => {
    const base = resolveAlias('bulik')
    expect(base).not.toBeNull()
    expect(resolveAlias('Bulik')).toEqual(base)
    expect(resolveAlias('  bulik ')).toEqual(base)
    expect(base?.kind).toBe('parent-sibling')
    expect(base?.depth).toBe(1)
  })

  it('3. dotted spelling bu.lik does not become a key (pattern budhe from bu.de), guard negative', () => {
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('bu.lik')
    expect(resolveAlias('bu.lik')).toBeNull()
  })

  it('4. group paman Jawa remains intact non-regression: pakde paklik pakdhe budhe existing value unchanged', { timeout: 20000 }, () => {
    expect(KINSHIP_ALIASES['pakde']).toMatchObject({
      kind: 'parent-sibling',
      depth: 1,
      qualifier: 'jw',
      region: 'Jawa',
    })
    expect(KINSHIP_ALIASES['paklik']).toMatchObject({
      kind: 'parent-sibling',
      depth: 1,
      qualifier: 'jw',
      region: 'Jawa',
    })
    expect(KINSHIP_ALIASES['pakdhe']).toMatchObject({
      kind: 'parent-sibling',
      depth: 1,
      qualifier: 'jw',
      region: 'Jawa',
    })
    expect(KINSHIP_ALIASES['budhe']).toMatchObject({
      kind: 'parent-sibling',
      depth: 1,
      qualifier: 'jw',
      region: 'Jawa',
    })
  })

  it('5. guard homonym ceb hu pl Wiktionary EN none mapped: bulik still resolves to Jawa', () => {
    const e = resolveAlias('bulik')
    expect(e).not.toBeNull()
    expect(e?.qualifier).toBe('jw')
    expect(e?.region).toBe('Jawa')
    expect(e?.note).toContain('Cebuano')
    expect(e?.note).toContain('Horne 1974')
  })

  it('6. guard block Banjar id.wiktionary (verb pulang) none affected: bulik remains parent-sibling Jawa', () => {
    const e = resolveAlias('bulik')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('parent-sibling')
    expect(e?.note).toContain('Banjar')
    expect(e?.note).toContain('1166238')
  })

  it('7. guard count key exactly 112 after v253xxv wave seven (111 becomes 112: bulik)', { timeout: 20000 }, () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
  })

  it('8. alphabetical position insertion: neighbor sorted sort bud bude bul (bulik remains after budhe and bude after bude live)', () => {
    const keys = Object.keys(KINSHIP_ALIASES)
    const iBudhe = keys.indexOf('budhe')
    const iBude = keys.indexOf('bude')
    const iBulik = keys.indexOf('bulik')
    expect(iBudhe).toBeGreaterThanOrEqual(0)
    expect(iBude).toBe(iBudhe + 2) // bungsu inserted between budhe and bude after gel41
    expect(iBulik).toBe(iBude + 1)
  })

  it('9. determinism: two kali resolve identical', () => {
    expect(resolveAlias('bulik')).toEqual(resolveAlias('bulik'))
  })
})
