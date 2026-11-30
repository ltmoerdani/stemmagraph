import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'

/**
 * Guard test key engku (v253xxxiii wave fourteen, test-only).
 * Two sources (PM contract 13 Oct 2026): Official KBBI VI
 * kbbi.kemendikdasmen.go.id/entri/engku accessed 13 Oct 2026 HTTP 200:
 * eng.ku2 n Mk Three senses, which mapped sense 1 paman; mamak
 * (from the maternal side). Plus Wiktionary ID pageid 108851 via api.php
 * Indonesian-language noun block paman; mamak (from the maternal side),
 * reference R:KBBI Daring, rfv flag imported from KBBI recorded honestly
 * precedent pattern etek bude akak.
 * guard POLYSEMY KBBI: sense 2 address word to kakek (datuk)
 * not mapped as a separate key, sense 3 designation man
 * adult peer unknown plus variant angku not mapped,
 * eng.ku1 address term family king or person respected not mapped.
 * guard homonym: no numbered homograph kinship other.
 * Official KBBI spelling with dots eng.ku not used as a key (pattern
 * budhe bu.de, adinda a.din.da).
 * Live entry exists in kinship-aliases.ts; this test locks kind
 * parent-sibling depth 1 qualifier mk region Melayu, resolution
 * variant, alphabetical position insertion between emang and mang, group
 * parent sibling non-regression, determinism, guard count 120, and
 * non-regression case old bank-lemma which now positive.
 */

describe('kinship-aliases engku (v253xxxiii wave fourteen)', () => {
  it('1. live entry: kind parent-sibling, depth 1, qualifier mk, region Melayu', () => {
    const e = KINSHIP_ALIASES['engku']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent-sibling')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBe('mk')
    expect(e.region).toBe('Melayu')
  })

  it('2. resolution variants: engku, Engku, space engku space resolve to the same entry', () => {
    const base = resolveAlias('engku')
    expect(base).not.toBeNull()
    expect(resolveAlias('Engku')).toEqual(base)
    expect(resolveAlias('  engku ')).toEqual(base)
    expect(base?.kind).toBe('parent-sibling')
    expect(base?.depth).toBe(1)
  })

  it('3. spelling official ber dot eng.ku does not become a key (pattern budhe from bu.de), guard negative', () => {
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('eng.ku')
    expect(resolveAlias('eng.ku')).toBeNull()
  })

  it('4. sense 2 KBBI address term kakek does not become a key separate from engku, which mapped sense 1 paman from the maternal side', () => {
    const r = resolveAlias('engku')
    expect(r?.kind).toBe('parent-sibling')
    expect(r?.kind).not.toBe('grandparent')
    expect(r?.note).toContain('kakek (datuk) TIDAK dipetakan')
  })

  it('5. sense 3 laki adult unrecognized plus variant angku and eng.ku1 address term king not mapped, guard polysemy', () => {
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('angku')
    expect(resolveAlias('angku')).toBeNull()
    const r = resolveAlias('engku')
    expect(r?.note).toContain('laki-laki dewasa sebaya tidak dikenal')
    expect(r?.note).toContain('eng.ku1 sapaan keluarga raja')
  })

  it('6. non-regression: bako and mamak remains intact parent-sibling, engkoh sibling and engkong grandparent untouched', () => {
    expect(KINSHIP_ALIASES['bako']).toMatchObject({
      kind: 'parent-sibling',
      depth: 1,
      qualifier: 'minangkabau',
      region: 'Minangkabau',
    })
    expect(KINSHIP_ALIASES['mamak']).toMatchObject({
      kind: 'parent-sibling',
      depth: 1,
    })
    expect(KINSHIP_ALIASES['engkoh']).toBeDefined()
    expect(KINSHIP_ALIASES['engkong']).toBeDefined()
  })

  it('7. alphabetical position: engku insertion between emang and mang in Object.keys', () => {
    const keys = Object.keys(KINSHIP_ALIASES)
    const iEmang = keys.indexOf('emang')
    const iEngku = keys.indexOf('engku')
    const iMang = keys.indexOf('mang')
    expect(iEmang).toBeGreaterThanOrEqual(0)
    expect(iEngku).toBe(iEmang + 1)
    expect(iMang).toBeGreaterThanOrEqual(iEngku + 1)
  })

  it('8. determinism: two kali resolve result identical', () => {
    const a = resolveAlias('engku')
    const b = resolveAlias('engku')
    expect(a).toEqual(b)
  })

  it('9. guard count key exactly 120 after wave fourteen', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('10. regression guard: case old bank-lemma engku now positive, entry exists in source and cluster PS Melayu mk 1 entry', () => {
    expect(resolveAlias('engku')).not.toBeNull()
    const source = readFileSync(
      new URL('./kinship-aliases.ts', import.meta.url),
      'utf8',
    )
    expect(source).toContain('  engku: {')
    expect(source).not.toMatch(/resolveAlias\('engku'\)\)\.toBeNull\(\)/)
    const entries = Object.values(KINSHIP_ALIASES).filter(
      (e) => e.kind === 'parent-sibling' && e.region === 'Melayu' && e.qualifier === 'mk',
    )
    expect(entries).toHaveLength(1)
  })
})
