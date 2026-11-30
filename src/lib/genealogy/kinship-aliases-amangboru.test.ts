import { describe, expect, it } from 'vitest'
import { resolveAlias, KINSHIP_ALIASES_REGIONAL } from './kinship-aliases'
import { expectNoteContains, regionalEntry, regionalNote } from './__tests__/alias-entry'

describe('kinship-aliases amangboru Toba (v209-i, kind marriage, FBH, node affinal one marriage)', () => {
  it('1. positive: resolveAlias amangboru region Toba kind marriage, depth 1, region Toba', () => {
    const r = resolveAlias('amangboru', 'Toba')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('pernikahan')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Toba')
  })

  it('2. case-insensitive: AMANGBORU equal to amangboru', () => {
    expect(resolveAlias('AMANGBORU', 'Toba')).not.toBeNull()
    expect(resolveAlias('AMANGBORU', 'Toba')).toEqual(resolveAlias('amangboru', 'Toba'))
  })

  it('3. entry exists in KINSHIP_ALIASES_REGIONAL.Toba and equal to result resolveAlias', () => {
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL.Toba)).toContain('amangboru')
    expect(resolveAlias('amangboru', 'Toba')).toEqual(KINSHIP_ALIASES_REGIONAL.Toba['amangboru'])
  })

  it('4. note contains Bruner 1974 and DOI Nainggolan 2014', () => {
    expectNoteContains('Toba', 'amangboru', ['Bruner 1974', '10.7603/s40742-014-0003-9'])
  })

  it('5. note contains gloss FBH and node affinal one marriage', () => {
    expectNoteContains('Toba', 'amangboru', [
      'father sister husband',
      'FBH',
      'affinal',
      'satu pernikahan',
    ])
  })

  it('6. note contains seven source: Tuuk, Bruner, Iwabuchi, Bibliografi, Barbier-Muller, Nainggolan, detikcom', () => {
    expectNoteContains('Toba', 'amangboru', [
      'Tuuk 1861',
      'h631',
      'Bruner 1974',
      'h38',
      'Iwabuchi 1994',
      'h320',
      'Bibliografi 1974',
      'h506',
      'Barbier-Muller 2002',
      'h382',
      'Nainggolan 2014',
      'GSTF Journal on Education',
      'detikcom 14 Jun 2023',
    ])
  })

  it('7. none in the block Karo: resolveAlias null and key there is no', () => {
    expect(resolveAlias('amangboru', 'Karo')).toBeNull()
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL.Karo)).not.toContain('amangboru')
  })

  it('8. without a region returns null: amangboru is only in the regional map for Toba', () => {
    expect(resolveAlias('amangboru')).toBeNull()
  })

  it('9. non-regression: butet child, pariban cousin, ompung suhut grandparent, lemirat Karo marriage', () => {
    expect(resolveAlias('butet', 'Toba')?.kind).toBe('child')
    expect(resolveAlias('pariban', 'Toba')?.kind).toBe('cousin')
    expect(resolveAlias('ompung suhut', 'Toba')?.kind).toBe('grandparent')
    expect(resolveAlias('lemirat', 'Karo')?.kind).toBe('pernikahan')
  })

  it('10. kind marriage is a legal member of the KinshipKind union and the label is registered', async () => {
    const labels = await import('./kinship-labels')
    expect(Object.keys(labels.KINSHIP_LABELS)).toContain('pernikahan')
    expect(labels.KINSHIP_LABELS['pernikahan'].en).toBe('affinal relation')
  })

  it('11. form data is valid: the note is non-empty, without em dash and without a double minus', () => {
    const note = regionalNote('Toba', 'amangboru')
    expect(note.length).toBeGreaterThan(0)
    expect(note).not.toContain('\u2014')
    expect(note).not.toContain('--')
  })

  it('12. guard Toba contains exactly 6 keys in sorted order (v212-i bump, namboru add-only)', () => {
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

  it('13. idempotent: key amangboru exactly one, two address term same, entry has no qualifier', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Toba)
    expect(keys.filter((k) => k === 'amangboru')).toHaveLength(1)
    expect(new Set(keys).size).toBe(keys.length)
    expect(resolveAlias('amangboru', 'Toba')).toEqual(resolveAlias('amangboru', 'Toba'))
    expect(regionalEntry('Toba', 'amangboru').qualifier).toBeUndefined()
  })

  it('14. negative lock: term near (amang) is not also registered in Toba (v214-i: tulang, v215-i: boru exits from list negative because now registered)', () => {
    for (const k of ['amang']) {
      expect(resolveAlias(k, 'Toba'), `Toba.${k}`).toBeNull()
    }
  })
})
