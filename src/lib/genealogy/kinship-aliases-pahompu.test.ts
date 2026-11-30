import { describe, expect, it } from 'vitest'
import { aliasKinds, resolveAlias, KINSHIP_ALIASES, KINSHIP_ALIASES_REGIONAL } from './kinship-aliases'
import { expectNoteContains, regionalEntry, regionalNote } from './__tests__/alias-entry'

describe('kinship-aliases pahompu Toba (v220-i, kind grandchild, cucu, TWO SOURCES)', () => {
  it('1. positive: pahompu Toba kind grandchild, depth 2, region Toba', () => {
    const r = resolveAlias('pahompu', 'Toba')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('grandchild')
    expect(r?.depth).toBe(2)
    expect(r?.region).toBe('Toba')
  })

  it('2. normalization uppercase and edge whitespace produces an entry which same', () => {
    expect(resolveAlias('PAHOMPU', 'Toba')).toEqual(resolveAlias('pahompu', 'Toba'))
    expect(resolveAlias('  Pahompu ', 'Toba')).toEqual(resolveAlias('pahompu', 'Toba'))
  })

  it('3. without a region, pahompu has no entry in the global map', () => {
    expect(resolveAlias('pahompu')).toBeNull()
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('pahompu')
  })

  it('4. negative other region: Karo, Simalungun, Jawa null, key does not leak', () => {
    expect(resolveAlias('pahompu', 'Karo')).toBeNull()
    expect(resolveAlias('pahompu', 'Simalungun')).toBeNull()
    expect(resolveAlias('pahompu', 'Jawa')).toBeNull()
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL.Karo)).not.toContain('pahompu')
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL.Simalungun)).not.toContain('pahompu')
  })

  it('5. note contains TWO SOURCES: bahasabataktoba cucu and Wikikamus oldid 1327552', () => {
    expectNoteContains('Toba', 'pahompu', ['bahasabataktoba', 'cucu'])
    expectNoteContains('Toba', 'pahompu', ['Wikikamus', '1327552'])
  })

  it('6. note: TWO SOURCES, gloss cucu, reinforcement Pasaribu, none Tuuk and KBBI recorded honestly', () => {
    const note = regionalNote('Toba', 'pahompu')
    expect(note).toContain('DUA SUMBER')
    expect(note).toContain('cucu')
    expect(note).toContain('Pasaribu')
    expect(note).toContain('nihil')
    expect(note).toContain('grandchild')
  })

  it('7. note does not contain em dash or double hyphen', () => {
    const note = regionalNote('Toba', 'pahompu')
    expect(note.includes('\u2014')).toBe(false)
    expect(note.includes('--')).toBe(false)
  })

  it('8. negative homonym and form similar: pahompuh, hompu, ompu null in Toba and global', () => {
    for (const k of ['pahompuh', 'hompu', 'ompu']) {
      expect(resolveAlias(k, 'Toba'), `Toba.${k}`).toBeNull()
      expect(resolveAlias(k), `global.${k}`).toBeNull()
    }
  })

  it('9. negative direction: pahompu is cucu, not a direct child (butet child) and not kakek nenek (ompung suhut grandparent)', () => {
    expect(resolveAlias('butet', 'Toba')?.kind).toBe('child')
    expect(resolveAlias('ompung suhut', 'Toba')?.kind).toBe('grandparent')
    expect(resolveAlias('pahompu', 'Toba')?.kind).toBe('grandchild')
    const note = regionalNote('Toba', 'pahompu')
    expect(note).toContain('bukan anak langsung')
    expect(note).toContain('bukan kakek nenek')
  })

  it('10. non-regression Toba existing: kind 10 old entry unchanged', () => {
    expect(resolveAlias('amangboru', 'Toba')?.kind).toBe('pernikahan')
    expect(resolveAlias('butet', 'Toba')?.kind).toBe('child')
    expect(resolveAlias('haha', 'Toba')?.kind).toBe('sibling')
    expect(resolveAlias('iboto', 'Toba')?.kind).toBe('sibling')
    expect(resolveAlias('lae', 'Toba')?.kind).toBe('sibling')
    expect(resolveAlias('namboru', 'Toba')?.kind).toBe('parent-sibling')
    expect(resolveAlias('pariban', 'Toba')?.kind).toBe('cousin')
    expect(resolveAlias('tulang', 'Toba')?.kind).toBe('parent-sibling')
    expect(resolveAlias('boru', 'Toba')?.kind).toBe('pernikahan')
    expect(resolveAlias('ompung suhut', 'Toba')?.kind).toBe('grandparent')
  })

  it('11. idempotent: key pahompu exactly one, map Toba unique, entry identical with isi map', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Toba)
    expect(keys.filter((k) => k === 'pahompu')).toHaveLength(1)
    expect(new Set(keys).size).toBe(keys.length)
    expect(resolveAlias('pahompu', 'Toba')).toEqual(KINSHIP_ALIASES_REGIONAL.Toba['pahompu'])
    expect(regionalEntry('Toba', 'pahompu').kind).toBe('grandchild')
  })

  it('12. aliasKinds does not leak: global keys in sorted order does not contain pahompu', () => {
    const keys = aliasKinds()
    expect(keys).toEqual(Object.keys(KINSHIP_ALIASES).sort())
    expect(keys).not.toContain('pahompu')
  })

  it('13. lock guard Toba: exactly 12 keys in sorted order, pahompu in alphabetical position', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Toba)
    expect(keys).toHaveLength(15) // v253-v bump: parumaen entered // v221-i bump: dongan sa- entered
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

  it('14. non-regression anggi and abang Simalungun remains sibling depth 1', () => {
    expect(resolveAlias('anggi', 'Simalungun')?.kind).toBe('sibling')
    expect(resolveAlias('abang', 'Simalungun')?.kind).toBe('sibling')
    expect(resolveAlias('anggi', 'Simalungun')?.depth).toBe(1)
    expect(resolveAlias('abang', 'Simalungun')?.depth).toBe(1)
  })
})
