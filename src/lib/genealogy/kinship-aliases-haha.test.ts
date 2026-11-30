import { describe, expect, it } from 'vitest'
import { aliasKinds, resolveAlias, KINSHIP_ALIASES, KINSHIP_ALIASES_REGIONAL } from './kinship-aliases'
import { expectNoteContains, regionalEntry, regionalNote } from './__tests__/alias-entry'

describe('kinship-aliases haha Toba (v219-i, kind sibling, elder brother, TWO SOURCES)', () => {
  it('1. positive: haha Toba kind sibling, depth 1, region Toba', () => {
    const r = resolveAlias('haha', 'Toba')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Toba')
  })

  it('2. normalization uppercase and edge whitespace produces an entry which same', () => {
    expect(resolveAlias('HAHA', 'Toba')).toEqual(resolveAlias('haha', 'Toba'))
    expect(resolveAlias('  Haha ', 'Toba')).toEqual(resolveAlias('haha', 'Toba'))
  })

  it('3. without a region, haha has no entry in the global map', () => {
    expect(resolveAlias('haha')).toBeNull()
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('haha')
  })

  it('4. negative other region: Karo, Simalungun, Jawa null, key does not leak', () => {
    expect(resolveAlias('haha', 'Karo')).toBeNull()
    expect(resolveAlias('haha', 'Simalungun')).toBeNull()
    expect(resolveAlias('haha', 'Jawa')).toBeNull()
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL.Karo)).not.toContain('haha')
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL.Simalungun)).not.toContain('haha')
  })

  it('5. note contains TWO SOURCES: Stap 1912 oudere broeder and Vergouwen 1964 dahahang anggi', () => {
    expectNoteContains('Toba', 'haha', ['Stap 1912', 'Nederlandsch-Tobasche woordenlijst', 'oudere broeder'])
    expectNoteContains('Toba', 'haha', ['Vergouwen 1964', 'dahahang', 'anggi', 'the younger'])
  })

  it('6. note: TWO SOURCES, gloss elder brother, homonym tawa recorded', () => {
    const note = regionalNote('Toba', 'haha')
    expect(note).toContain('DUA SUMBER')
    expect(note).toContain('kakak laki-laki')
    expect(note).toContain('elder brother')
    expect(note).toContain('tawa')
  })

  it('7. note does not contain an em dash character or a two-minus-sign substitute', () => {
    const note = regionalNote('Toba', 'haha')
    expect(note.includes('\u2014')).toBe(false)
    expect(note.includes('--')).toBe(false)
  })

  it('8. negative homonym tawa: hahaha and tawa not entry Toba or global', () => {
    for (const k of ['hahaha', 'tawa', 'ha ha']) {
      expect(resolveAlias(k, 'Toba'), `Toba.${k}`).toBeNull()
      expect(resolveAlias(k), `global.${k}`).toBeNull()
    }
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL.Toba)).not.toContain('hahaha')
  })

  it('9. negative direction: haha elder sibling, not younger sibling; anggi there is no in Toba and not mapped to haha', () => {
    expect(resolveAlias('anggi', 'Toba')).toBeNull()
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL.Toba)).not.toContain('anggi')
    const note = regionalNote('Toba', 'haha')
    expect(note).toContain('kakak')
    expect(note).not.toContain('adik kandung')
    expect(note).not.toContain('little brother')
  })

  it('10. non-regression anggi Simalungun: key remains present, sibling depth 1, region Simalungun', () => {
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL.Simalungun)).toContain('anggi')
    const r = resolveAlias('anggi', 'Simalungun')
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Simalungun')
    expect(regionalNote('Simalungun', 'anggi')).toContain('little brother or sister')
  })

  it('11. non-regression Toba existing: kind nine old entry unchanged', () => {
    expect(resolveAlias('namboru', 'Toba')?.kind).toBe('parent-sibling')
    expect(resolveAlias('lae', 'Toba')?.kind).toBe('sibling')
    expect(resolveAlias('pariban', 'Toba')?.kind).toBe('cousin')
    expect(resolveAlias('tulang', 'Toba')?.kind).toBe('parent-sibling')
    expect(resolveAlias('boru', 'Toba')?.kind).toBe('pernikahan')
    expect(resolveAlias('ompung suhut', 'Toba')?.kind).toBe('grandparent')
    expect(resolveAlias('iboto', 'Toba')?.kind).toBe('sibling')
    expect(resolveAlias('amangboru', 'Toba')?.kind).toBe('pernikahan')
    expect(resolveAlias('butet', 'Toba')?.kind).toBe('child')
  })

  it('12. idempotent: key haha exactly one, two address term same, equal to the map contents Toba', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Toba)
    expect(keys.filter((k) => k === 'haha')).toHaveLength(1)
    expect(new Set(keys).size).toBe(keys.length)
    expect(resolveAlias('haha', 'Toba')).toEqual(resolveAlias('haha', 'Toba'))
    expect(resolveAlias('haha', 'Toba')).toEqual(KINSHIP_ALIASES_REGIONAL.Toba['haha'])
    expect(regionalEntry('Toba', 'haha').kind).toBe('sibling')
  })

  it('13. aliasKinds does not leak: global keys in sorted order does not contain haha', () => {
    const keys = aliasKinds()
    expect(keys).toEqual(Object.keys(KINSHIP_ALIASES).sort())
    expect(keys).not.toContain('haha')
  })

  it('14. lock guard Toba: exactly ten keys in sorted order, haha in alphabetical position', () => {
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
