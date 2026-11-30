import { describe, it, expect } from 'vitest'
import {
  KINSHIP_ALIASES,
  KINSHIP_ALIASES_REGIONAL,
  resolveAlias,
} from './kinship-aliases'

/**
 * v253-ii: pakde (uncle Jawa, dual-source, contract kontrak-v253ii-stg-pakde-2026-10-09.md).
 * Contract mentions kind 'uncle'; PM decision: the KinshipKind union has no 'uncle',
 * precedent tulang (maternal uncle) uses 'parent-sibling' depth 1. Text PM wins.
 */
describe('kinship-aliases pakde (v253-ii, kind parent-sibling depth 1 Jawa)', () => {
  it('1. positive: pakde resolve parent-sibling depth 1 qualifier jw region Jawa', () => {
    const r = resolveAlias('pakde')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent-sibling')
    expect(r?.depth).toBe(1)
    expect(r?.qualifier).toBe('jw')
    expect(r?.region).toBe('Jawa')
  })

  it('2. case-insensitive and trim: PAKDE and " Pakde " equal to pakde', () => {
    expect(resolveAlias('PAKDE')).toEqual(resolveAlias('pakde'))
    expect(resolveAlias('  Pakde ')).toEqual(resolveAlias('pakde'))
  })

  it('3. normalization middle dot pak·de equal to pakde', () => {
    expect(resolveAlias('pak·de')).toEqual(resolveAlias('pakde'))
  })

  it('4. guard homonym none: query pakde only returns entry group (after v253xxxii wave thirteen: bude jw Jawa is also live, 6 entries in the group)', () => {
    const entries = Object.values(KINSHIP_ALIASES).filter(
      (e) =>
        e.kind === 'parent-sibling' && e.region === 'Jawa' && e.qualifier === 'jw',
    )
    expect(entries).toHaveLength(6)
    expect(entries).toContainEqual(resolveAlias('pakde'))
    expect(entries).toContainEqual(resolveAlias('paklik'))
    expect(entries).toContainEqual(resolveAlias('pakdhe'))
    expect(entries).toContainEqual(resolveAlias('budhe'))
    expect(entries).toContainEqual(resolveAlias('bude'))
    expect(entries).toContainEqual(resolveAlias('bulik'))
  })

  it('5. uak remains HELD BACK none as key; pakcik now live after v253-xix', () => {
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('uak')
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('uwak')
    expect(Object.keys(KINSHIP_ALIASES)).toContain('pakcik')
    expect(resolveAlias('uak')).toBeNull()
    expect(resolveAlias('pakcik')).not.toBeNull()
  })

  it('6. guard homonym Kankanaey: entry remains kind kinship Jawa, homonym upacara kurban documented not mapped', () => {
    const r = resolveAlias('pakde')
    expect(r?.kind).toBe('parent-sibling')
    expect(r?.region).toBe('Jawa')
    const note = r?.note ?? ''
    expect(note).toContain('Kankanaey')
    expect(note).toContain('TIDAK dipetakan')
  })

  it('7. count total key 85 after v253-ix bako (v253-vi trio in-law previously up exactly 1 from baseline contract 77 to 81)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
  })

  it('8. regional none for pakde: key not included in any other regional block', () => {
    for (const region of Object.keys(KINSHIP_ALIASES_REGIONAL)) {
      expect(KINSHIP_ALIASES_REGIONAL[region]['pakde']).toBeUndefined()
    }
    expect(resolveAlias('pakde', 'Toba')?.kind).toBe('parent-sibling')
  })

  it('9. non-regression key neighbor group sibling parent: tulang regional Toba intact, om now live after v253-xix', () => {
    expect(resolveAlias('tulang', 'Toba')?.kind).toBe('parent-sibling')
    expect(resolveAlias('tulang', 'Toba')?.region).toBe('Toba')
    expect(resolveAlias('om')?.kind).toBe('parent-sibling')
    expect(KINSHIP_ALIASES['pakde']?.kind).toBe('parent-sibling')
  })

  it('10. note contains TWO SOURCES and seniority differentiator', () => {
    const note = resolveAlias('pakde')?.note ?? ''
    expect(note).toContain('DUA SUMBER')
    expect(note).toContain('kbbi.web.id/pakde')
    expect(note).toContain('1231552')
    expect(note).toContain('bapak gede')
  })
})
