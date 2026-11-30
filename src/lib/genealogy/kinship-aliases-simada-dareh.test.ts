import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES_REGIONAL, resolveAlias } from './kinship-aliases'

describe('kinship-aliases kalimbubu simada dareh Karo (v232-i, marriage depth 1, giver woman path father)', () => {
  it('registered entry in the block Karo with all four fields complete', () => {
    const e = KINSHIP_ALIASES_REGIONAL.Karo['kalimbubu simada dareh']
    expect(e).toBeDefined()
    expect(e.kind).toBe('pernikahan')
    expect(e.depth).toBe(1)
    expect(e.region).toBe('Karo')
  })

  it('positive: resolveAlias with region Karo', () => {
    const r = resolveAlias('kalimbubu simada dareh', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('pernikahan')
    expect(r?.depth).toBe(1)
  })

  it('positive: normalization capitalization and space', () => {
    expect(resolveAlias('Kalimbubu Simada Dareh', 'Karo')?.depth).toBe(1)
    expect(resolveAlias('KALIMBUBU SIMADA DAREH', 'Karo')?.depth).toBe(1)
    expect(resolveAlias('  kalimbubu  simada  dareh ', 'Karo')?.depth).toBe(1)
  })

  it('negative: without a region none (regional map)', () => {
    expect(resolveAlias('kalimbubu simada dareh')).toBeNull()
  })

  it('negative: other region none', () => {
    expect(resolveAlias('kalimbubu simada dareh', 'Toba')).toBeNull()
    expect(resolveAlias('kalimbubu simada dareh', 'Simalungun')).toBeNull()
  })

  it('negative: simada bare none (homonym)', () => {
    expect(resolveAlias('simada', 'Karo')).toBeNull()
    expect(KINSHIP_ALIASES_REGIONAL.Karo['simada']).toBeUndefined()
  })

  it('negative: dareh bare none (homonym)', () => {
    expect(resolveAlias('dareh', 'Karo')).toBeNull()
    expect(KINSHIP_ALIASES_REGIONAL.Karo['dareh']).toBeUndefined()
  })

  it('negative: truncated formula none (kalimbubu simada)', () => {
    expect(resolveAlias('kalimbubu simada', 'Karo')).toBeNull()
  })

  it('negative: reciprocity, anak beru taker remains separate entry (direction female giver in simada dareh)', () => {
    const ab = resolveAlias('anak beru', 'Karo')
    expect(ab).not.toBeNull()
    expect(ab?.kind).toBe('pernikahan')
    const note = resolveAlias('kalimbubu simada dareh', 'Karo')?.note ?? ''
    expect(note).toContain('pemberi')
    expect(note).toContain('pengambil tetap anak beru')
  })

  it('evidence: note dual-source contains DOI Ginting 2017 OSF and JAMPARING Rambe 2025', () => {
    const note = resolveAlias('kalimbubu simada dareh', 'Karo')?.note ?? ''
    expect(note).toContain('10.31227/osf.io/mz6kh_v1')
    expect(note).toContain('baris 2095-2096 dan 3212-3213')
    expect(note).toContain('10.57235/jamparing.v3i1.4771')
    expect(note).toContain('baris 196')
  })

  it('evidence: verbatim Rambe 2025 only available for women and phrase giver woman', () => {
    const note = resolveAlias('kalimbubu simada dareh', 'Karo')?.note ?? ''
    expect(note).toContain('only available for women')
    expect(note).toContain('pemberi wanita')
  })

  it('non-regression: kalimbubu basis remains marriage depth 1 Karo', () => {
    const r = resolveAlias('kalimbubu', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('pernikahan')
    expect(r?.depth).toBe(1)
  })

  it('non-regression: puang kalimbubu remains depth 2 (v226-i)', () => {
    expect(resolveAlias('puang kalimbubu', 'Karo')?.depth).toBe(2)
  })

  it('guard: object Karo up exactly 28 becomes 29 keys, simada dareh alphabetical insertion between kalimbubu and singalo bere-bere', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo)
    expect(keys.length).toBe(36) // v239-i bump 35 jadi 36 (alias perkembaren); v238-i bump 34 jadi 35 (alias kalimbubu singalo perninin); v236-i bump 32 jadi 33 (alias kalimbubu singalo ulu emas);  v235-i bump 31 jadi 32 (alias anak beru menteri); v234-i bump 30 jadi 31 (alias puang ni puang); v232-i bump 28 jadi 29 (alias kalimbubu simada dareh) (alias kalimbubu siperdemui)
    expect(keys).toContain('kalimbubu simada dareh')
    const sorted = [...keys].sort()
    const i = sorted.indexOf('kalimbubu simada dareh')
    expect(sorted[i - 1]).toBe('kalimbubu')
    expect(sorted[i + 1]).toBe('kalimbubu singalo bere-bere')
  })
})
