import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES_REGIONAL, resolveAlias } from './kinship-aliases'

// Evidence DOI:
// Ginting 2017 OSF Preprints DOI 10.31227/osf.io/mz6kh_v1 line 2098 and 3213-3214
//  (siperdemui uncle based on kinship from the family of the woman married)
// Rambe et al. 2025 JAMPARING 3(1) DOI 10.57235/jamparing.v3i1.4771 line 198-199
//  (all kalimbubu by marriage of the sukut, sembuyak and senina)
describe('kinship-aliases kalimbubu siperdemui Karo (v233-i, marriage depth 1, kalimbubu marriage from sukut sembuyak senina)', () => {
  it('registered entry in the block Karo with all four fields complete', () => {
    const e = KINSHIP_ALIASES_REGIONAL.Karo['kalimbubu siperdemui']
    expect(e).toBeDefined()
    expect(e.kind).toBe('pernikahan')
    expect(e.depth).toBe(1)
    expect(e.region).toBe('Karo')
  })

  it('positive: resolveAlias with region Karo, kind marriage depth 1', () => {
    const r = resolveAlias('kalimbubu siperdemui', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('pernikahan')
    expect(r?.depth).toBe(1)
  })

  it('positive: normalization capitalization and space', () => {
    expect(resolveAlias('Kalimbubu Siperdemui', 'Karo')?.depth).toBe(1)
    expect(resolveAlias('KALIMBUBU SIPERDEMUI', 'Karo')?.depth).toBe(1)
    expect(resolveAlias('  kalimbubu  siperdemui ', 'Karo')?.depth).toBe(1)
  })

  it('negative: without a region none (regional map)', () => {
    expect(resolveAlias('kalimbubu siperdemui')).toBeNull()
  })

  it('negative: other region none', () => {
    expect(resolveAlias('kalimbubu siperdemui', 'Toba')).toBeNull()
    expect(resolveAlias('kalimbubu siperdemui', 'Simalungun')).toBeNull()
  })

  it('negative: pedemui bare none (homonym, only appears in compound siperdemui)', () => {
    expect(resolveAlias('pedemui', 'Karo')).toBeNull()
    expect(KINSHIP_ALIASES_REGIONAL.Karo['pedemui']).toBeUndefined()
  })

  it('negative: si er bare none (homonym, Si Er Pedemui only variant spelling in the note)', () => {
    expect(resolveAlias('si er', 'Karo')).toBeNull()
    expect(resolveAlias('si er pedemui', 'Karo')).toBeNull()
    expect(KINSHIP_ALIASES_REGIONAL.Karo['si er']).toBeUndefined()
  })

  it('negative: erkimbang bare none, separate entry deliberately not created (disparity Ginting vs JAMPARING)', () => {
    expect(resolveAlias('erkimbang', 'Karo')).toBeNull()
    expect(resolveAlias('sierkimbang', 'Karo')).toBeNull()
    expect(KINSHIP_ALIASES_REGIONAL.Karo['erkimbang']).toBeUndefined()
  })

  it('negative: truncated formula none (kalimbubu siper)', () => {
    expect(resolveAlias('kalimbubu siper', 'Karo')).toBeNull()
  })

  it('disparity: note contains mention Ginting equates Si Er Pedemui with si Erkimbang and stance entry erkimbang not created', () => {
    const note = resolveAlias('kalimbubu siperdemui', 'Karo')?.note ?? ''
    expect(note).toContain('Si Er Pedemui')
    expect(note).toContain('Erkimbang')
    expect(note).toContain('entri erkimbang terpisah sengaja tidak dibuat')
  })

  it('evidence: note dual-source contains DOI Ginting 2017 OSF and JAMPARING Rambe 2025', () => {
    const note = resolveAlias('kalimbubu siperdemui', 'Karo')?.note ?? ''
    expect(note).toContain('10.31227/osf.io/mz6kh_v1')
    expect(note).toContain('baris 2098 dan 3213-3214')
    expect(note).toContain('10.57235/jamparing.v3i1.4771')
    expect(note).toContain('baris 198-199')
  })

  it('evidence: verbatim JAMPARING all kalimbubu by marriage of the sukut sembuyak and senina', () => {
    const note = resolveAlias('kalimbubu siperdemui', 'Karo')?.note ?? ''
    expect(note).toContain('sukut, sembuyak, dan senina')
    expect(note).toContain('pihak perempuan yang dinikahi')
  })

  it('non-regression: structure alias Karo remains intact, kalimbubu basis marriage depth 1', () => {
    const r = resolveAlias('kalimbubu', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('pernikahan')
    expect(r?.depth).toBe(1)
    expect(resolveAlias('kalimbubu simada dareh', 'Karo')?.depth).toBe(1)
    expect(resolveAlias('puang kalimbubu', 'Karo')?.depth).toBe(2)
  })

  it('guard: object Karo up exactly 29 becomes 30 keys, siperdemui alphabetical insertion between singalo perkempun and puang kalimbubu', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo)
    expect(keys.length).toBe(36) // v239-i bump 35 jadi 36 (alias perkembaren); v238-i bump 34 jadi 35 (alias kalimbubu singalo perninin); v236-i bump 32 jadi 33 (alias kalimbubu singalo ulu emas);  v235-i bump 31 jadi 32 (alias anak beru menteri); v234-i bump 30 jadi 31 (alias puang ni puang); v233-i bump 29 jadi 30 (alias kalimbubu siperdemui)
    expect(keys).toContain('kalimbubu siperdemui')
    const sorted = [...keys].sort()
    const i = sorted.indexOf('kalimbubu siperdemui')
    expect(sorted[i - 1]).toBe('kalimbubu singalo ulu emas') // v236-i: pendahulu alfabetis siperdemui kini singalo ulu emas (ulu < siperdemui), sebelumnya perkempun
    expect(sorted[i + 1]).toBe('kempu')
  })
})
