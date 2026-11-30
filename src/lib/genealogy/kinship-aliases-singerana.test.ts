import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES_REGIONAL, resolveAlias } from './kinship-aliases'

describe('kinship-aliases singerana Karo (v229-i, role custom anak beru in marriage, depth 1)', () => {
  it('entry singerana registered in the block Karo with all four fields complete', () => {
    const e = KINSHIP_ALIASES_REGIONAL.Karo.singerana
    expect(e).toBeDefined()
    expect(e.kind).toBe('pernikahan')
    expect(e.depth).toBe(1)
    expect(e.region).toBe('Karo')
    expect((e.note ?? '').length).toBeGreaterThan(50)
  })

  it('resolves fully via resolveAlias region Karo', () => {
    const e = resolveAlias('singerana', 'Karo')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('pernikahan')
    expect(e?.depth).toBe(1)
  })

  it('negative convention for regions: without a region there is none; the Karo entry needs an explicit region argument', () => {
    expect(resolveAlias('singerana')).toBeNull()
    expect(resolveAlias('singerana', 'Toba')).toBeNull()
  })

  it('normalization case-insensitive and trim remains resolve', () => {
    expect(resolveAlias(' Singerana ', 'Karo')).not.toBeNull()
    expect(resolveAlias('SINGERANA', 'Karo')?.depth).toBe(1)
  })

  it('note contains tri-source: OSF DOI, JAMPARING DOI, EUDL DOI', () => {
    const note = resolveAlias('singerana', 'Karo')?.note ?? ''
    expect(note).toContain('10.31227/osf.io/mz6kh_v1')
    expect(note).toContain('10.57235/jamparing.v3i1.4771')
    expect(note).toContain('10.4108/eai.20-9-2019.2296621')
  })

  it('note contains substance role: speaks, language santun mehamat, not party kalimbubu giver', () => {
    const note = resolveAlias('singerana', 'Karo')?.note ?? ''
    expect(note).toContain('berbicara')
    expect(note).toContain('mehamat')
    expect(note).toContain('pengambil perempuan')
    expect(note).toContain('bukan pihak kalimbubu pemberi perempuan')
  })

  it('negative homonym: ngera bare none, must not match singerana', () => {
    expect(KINSHIP_ALIASES_REGIONAL.Karo.ngera).toBeUndefined()
    expect(resolveAlias('ngera', 'Karo')).toBeNull()
    expect(resolveAlias('ngera')).toBeNull()
  })

  it('negative homonym: anak beru bare remains map existing entry, not singerana', () => {
    const ab = resolveAlias('anak beru', 'Karo')
    expect(ab?.kind).toBe('pernikahan')
    expect(ab?.depth).toBe(1)
    expect((ab?.note ?? '')).toContain('penerima perempuan')
    expect((ab?.note ?? '')).not.toContain('10.4108/eai.20-9-2019.2296621')
  })

  it('negative reciprocity: note not claims singerana in wife-giver side kalimbubu', () => {
    const note = resolveAlias('singerana', 'Karo')?.note ?? ''
    expect(note).not.toContain('singerana adalah pemberi')
  })

  it('negative collision v227-i: metenget ersenina and metami man anak beru remains absent as key', () => {
    expect(KINSHIP_ALIASES_REGIONAL.Karo['metenget ersenina']).toBeUndefined()
    expect(resolveAlias('metenget ersenina', 'Karo')).toBeNull()
    expect(KINSHIP_ALIASES_REGIONAL.Karo['metami man anak beru']).toBeUndefined()
    expect(resolveAlias('metami man anak beru', 'Karo')).toBeNull()
  })

  it('non-regression: kalimbubu and puang kalimbubu does not overwrite the entry singerana', () => {
    expect(resolveAlias('kalimbubu', 'Karo')?.depth).toBe(1)
    expect(resolveAlias('kalimbubu', 'Karo')?.note).toContain('pemberi perempuan')
    expect(resolveAlias('puang kalimbubu', 'Karo')?.depth).toBe(2)
  })

  it('non-regression: compound mehamat man kalimbubu v227-i remains depth 2 intact', () => {
    const e = resolveAlias('mehamat man kalimbubu', 'Karo')
    expect(e?.kind).toBe('pernikahan')
    expect(e?.depth).toBe(2)
  })

  it('guard: object Karo up exactly 27 becomes 28 keys, singerana alphabetical insertion between sepemeren and sukut', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo)
    expect(keys.length).toBe(36) // v239-i bump 35 jadi 36 (alias perkembaren); v238-i bump 34 jadi 35 (alias kalimbubu singalo perninin); v236-i bump 32 jadi 33 (alias kalimbubu singalo ulu emas);  v235-i bump 31 jadi 32 (alias anak beru menteri); v234-i bump 30 jadi 31 (alias puang ni puang); v232-i bump 28 jadi 29 (alias kalimbubu simada dareh) (alias kalimbubu siperdemui)
    expect(keys).toContain('singerana')
    const sorted = [...keys].sort()
    const i = sorted.indexOf('singerana')
    expect(sorted[i - 1]).toBe('sepemeren')
    expect(sorted[i + 1]).toBe('sukut')
  })

  it('guard regional map remains three region, Toba not touched', () => {
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL).sort()).toEqual(['Karo', 'Langkat', 'Simalungun', 'Toba']) // v252-ix bump: Langkat entered)
    expect(KINSHIP_ALIASES_REGIONAL.Toba.singerana).toBeUndefined()
  })
})
