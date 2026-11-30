import { describe, expect, it } from 'vitest'
import { aliasKinds, resolveAlias, KINSHIP_ALIASES_REGIONAL } from './kinship-aliases'
import { expectNoteContains, regionalNote } from './__tests__/alias-entry'

describe('kinship-aliases namboru Toba (v212-i, kind parent-sibling, FOUR SOURCES)', () => {
  it('1. resolveAlias namboru region Toba return kind parent-sibling', () => {
    const r = resolveAlias('namboru', 'Toba')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent-sibling')
  })

  it('2. resolveAlias namboru region Toba depth 1', () => {
    expect(resolveAlias('namboru', 'Toba')?.depth).toBe(1)
  })

  it('3. resolveAlias namboru region Toba berregion Toba', () => {
    expect(resolveAlias('namboru', 'Toba')?.region).toBe('Toba')
  })

  it('4. homonym: NAMBORU uppercase equal to namboru (normalization lowercase)', () => {
    expect(resolveAlias('NAMBORU', 'Toba')).toEqual(resolveAlias('namboru', 'Toba'))
    expect(resolveAlias('NAMBORU', 'Toba')).not.toBeNull()
  })

  it('5. namboru without a region returns null: it exists only in the regional map for Toba', () => {
    expect(resolveAlias('namboru')).toBeNull()
  })

  it('6. namboru region non-Toba (Karo, Jawa) returns null', () => {
    expect(resolveAlias('namboru', 'Karo')).toBeNull()
    expect(resolveAlias('namboru', 'Jawa')).toBeNull()
  })

  it('7. note contains trace source 1: kamusbatak gloss saudari father', () => {
    expectNoteContains('Toba', 'namboru', ['kamusbatak', 'namboru.html', 'saudari ayah'])
  })

  it('8. note contains trace source 2 and 3: van der Tuuk 1861 vol 2 and vol 1 gloss vader zuster', () => {
    expectNoteContains('Toba', 'namboru', ['van der Tuuk 1861', 'baris 43749', 'baris 43993', 'vader zuster'])
  })

  it('9. note contains trace source 4: Meerwaldt 1904 line 8343', () => {
    expectNoteContains('Toba', 'namboru', ['Meerwaldt 1904', 'baris 8343', 'zuster van iemands vader'])
  })

  it('10. note mentions FOUR SOURCES and reference evidence notes', () => {
    expectNoteContains('Toba', 'namboru', ['EMPAT SUMBER', 'notes/2026-10-03-evidence-tuuk-vol2-seg5-10-namboru'])
  })

  it('11. note does not contain an em dash character or a two-minus-sign substitute', () => {
    const note = regionalNote('Toba', 'namboru')
    expect(note.includes('\u2014')).toBe(false)
    expect(note.includes('--')).toBe(false)
  })

  it('12. aliasKinds contains parent-sibling and the entry kind is a legal member of KinshipKind', async () => {
    expect(aliasKinds()).toBeDefined()
    const kinds = new Set(Object.values(KINSHIP_ALIASES_REGIONAL).flatMap((m) => Object.values(m).map((e) => e.kind)))
    expect(kinds.has('parent-sibling')).toBe(true)
    const labels = await import('./kinship-labels')
    expect(Object.keys(labels.KINSHIP_LABELS)).toContain('parent-sibling')
  })

  it('13. non-regression: neighbor amangboru and iboto remains present in Toba with kind original', () => {
    expect(resolveAlias('amangboru', 'Toba')?.kind).toBe('pernikahan')
    expect(resolveAlias('iboto', 'Toba')).not.toBeNull()
    expect(resolveAlias('butet', 'Toba')?.kind).toBe('child')
  })

  it('14. lock guard Toba: exactly six keys in sorted order after insertion namboru', () => {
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
})
