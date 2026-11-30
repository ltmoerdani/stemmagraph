import { describe, expect, it } from 'vitest'
import { resolveAlias, KINSHIP_ALIASES_REGIONAL } from './kinship-aliases'
import { expectNoteContains, regionalNote } from './__tests__/alias-entry'

describe('kinship-aliases parumaen Toba (v253-v, kind property, KBBI VI plus Wikipedia Partuturan Toba)', () => {
  it('1. resolveAlias parumaen region Toba live, kind property', () => {
    const r = resolveAlias('parumaen', 'Toba')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('property')
  })

  it('2. resolveAlias parumaen region Toba depth 1', () => {
    expect(resolveAlias('parumaen', 'Toba')?.depth).toBe(1)
  })

  it('3. resolveAlias parumaen region Toba region Toba', () => {
    expect(resolveAlias('parumaen', 'Toba')?.region).toBe('Toba')
  })

  it('4. guard non-regression neighbor: pariban cousin, tulang parent-sibling, boru marriage', () => {
    expect(resolveAlias('pariban', 'Toba')?.kind).toBe('cousin')
    expect(resolveAlias('tulang', 'Toba')?.kind).toBe('parent-sibling')
    expect(resolveAlias('boru', 'Toba')?.kind).toBe('pernikahan')
  })

  it('5. count key Toba exactly 15', () => {
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL.Toba)).toHaveLength(15)
  })

  it('6. list key Toba sorted 15 including pariban then parumaen then tulang', () => {
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL.Toba).sort()).toEqual([
      'amangboru',
      'boru',
      'butet',
      'dongan sa-',
      'haha',
      'hula-hula',
      'iboto',
      'lae',
      'namboru',
      'ompung suhut',
      'opung',
      'pahompu',
      'pariban',
      'parumaen',
      'tulang',
    ])
  })

  it('7. order raw block Toba: pariban before parumaen before tulang', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Toba)
    expect(keys.indexOf('pariban')).toBeLessThan(keys.indexOf('parumaen'))
    expect(keys.indexOf('parumaen')).toBeLessThan(keys.indexOf('tulang'))
  })

  it('8. paruma standalone remains null', () => {
    expect(resolveAlias('paruma', 'Toba')).toBeNull()
    expect(resolveAlias('paruma')).toBeNull()
  })

  it('9. note contains source 1: KBBI VI entry parumaen gloss menantu woman', () => {
    expectNoteContains('Toba', 'parumaen', ['kbbi.kemendikdasmen.go.id/entri/parumaen', 'menantu perempuan'])
  })

  it('10. note contains source 2: Wikipedia ID Partuturan Toba oldid 28958723', () => {
    expectNoteContains('Toba', 'parumaen', ['Partuturan Toba', '28958723'])
  })

  it('11. note contains reciprocal category giving istri', () => {
    expectNoteContains('Toba', 'parumaen', ['pemberian istri'])
  })

  it('12. note does not contain an em dash or two minus signs', () => {
    const note = regionalNote('Toba', 'parumaen')
    expect(note.includes('\u2014')).toBe(false)
    expect(note.includes('--')).toBe(false)
  })

  it('13. no key duplicate in object Toba, parumaen exactly one', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Toba)
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys.filter((k) => k === 'parumaen').length).toBe(1)
  })
})
