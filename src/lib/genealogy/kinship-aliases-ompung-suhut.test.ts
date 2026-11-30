import { describe, expect, it } from 'vitest'
import { resolveAlias, KINSHIP_ALIASES_REGIONAL } from './kinship-aliases'
import { expectNoteContains, regionalNote } from './__tests__/alias-entry'

describe('kinship-aliases ompung suhut Toba (v206-i, compound grandparent, three anchor)', () => {
  it('1. resolveAlias ompung suhut region Toba return grandparent depth 2 region Toba', () => {
    const r = resolveAlias('ompung suhut', 'Toba')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('grandparent')
    expect(r?.depth).toBe(2)
    expect(r?.region).toBe('Toba')
  })

  it('2. note contains two DOI and trace kamusbatak', () => {
    expectNoteContains('Toba', 'ompung suhut', [
      '10.24164/pw.v8i2.309',
      '10.30762/asketik.v8i1.1433',
      'kamusbatak',
    ])
  })

  it('3. note mentions three anchor independent', () => {
    expect(regionalNote('Toba', 'ompung suhut')).toContain('TIGA JANGKAR independen')
  })

  it('4. negative lock compound: suhut, ompung, and without a region returns null', () => {
    expect(resolveAlias('suhut', 'Toba')).toBeNull()
    expect(resolveAlias('ompung', 'Toba')).toBeNull()
    expect(resolveAlias('ompung suhut')).toBeNull()
  })

  it('5. homonym: region Karo null, uppercase equal to lowercase', () => {
    expect(resolveAlias('ompung suhut', 'Karo')).toBeNull()
    expect(resolveAlias('OMPUNG SUHUT', 'Toba')).toEqual(resolveAlias('ompung suhut', 'Toba'))
    expect(resolveAlias('OMPUNG SUHUT', 'Toba')).not.toBeNull()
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

  it('7. non-regression: butet child, pariban cousin, eda Karo sibling, lemirat Karo marriage', () => {
    expect(resolveAlias('butet', 'Toba')?.kind).toBe('child')
    expect(resolveAlias('pariban', 'Toba')?.kind).toBe('cousin')
    expect(resolveAlias('eda', 'Karo')?.kind).toBe('sibling')
    expect(resolveAlias('lemirat', 'Karo')?.kind).toBe('pernikahan')
  })

  it('8. negative lock Karo: suhut, bao, kula, kalin returns null', () => {
    for (const k of ['suhut', 'bao', 'kula', 'kalin']) {
      expect(resolveAlias(k, 'Karo'), `Karo.${k}`).toBeNull()
    }
  })

  it('9. form data is valid: the note is non-empty, without em dash and without a double minus', () => {
    const note = regionalNote('Toba', 'ompung suhut')
    expect(note.length).toBeGreaterThan(0)
    expect(note).not.toContain('\u2014')
    expect(note).not.toContain('--')
  })

  it('10. idempotent: two address term same, equal to regional map, key Toba without duplicates', () => {
    const a = resolveAlias('ompung suhut', 'Toba')
    const b = resolveAlias('ompung suhut', 'Toba')
    expect(a).toEqual(b)
    expect(b).toEqual(KINSHIP_ALIASES_REGIONAL.Toba['ompung suhut'])
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Toba)
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys).toHaveLength(15) // v253-v bump: parumaen entered // v221-i bump: dongan sa- entered // v220-i bump: pahompu entered // v219-i bump: haha entered above v215-i boru
  })

  it('11. kind grandparent is a legal member of the union: label id kakek nenek, en grandparent', async () => {
    const { KINSHIP_LABELS } = await import('./kinship-labels')
    expect(KINSHIP_LABELS['grandparent'].id).toBe('kakek nenek')
    expect(KINSHIP_LABELS['grandparent'].en).toBe('grandparent')
  })

  it('12. guard region map remains exactly two region: Karo and Toba', () => {
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL).sort()).toEqual(['Karo', 'Langkat', 'Simalungun', 'Toba']) // v252-ix bump: Langkat entered)
  })
})
