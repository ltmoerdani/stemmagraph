import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'

/**
 * Guard test key raka (v253xxxv wave sixteen, test-only).
 * Two sources (PM contract 14 Oct 2026): KBBI III mirror
 * kbbi.web.id/raka accessed 14 Oct 2026 HTTP 200: ra-ka1 n 1 Jw
 * elder brother; 2 designation to student senior on era
 * perploncoan. Plus Wiktionary ID via api.php: block Language
 * Indonesia noun elder brother plus designation student senior
 * era perploncoan, block adj retak homograph, reference R:KBBI
 * Daring, rfv flag imported from KBBI recorded honestly precedent pattern
 * empok yayu.
 * guard POLYSEMY KBBI: sense 2 designation student senior
 * perploncoan not mapped as a separate key because designation
 * pergaulan not a kinship relation.
 * guard homograph: adj retak not mapped, raka2 and spelling
 * ber dot ra.ka not created as key (pattern budhe bu.de).
 * Live entry exists in kinship-aliases.ts; this test locks kind
 * sibling depth 1 region Jawa, resolution variants, alphabetical position
 * insertion in ujung block masculine elder brother between kakanda and
 * engkoh, group sibling non-regression, determinism, guard count
 * 126, and sibling cluster depth 1 now 37.
 */

describe('kinship-aliases raka (v253xxxv wave sixteen)', () => {
  it('1. live entry: kind sibling, depth 1, region Jawa', () => {
    const e = KINSHIP_ALIASES['raka']
    expect(e).toBeDefined()
    expect(e.kind).toBe('sibling')
    expect(e.depth).toBe(1)
    expect(e.region).toBe('Jawa')
  })

  it('2. resolution variants: raka, Raka, space raka space resolve to the same entry', () => {
    const base = resolveAlias('raka')
    expect(base).not.toBeNull()
    expect(resolveAlias('Raka')).toEqual(base)
    expect(resolveAlias('  raka ')).toEqual(base)
    expect(base?.kind).toBe('sibling')
    expect(base?.depth).toBe(1)
  })

  it('3. spelling official ber dot ra.ka does not become a key (pattern budhe from bu.de), guard negative', () => {
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('ra.ka')
    expect(resolveAlias('ra.ka')).toBeNull()
  })

  it('4. sense 2 KBBI designation student senior perploncoan does not become separate key, which mapped sense 1 elder brother', () => {
    const r = resolveAlias('raka')
    expect(r?.kind).toBe('sibling')
    expect(r?.note).toContain('perploncoan TIDAK jadi key terpisah')
  })

  it('5. homograph adj retak not mapped, raka2 does not become a key, guard negative', () => {
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('retak')
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('raka2')
    expect(resolveAlias('retak')).toBeNull()
    const r = resolveAlias('raka')
    expect(r?.note).toContain('adj retak TIDAK dipetakan')
  })

  it('6. non-regression: block masculine elder brother Jawa remains intact', () => {
    expect(KINSHIP_ALIASES['kangmas']).toMatchObject({
      kind: 'sibling',
      depth: 1,
      region: 'Jawa',
    })
    expect(KINSHIP_ALIASES['mas']).toMatchObject({
      kind: 'sibling',
      depth: 1,
      region: 'Jawa',
    })
    expect(KINSHIP_ALIASES['kakanda']).toMatchObject({
      kind: 'sibling',
      depth: 1,
      region: 'Jawa',
      register: 'hormat',
    })
  })

  it('7. alphabetical position: raka insertion between kakanda and engkoh in Object.keys', () => {
    const keys = Object.keys(KINSHIP_ALIASES)
    const iKakanda = keys.indexOf('kakanda')
    const iRaka = keys.indexOf('raka')
    const iEngkoh = keys.indexOf('engkoh')
    expect(iKakanda).toBeGreaterThanOrEqual(0)
    expect(iRaka).toBe(iKakanda + 1)
    expect(iEngkoh).toBe(iRaka + 1)
  })

  it('8. determinism: two kali resolve result identical', () => {
    const a = resolveAlias('raka')
    const b = resolveAlias('raka')
    expect(a).toEqual(b)
  })

  it('9. guard count key exactly 126 after wave nineteen', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('10. sibling cluster depth 1 global after raka, +1 abang v255 gel28', () => {
    const siblingDepth1 = Object.entries(KINSHIP_ALIASES).filter(
      ([, entry]) => entry.kind === 'sibling' && entry.depth === 1,
    )
    expect(siblingDepth1.length).toBe(42)
    const keys = new Set(siblingDepth1.map(([key]) => key))
    expect(keys.has('raka')).toBe(true)
  })
})
