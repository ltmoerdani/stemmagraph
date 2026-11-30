import { describe, expect, it } from 'vitest'
import { resolveAlias, KINSHIP_ALIASES_REGIONAL } from './kinship-aliases'
import { expectNoteContains, regionalNote } from './__tests__/alias-entry'

describe('kinship-aliases iboto Toba (v210-i, cross-sibling, six source)', () => {
  it('1. resolveAlias iboto region Toba return sibling depth 1 region Toba', () => {
    const r = resolveAlias('iboto', 'Toba')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Toba')
  })

  it('2. note contains source key: Wiktionary oldid, kamusbatak, Meerwaldt, Vergouwen, Holle, Dammerboer', () => {
    expectNoteContains('Toba', 'iboto', [
      '91176215',
      'kamusbatak',
      'Meerwaldt',
      'Vergouwen',
      'Holle',
      'Dammerboer',
    ])
  })

  it('3. note mentions six source and sense cross-sibling', () => {
    const note = regionalNote('Toba', 'iboto')
    expect(note).toContain('ENAM SUMBER')
    expect(note).toContain('cross-sibling')
  })

  it('4. negative lock compound and form other: ito, itong, without a region returns null', () => {
    expect(resolveAlias('ito', 'Toba')).toBeNull()
    expect(resolveAlias('itong', 'Toba')).toBeNull()
    expect(resolveAlias('iboto')).toBeNull()
  })

  it('5. homonym: region Karo null, uppercase equal to lowercase', () => {
    expect(resolveAlias('iboto', 'Karo')).toBeNull()
    expect(resolveAlias('IBOTO', 'Toba')).toEqual(resolveAlias('iboto', 'Toba'))
    expect(resolveAlias('IBOTO', 'Toba')).not.toBeNull()
  })

  it('6. guard Toba contains exactly 6 keys in sorted order (v212-i bump, namboru add-only)', () => {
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

  it('7. non-duplicate structural: key iboto exactly one in the block Toba', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Toba)
    expect(keys.filter((k) => k === 'iboto').length).toBe(1)
  })

  it('8. non-regression: butet child, pariban cousin, ompung suhut grandparent, eda Karo sibling', () => {
    expect(resolveAlias('butet', 'Toba')?.kind).toBe('child')
    expect(resolveAlias('pariban', 'Toba')?.kind).toBe('cousin')
    expect(resolveAlias('ompung suhut', 'Toba')?.kind).toBe('grandparent')
    expect(resolveAlias('eda', 'Karo')?.kind).toBe('sibling')
  })

  it('9. negative lock Karo: iboto, suhut, bao, kalin returns null', () => {
    for (const k of ['iboto', 'suhut', 'bao', 'kalin']) {
      expect(resolveAlias(k, 'Karo'), `Karo.${k}`).toBeNull()
    }
  })

  it('10. negative lock alias national: iboto none in KINSHIP_ALIASES global', () => {
    expect(resolveAlias('iboto', 'Sunda')).toBeNull()
    expect(resolveAlias('iboto', 'Jawa')).toBeNull()
  })

  it('11. form data is valid: the note is non-empty, without em dash and without a double minus', () => {
    const note = regionalNote('Toba', 'iboto')
    expect(note.length).toBeGreaterThan(0)
    expect(note).not.toContain('—')
    expect(note).not.toContain('--')
  })

  it('12. idempotent: two address term same, equal to regional map, key Toba without duplicates', () => {
    const a = resolveAlias('iboto', 'Toba')
    const b = resolveAlias('iboto', 'Toba')
    expect(a).toEqual(b)
    expect(b).toEqual(KINSHIP_ALIASES_REGIONAL.Toba['iboto'])
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Toba)
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys).toHaveLength(15) // v253-v bump: parumaen entered // v221-i bump: dongan sa- entered // v220-i bump: pahompu entered // v219-i bump: haha entered
  })

  it('13. kind sibling is a legal member of the union: label id sibling, en sibling', async () => {
    const { KINSHIP_LABELS } = await import('./kinship-labels')
    expect(KINSHIP_LABELS['sibling'].id).toBe('saudara')
    expect(KINSHIP_LABELS['sibling'].en).toBe('sibling')
  })

  it('14. aliasKinds unchanged: regional map does not leak to alias global', () => {
    const kinds = Object.keys(KINSHIP_ALIASES_REGIONAL)
    expect(kinds.sort()).toEqual(['Karo', 'Langkat', 'Simalungun', 'Toba']) // v252-ix bump: Langkat entered)
  })
})
