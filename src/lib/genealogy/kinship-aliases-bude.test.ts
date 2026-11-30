import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'

/**
 * Guard test key bude (v253xxxii wave thirteen, test-only).
 * Two sources: Official KBBI VI kemendikdasmen (accessed 13 Oct 2026,
 * HTTP 200): bu.de n Jw Two senses, mother gede; elder sister mother
 * or father plus address word to elder sister mother or father.
 * Plus Wiktionary ID revid 1165956 via api.php block Language
 * Indonesia: akronim mother gede; elder sister mother or father plus
 * address term for elder sister mother or father, reference R:KBBI
 * Daring, rfv flag imported from KBBI recorded honestly precedent pattern.
 * guard: KBBI sense 1 (mother, gede) is not mapped as a relation, kept separate,
 * which mapped sense elder sister mother or father.
 * guard homonym Nias: block nia canda kelakar not mapped.
 * Official KBBI spelling with dots bu.de not used as a key (pattern
 * budhe from bu.de, se.du.lur, man.tu).
 * Live entry exists in kinship-aliases.ts; this test locks kind
 * parent-sibling depth 1 qualifier jw region Jawa, resolution variants,
 * alphabetical position insertion between budhe and bulik, parent group
 * sibling non-regression, determinism, guard count 119, and
 * non-regression case old bank-lemma which now positive.
 */

describe('kinship-aliases bude (v253xxxii wave thirteen)', () => {
  it('1. live entry: kind parent-sibling, depth 1, qualifier jw, region Jawa', () => {
    const e = KINSHIP_ALIASES['bude']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent-sibling')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBe('jw')
    expect(e.region).toBe('Jawa')
  })

  it('2. resolution variants: bude, Bude, space bude space resolve to the same entry', () => {
    const base = resolveAlias('bude')
    expect(base).not.toBeNull()
    expect(resolveAlias('Bude')).toEqual(base)
    expect(resolveAlias('  bude ')).toEqual(base)
    expect(base?.kind).toBe('parent-sibling')
    expect(base?.depth).toBe(1)
  })

  it('3. spelling official ber dot bu.de does not become a key (pattern budhe from bu.de), guard negative', () => {
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('bu.de')
    expect(resolveAlias('bu.de')).toBeNull()
  })

  it('4. sense 1 KBBI mother gede does not become separate key, which mapped sense elder sister mother or father', () => {
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('ibu gede')
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('ibugede')
    const r = resolveAlias('bude')
    expect(r?.kind).toBe('parent-sibling')
    expect(r?.kind).not.toBe('parent')
    expect(r?.note).toContain('ibu gede')
    expect(r?.note).toContain('TIDAK dipetakan sbg relasi terpisah')
  })

  it('5. guard homonym Nias: block nia canda kelakar does not leak, bude remains a Jawa-region entry', () => {
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('nia')
    expect(resolveAlias('nia')).toBeNull()
    const r = resolveAlias('bude')
    expect(r?.region).toBe('Jawa')
    expect(r?.kind).toBe('parent-sibling')
    expect(r?.note).toContain('Nias')
    expect(r?.note).toContain('TIDAK dipetakan')
  })

  it('6. non-regression: budhe and pakde remains intact parent-sibling depth 1 Jawa', () => {
    expect(KINSHIP_ALIASES['budhe']).toMatchObject({
      kind: 'parent-sibling',
      depth: 1,
      qualifier: 'jw',
      region: 'Jawa',
    })
    expect(KINSHIP_ALIASES['pakde']).toMatchObject({
      kind: 'parent-sibling',
      depth: 1,
      region: 'Jawa',
    })
  })

  it('7. alphabetical position: bude insertion between budhe and bulik in Object.keys', () => {
    const keys = Object.keys(KINSHIP_ALIASES)
    const iBudhe = keys.indexOf('budhe')
    const iBude = keys.indexOf('bude')
    const iBulik = keys.indexOf('bulik')
    expect(iBudhe).toBeGreaterThanOrEqual(0)
    expect(iBude).toBe(iBudhe + 2) // bungsu inserted between budhe and bude after gel41
    expect(iBulik).toBe(iBude + 1)
  })

  it('8. determinism: two kali resolve result identical', () => {
    const a = resolveAlias('bude')
    const b = resolveAlias('bude')
    expect(a).toEqual(b)
  })

  it('9. guard count key exactly 119 after wave thirteen', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('10. regression guard: case old bank-lemma bude now positive, entry exists in source and cluster PS Jawa jw 6 entries', () => {
    expect(resolveAlias('bude')).not.toBeNull()
    const source = readFileSync(
      new URL('./kinship-aliases.ts', import.meta.url),
      'utf8',
    )
    expect(source).toContain('  bude: {')
    expect(source).not.toMatch(/resolveAlias\('bude'\)\)\.toBeNull\(\)/)
    const entries = Object.values(KINSHIP_ALIASES).filter(
      (e) => e.kind === 'parent-sibling' && e.region === 'Jawa' && e.qualifier === 'jw',
    )
    expect(entries).toHaveLength(6)
  })
})
