import { describe, expect, it } from 'vitest'
import { resolveAlias, KINSHIP_ALIASES_REGIONAL } from './kinship-aliases'
import { expectNoteContains, regionalNote } from './__tests__/alias-entry'

describe('kinship-aliases ngerbani Karo (v203-i, kind marriage, sororal polygyny, dual-source)', () => {
  it('1. resolveAlias ngerbani region Karo return kind marriage', () => {
    const r = resolveAlias('ngerbani', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('pernikahan')
  })

  it('2. resolveAlias ngerbani region Karo depth 1', () => {
    expect(resolveAlias('ngerbani', 'Karo')?.depth).toBe(1)
  })

  it('3. resolveAlias ngerbani region Karo region Karo', () => {
    expect(resolveAlias('ngerbani', 'Karo')?.region).toBe('Karo')
  })

  it('4. homonym: NGERBANI uppercase equal to ngerbani (normalization lowercase)', () => {
    expect(resolveAlias('NGERBANI', 'Karo')).toEqual(resolveAlias('ngerbani', 'Karo'))
    expect(resolveAlias('NGERBANI', 'Karo')).not.toBeNull()
  })

  it('5. resolveAlias ngerbani without a region returns null: ngerbani exists only in the regional map for Karo', () => {
    expect(resolveAlias('ngerbani')).toBeNull()
  })

  it('6. resolveAlias ngerbani region Toba returns null', () => {
    expect(resolveAlias('ngerbani', 'Toba')).toBeNull()
  })

  it('7. note contains trace source 1: kamuskaro lemma kawin', () => {
    expectNoteContains('Karo', 'ngerbani', ['kamuskaro', 'kakak beradik'])
  })

  it('8. note contains trace source 2: Singarimbun 1975 DOI bab Marriage', () => {
    expectNoteContains('Karo', 'ngerbani', ['Singarimbun 1975', '10.2307/jj.13167910'])
  })

  it('9. note mentions two independent source', () => {
    expectNoteContains('Karo', 'ngerbani', ['DUA SUMBER independen'])
  })

  it('10. note does not contain an em dash character or a two-minus-sign substitute', () => {
    const note = regionalNote('Karo', 'ngerbani')
    expect(note.includes('\u2014')).toBe(false)
    expect(note.includes('--')).toBe(false)
  })

  it('11. negative lock: term afinitas other (suhut bao kula kalin) remains unregistered', () => {
    expect(resolveAlias('suhut')).toBeNull()
    expect(resolveAlias('bao')).toBeNull()
    expect(resolveAlias('kula')).toBeNull()
    expect(resolveAlias('kalin')).toBeNull()
  })

  it('12. non-regression: eda remains sibling, lemirat remains marriage', () => {
    expect(resolveAlias('eda', 'Karo')?.kind).toBe('sibling')
    expect(resolveAlias('lemirat', 'Karo')?.kind).toBe('pernikahan')
  })

  it('13. guard: object Karo contains exactly 21 keys (v203-i ngerbani add-only, v207-i ngalih add-only raising 20 becomes 21), order sort deterministic without duplicates', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo)
    expect(new Set(keys).size).toBe(keys.length)
    const sorted = [...keys].sort()
    expect(sorted).toEqual(['anak beru', 'anak beru menteri', 'bapa nguda', 'bapa tua', 'batangna', 'bibi', 'diberu', 'eda', 'impal', 'kaka', 'kalimbubu', 'kalimbubu simada dareh', 'kalimbubu singalo bere-bere', 'kalimbubu singalo perbibin', 'kalimbubu singalo perkempun', 'kalimbubu singalo perninin', 'kalimbubu singalo ulu emas', 'kalimbubu siperdemui', 'kempu', 'lemirat', 'mehamat man kalimbubu', 'ngalih', 'ngerbani', 'nini', 'nini bulang', 'nini ribu', 'pak tua', 'pak uda', 'perkembaren', 'puang kalimbubu', 'puang ni puang', 'sepemeren', 'singerana', 'sukut', 'turangku', 'unjuken'])
    expect(keys.length).toBe(36) // v239-i bump 35 jadi 36 (alias perkembaren); v238-i bump 34 jadi 35 (alias kalimbubu singalo perninin); v236-i bump 32 jadi 33 (alias kalimbubu singalo ulu emas);  v235-i bump 31 jadi 32 (alias anak beru menteri); v234-i bump 30 jadi 31 (alias puang ni puang); v232-i bump 28 jadi 29 (alias kalimbubu simada dareh) (alias singerana) (alias kalimbubu siperdemui)
  })

  it('14. idempotent structure: two resolveAlias sequentially result identical (deep equal)', () => {
    const a = resolveAlias('ngerbani', 'Karo')
    const b = resolveAlias('ngerbani', 'Karo')
    expect(a).toEqual(b)
    expect(b).toEqual(KINSHIP_ALIASES_REGIONAL.Karo.ngerbani)
  })

  it('15. kind marriage is a legal member of the KinshipKind union and the id/en label is registered (v201-i, living)', async () => {
    const labels = await import('./kinship-labels')
    expect(Object.keys(labels.KINSHIP_LABELS)).toContain('pernikahan')
    expect(labels.KINSHIP_LABELS['pernikahan'].id.length).toBeGreaterThan(0)
    expect(labels.KINSHIP_LABELS['pernikahan'].en.length).toBeGreaterThan(0)
  })
})
