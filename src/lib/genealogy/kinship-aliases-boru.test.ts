import { describe, expect, it } from 'vitest'
import { resolveAlias, KINSHIP_ALIASES, KINSHIP_ALIASES_REGIONAL } from './kinship-aliases'
import { expectNoteContains, regionalEntry, regionalNote } from './__tests__/alias-entry'

describe('kinship-aliases boru Toba (v215-i, kind marriage, anak boru, group penerima istri, THREE SOURCES)', () => {
  it('1. positive: boru Toba kind marriage, depth 1, region Toba', () => {
    const r = resolveAlias('boru', 'Toba')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('pernikahan')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Toba')
  })

  it('2. case-insensitive and trim: BORU and " Boru " equal to boru', () => {
    expect(resolveAlias('BORU', 'Toba')).toEqual(resolveAlias('boru', 'Toba'))
    expect(resolveAlias('  Boru ', 'Toba')).toEqual(resolveAlias('boru', 'Toba'))
  })

  it('3. without a region returns null, there is no entry in the global map', () => {
    expect(resolveAlias('boru')).toBeNull()
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('boru')
  })

  it('4. region non-Toba (Karo, Jawa) returns null', () => {
    expect(resolveAlias('boru', 'Karo')).toBeNull()
    expect(resolveAlias('boru', 'Jawa')).toBeNull()
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL.Karo)).not.toContain('boru')
  })

  it('5. note contains THREE external SOURCES with supporting lemmas', () => {
    expectNoteContains('Toba', 'boru', [
      'Vergouwen 1964',
      'anak boru',
      'boru parsadaan',
      'boru sihabolonan',
      'boru gomgoman',
    ])
    expectNoteContains('Toba', 'boru', ['Bruner 1974', 'in-marrying boru families'])
    expectNoteContains('Toba', 'boru', ['Barbier-Mueller 2011', 'Boru X'])
  })

  it('6. note contains reference dictionary Tuuk vol 2 and gloss dochter, schoonzuster without enum separate', () => {
    expectNoteContains('Toba', 'boru', [
      'van der Tuuk 1861',
      'vol 2',
      'dochter',
      'bruid',
      'schoonzuster',
      'namora',
      'notes/504',
      'notes/505',
    ])
    expectNoteContains('Toba', 'boru', ['wife-takers', 'affinal'])
    expect(regionalEntry('Toba', 'boru').kind).toBe('pernikahan')
  })

  it('7. form data is valid: the note is non-empty, without em dash and without a double minus', () => {
    const note = regionalNote('Toba', 'boru')
    expect(note.length).toBeGreaterThan(0)
    expect(note).not.toContain('\u2014')
    expect(note).not.toContain('--')
  })

  it('8. non-regression: tulang Toba remains parent-sibling depth 1', () => {
    const r = resolveAlias('tulang', 'Toba')
    expect(r?.kind).toBe('parent-sibling')
    expect(r?.depth).toBe(1)
  })

  it('9. non-regression: amangboru Toba marriage, lemirat Karo marriage, eda Karo sibling', () => {
    expect(resolveAlias('amangboru', 'Toba')?.kind).toBe('pernikahan')
    expect(resolveAlias('lemirat', 'Karo')?.kind).toBe('pernikahan')
    expect(resolveAlias('eda', 'Karo')?.kind).toBe('sibling')
  })

  it('10. negative lock: tongah, samangat, dongan remains null in Toba', () => {
    for (const k of ['tongah', 'samangat', 'dongan']) {
      expect(resolveAlias(k, 'Toba'), `Toba.${k}`).toBeNull()
    }
  })

  it('11. guard Toba: exactly ten keys in sorted order, toHaveLength 10 and toEqual array', () => {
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

  it('12. idempotent: key boru exactly one, resolveAlias deterministic, qualifier undefined', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Toba)
    expect(keys.filter((k) => k === 'boru')).toHaveLength(1)
    expect(new Set(keys).size).toBe(keys.length)
    const a = resolveAlias('boru', 'Toba')
    const b = resolveAlias('boru', 'Toba')
    expect(a).toEqual(b)
    expect(b).toEqual(KINSHIP_ALIASES_REGIONAL.Toba['boru'])
    expect(regionalEntry('Toba', 'boru').qualifier).toBeUndefined()
  })

  it('13. order insertion: boru berada exactly after tulang in the block Toba', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Toba)
    expect(keys.indexOf('boru')).toBe(keys.indexOf('tulang') + 1)
  })
})
