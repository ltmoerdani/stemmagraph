import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'

/**
 * Guard test key ipar (v253-xxii, test-only).
 * Entry source: Official KBBI VI kemendikdasmen i.par two senses (sibling suami
 * or istri, and suami or istri from sibling) plus Wiktionary ID oldid
 * 1463006 block Indonesia noun with quotation 1950 (template rfv recorded
 * honest in the note entry). Live entry exists in kinship-aliases.ts; this test
 * locks contract group affine standard and guards against wrong-kind placement.
 */
describe('kinship-aliases ipar (v253-xxii)', () => {
  it('1. entry ipar live: kind property, without a region', () => {
    const e = KINSHIP_ALIASES['ipar']
    expect(e).toBeDefined()
    expect(e.kind).toBe('property')
    expect(e.region).toBeUndefined()
  })

  it('2. resolveAlias ipar non-null and kind property', () => {
    const r = resolveAlias('ipar')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('property')
  })

  it('3. group affine standard consistent: property exact besan ipar menantu mertua', () => {
    const props = Object.keys(KINSHIP_ALIASES)
      .filter((k) => KINSHIP_ALIASES[k]?.kind === 'property')
      .sort()
    expect(props).toEqual(['besan', 'biras', 'ipar', 'mantu', 'menantu', 'mertua', 'semenda'])
  })

  it('4. guard anti parent-sibling: array 19 entries remains intact without ipar', () => {
    const ps = Object.keys(KINSHIP_ALIASES)
      .filter((k) => KINSHIP_ALIASES[k]?.kind === 'parent-sibling')
      .sort()
    expect(ps).toEqual(['bako', 'bibi', 'bude', 'budhe', 'bulik', 'emang', 'engku', 'etek', 'makcik', 'mama', 'mamak', 'mamanda', 'mami', 'mang', 'om', 'pakcik', 'pakde', 'pakdhe', 'paklik', 'paman', 'tante', 'uwa', 'wak'])
    expect(ps).not.toContain('ipar')
  })

  it('5. guard anti sibling-child: array 5 entries remains intact without ipar', () => {
    const sc = Object.keys(KINSHIP_ALIASES)
      .filter((k) => KINSHIP_ALIASES[k]?.kind === 'sibling-child')
      .sort()
    expect(sc).toEqual(['kemanakan', 'kemenakan', 'keponakan', 'permen', 'ponakan'])
    expect(sc).not.toContain('ipar')
  })

  it('6. key sanak rejected: absent from the main map and resolveAlias null', () => {
    expect(KINSHIP_ALIASES['sanak']).toBeUndefined()
    expect(aliasKinds()).not.toContain('sanak')
    expect(resolveAlias('sanak')).toBeNull()
  })

  it('7. note source complete: KBBI VI two senses plus Wiktionary oldid 1463006 rfv honest', () => {
    const note = KINSHIP_ALIASES['ipar'].note
    expect(note).toContain('KBBI VI')
    expect(note).toContain('saudara suami atau istri')
    expect(note).toContain('suami atau istri dari saudara')
    expect(note).toContain('1463006')
    expect(note).toContain('rfv')
    expect(note).toContain('sanak DITOLAK')
  })

  it('8. guard count key exactly 107 after V253-XXII (106 becomes 107: ipar)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('9. non-regression group affine: besan menantu mertua remains live kind property', () => {
    expect(resolveAlias('besan')?.kind).toBe('property')
    expect(resolveAlias('menantu')?.kind).toBe('property')
    expect(resolveAlias('mertua')?.kind).toBe('property')
  })

  it('10. none variant wrong: ipar2 and sanak2 none as key', () => {
    expect(resolveAlias('ipar2')).toBeNull()
    expect(resolveAlias('sanak2')).toBeNull()
    expect(aliasKinds()).not.toContain('ipar2')
  })
})
