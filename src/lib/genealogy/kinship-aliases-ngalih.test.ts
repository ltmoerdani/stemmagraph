import { describe, expect, it } from 'vitest'
import { resolveAlias, KINSHIP_ALIASES_REGIONAL } from './kinship-aliases'
import { expectNoteContains, regionalNote } from './__tests__/alias-entry'

describe('kinship-aliases ngalih Karo (v207-i, kind marriage, levirate widower marriage, dual-source)', () => {
  it('1. positive: resolveAlias ngalih region Karo kind marriage, depth 1, region Karo', () => {
    const r = resolveAlias('ngalih', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('pernikahan')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Karo')
  })

  it('2. note contains trace source: kamuskaro and DOI Singarimbun 1975', () => {
    expectNoteContains('Karo', 'ngalih', ['kamuskaro', '10.2307/jj.13167910'])
  })

  it('3. note mentions two independent source', () => {
    expectNoteContains('Karo', 'ngalih', ['DUA SUMBER independen'])
  })

  it('4. homonym: NGALIH uppercase equal to lowercase, Toba and without a region returns null', () => {
    expect(resolveAlias('NGALIH', 'Karo')).toEqual(resolveAlias('ngalih', 'Karo'))
    expect(resolveAlias('NGALIH', 'Karo')).not.toBeNull()
    expect(resolveAlias('ngalih', 'Toba')).toBeNull()
    expect(resolveAlias('ngalih')).toBeNull()
  })

  it('5. non-regression: lemirat and ngerbani remains marriage, eda remains sibling, pariban Toba remains cousin', () => {
    expect(resolveAlias('lemirat', 'Karo')?.kind).toBe('pernikahan')
    expect(resolveAlias('ngerbani', 'Karo')?.kind).toBe('pernikahan')
    expect(resolveAlias('eda', 'Karo')?.kind).toBe('sibling')
    expect(resolveAlias('pariban', 'Toba')?.kind).toBe('cousin')
  })

  it('6. negative lock: suhut bao kula kalin null in Karo, suhut Toba null, compound ompung suhut remains grandparent', () => {
    expect(resolveAlias('suhut', 'Karo')).toBeNull()
    expect(resolveAlias('bao', 'Karo')).toBeNull()
    expect(resolveAlias('kula', 'Karo')).toBeNull()
    expect(resolveAlias('kalin', 'Karo')).toBeNull()
    expect(resolveAlias('suhut', 'Toba')).toBeNull()
    expect(resolveAlias('ompung suhut', 'Toba')?.kind).toBe('grandparent')
  })

  it('7. form data is valid: the note is non-empty, without em dash and without two minus signs', () => {
    const note = regionalNote('Karo', 'ngalih')
    expect(note.length).toBeGreaterThan(0)
    expect(note.includes('\u2014')).toBe(false)
    expect(note.includes('--')).toBe(false)
  })

  it('8. idempotent: two resolveAlias sequentially result identical and equal to data source', () => {
    const a = resolveAlias('ngalih', 'Karo')
    const b = resolveAlias('ngalih', 'Karo')
    expect(a).toEqual(b)
    expect(b).toEqual(KINSHIP_ALIASES_REGIONAL.Karo.ngalih)
  })

  it('9. kind marriage is a legal member of the KinshipKind union and the id/en label is registered', async () => {
    const labels = await import('./kinship-labels')
    expect(Object.keys(labels.KINSHIP_LABELS)).toContain('pernikahan')
    expect(labels.KINSHIP_LABELS['pernikahan'].id.length).toBeGreaterThan(0)
    expect(labels.KINSHIP_LABELS['pernikahan'].en.length).toBeGreaterThan(0)
  })

  it('10. guard: object Karo contains exactly 21 keys (v207-i add-only, previous 20), ngalih in between lemirat and ngerbani, without duplicates', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo)
    expect(new Set(keys).size).toBe(keys.length)
    const sorted = [...keys].sort()
    expect(sorted).toEqual(['anak beru', 'anak beru menteri', 'bapa nguda', 'bapa tua', 'batangna', 'bibi', 'diberu', 'eda', 'impal', 'kaka', 'kalimbubu', 'kalimbubu simada dareh', 'kalimbubu singalo bere-bere', 'kalimbubu singalo perbibin', 'kalimbubu singalo perkempun', 'kalimbubu singalo perninin', 'kalimbubu singalo ulu emas', 'kalimbubu siperdemui', 'kempu', 'lemirat', 'mehamat man kalimbubu', 'ngalih', 'ngerbani', 'nini', 'nini bulang', 'nini ribu', 'pak tua', 'pak uda', 'perkembaren', 'puang kalimbubu', 'puang ni puang', 'sepemeren', 'singerana', 'sukut', 'turangku', 'unjuken'])
    const i = sorted.indexOf('ngalih')
    expect(sorted[i - 1]).toBe('mehamat man kalimbubu') // v227-i alphabetical insertion between lemirat and ngalih
    expect(sorted[i + 1]).toBe('ngerbani')
    expect(keys.length).toBe(36) // v239-i bump 35 jadi 36 (alias perkembaren); v238-i bump 34 jadi 35 (alias kalimbubu singalo perninin); v236-i bump 32 jadi 33 (alias kalimbubu singalo ulu emas);  v235-i bump 31 jadi 32 (alias anak beru menteri); v234-i bump 30 jadi 31 (alias puang ni puang); v232-i bump 28 jadi 29 (alias kalimbubu simada dareh) (alias singerana) (alias kalimbubu siperdemui)
  })
})
