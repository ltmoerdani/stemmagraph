import { describe, expect, it } from 'vitest'
import { aliasKinds, resolveAlias, KINSHIP_ALIASES, KINSHIP_ALIASES_REGIONAL } from './kinship-aliases'
import { expectNoteContains, regionalEntry, regionalNote } from './__tests__/alias-entry'

describe('kinship-aliases tulang Toba (v214-i, kind parent-sibling, brother mother MB, TWO SOURCES)', () => {
  it('1. positive: tulang Toba kind parent-sibling, depth 1, region Toba', () => {
    const r = resolveAlias('tulang', 'Toba')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent-sibling')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Toba')
  })

  it('2. normalization uppercase and edge whitespace produces an entry which same', () => {
    expect(resolveAlias('TULANG', 'Toba')).toEqual(resolveAlias('tulang', 'Toba'))
    expect(resolveAlias('  Tulang ', 'Toba')).toEqual(resolveAlias('tulang', 'Toba'))
  })

  it('3. without a region, tulang has no entry in the global map', () => {
    expect(resolveAlias('tulang')).toBeNull()
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('tulang')
  })

  it('4. negative Karo and Jawa: null, key does not leak to Karo', () => {
    expect(resolveAlias('tulang', 'Karo')).toBeNull()
    expect(resolveAlias('tulang', 'Jawa')).toBeNull()
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL.Karo)).not.toContain('tulang')
  })

  it('5. note contains TWO SOURCES: Wiktionary Toba Batak maternal uncle and KBBI VI tulang2 Bt', () => {
    expectNoteContains('Toba', 'tulang', ['Wiktionary', 'Toba Batak', 'maternal uncle'])
    expectNoteContains('Toba', 'tulang', ['KBBI VI', 'tulang2', 'saudara laki-laki dari ibu'])
  })

  it('6. note: TWO SOURCES, sense MB only, sense mertua held back single-source, homonym holi recorded', () => {
    const note = regionalNote('Toba', 'tulang')
    expect(note).toContain('DUA SUMBER')
    expect(note).toContain('MB saja')
    expect(note).toContain('mertua')
    expect(note).toContain('single-source')
    expect(note).toContain('holi')
  })

  it('7. note does not contain an em dash character or a two-minus-sign substitute', () => {
    const note = regionalNote('Toba', 'tulang')
    expect(note.includes('\u2014')).toBe(false)
    expect(note.includes('--')).toBe(false)
  })

  it('8. negative homonym anatomy: holi null in Toba and global, not key Toba', () => {
    expect(resolveAlias('holi', 'Toba')).toBeNull()
    expect(resolveAlias('holi')).toBeNull()
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL.Toba)).not.toContain('holi')
  })

  it('9. non-regression: namboru parent-sibling, lae sibling, pariban cousin, iboto sibling, eda Karo sibling depth 1', () => {
    expect(resolveAlias('namboru', 'Toba')?.kind).toBe('parent-sibling')
    expect(resolveAlias('lae', 'Toba')?.kind).toBe('sibling')
    expect(resolveAlias('pariban', 'Toba')?.kind).toBe('cousin')
    expect(resolveAlias('iboto', 'Toba')?.kind).toBe('sibling')
    expect(resolveAlias('eda', 'Karo')?.kind).toBe('sibling')
    expect(resolveAlias('eda', 'Karo')?.depth).toBe(1)
  })

  it('10. idempotent: key tulang exactly one, two address term same, equal to the map contents Toba', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Toba)
    expect(keys.filter((k) => k === 'tulang')).toHaveLength(1)
    expect(new Set(keys).size).toBe(keys.length)
    expect(resolveAlias('tulang', 'Toba')).toEqual(resolveAlias('tulang', 'Toba'))
    expect(resolveAlias('tulang', 'Toba')).toEqual(KINSHIP_ALIASES_REGIONAL.Toba['tulang'])
    expect(regionalEntry('Toba', 'tulang').kind).toBe('parent-sibling')
  })

  it('11. aliasKinds does not leak: global keys in sorted order does not contain tulang or holi', () => {
    const keys = aliasKinds()
    expect(keys).toEqual(Object.keys(KINSHIP_ALIASES).sort())
    expect(keys).not.toContain('tulang')
    expect(keys).not.toContain('holi')
  })

  it('12. lock guard Toba: exactly ten keys in sorted order, toHaveLength 10 and toEqual array', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Toba)
    expect(keys).toHaveLength(15) // v253-v bump: parumaen entered // v221-i bump: dongan sa- entered // v220-i bump: pahompu entered
    expect([...keys].sort()).toEqual([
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
})
