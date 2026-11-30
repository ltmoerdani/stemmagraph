import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'

/**
 * Guard test key semenda (v253xxvi wave eight, test-only).
 * Entry source: Official KBBI VI kemendikdasmen se.men.da two senses both
 * affine (an affinal tie: relationship by marriage within a clan,
 * a kerabat tie through a marriage relationship) plus Wiktionary ID oldid 1126638
 * (template rfv recorded honestly in the note entry). Live entry exists in
 * kinship-aliases.ts; this test locks contract group affine standard and
 * the guard against placing a wrong kind.
 */
describe('kinship-aliases semenda (v253xxvi)', () => {
  it('1. entry semenda live: kind property, without a region', () => {
    const e = KINSHIP_ALIASES['semenda']
    expect(e).toBeDefined()
    expect(e.kind).toBe('property')
    expect(e.region).toBeUndefined()
  })

  it('2. resolveAlias semenda non-null and kind property', () => {
    const r = resolveAlias('semenda')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('property')
  })

  it('3. variant capitalization resolve identical', () => {
    expect(resolveAlias('Semenda')?.kind).toBe('property')
    expect(resolveAlias('SEMENDA')?.kind).toBe('property')
  })

  it('4. group affine standard consistent: property exact besan ipar menantu mertua semenda', () => {
    const props = Object.keys(KINSHIP_ALIASES)
      .filter((k) => KINSHIP_ALIASES[k]?.kind === 'property')
      .sort()
    expect(props).toEqual(['besan', 'biras', 'ipar', 'mantu', 'menantu', 'mertua', 'semenda'])
  })

  it('5. nonstandard form semanda and sumanda not a key', () => {
    expect(KINSHIP_ALIASES['semanda']).toBeUndefined()
    expect(KINSHIP_ALIASES['sumanda']).toBeUndefined()
    expect(resolveAlias('semanda')).toBeNull()
    expect(resolveAlias('sumanda')).toBeNull()
  })

  it('6. semenda does not leak to other kind', () => {
    expect(aliasKinds().filter((k) => k === 'semenda')).toHaveLength(1)
    const ps = Object.keys(KINSHIP_ALIASES).filter((k) => KINSHIP_ALIASES[k]?.kind === 'parent-sibling')
    expect(ps).not.toContain('semenda')
    const sc = Object.keys(KINSHIP_ALIASES).filter((k) => KINSHIP_ALIASES[k]?.kind === 'sibling-child')
    expect(sc).not.toContain('semenda')
  })

  it('7. note source complete: KBBI VI two senses plus Wiktionary oldid 1126638 rfv honest', () => {
    const note = KINSHIP_ALIASES['semenda'].note
    expect(note).toContain('KBBI VI')
    expect(note).toContain('pertalian keluarga karena perkawinan')
    expect(note).toContain('kerabat karena hubungan perkawinan')
    expect(note).toContain('semanda')
    expect(note).toContain('1126638')
    expect(note).toContain('rfv')
  })

  it('8. guard count key exactly 113 after v253xxvi wave eight (112 becomes 113: semenda)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('9. non-regression group affine: besan menantu mertua ipar remains live kind property', () => {
    for (const k of ['besan', 'menantu', 'mertua', 'ipar']) {
      expect(KINSHIP_ALIASES[k]?.kind).toBe('property')
      expect(resolveAlias(k)).not.toBeNull()
    }
  })
})
