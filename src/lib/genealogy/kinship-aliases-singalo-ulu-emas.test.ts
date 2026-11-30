import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES_REGIONAL, resolveAlias } from './kinship-aliases'

// Evidence DOI:
// Ginting 2017 OSF Preprints DOI 10.31227/osf.io/mz6kh_v1 line 2123 and 2145
//  (si ngalo ulu emas, brother mother; Luah Kalimbubu singalo ulu emas)
// Rambe et al. 2025 JAMPARING 3(1) DOI 10.57235/jamparing.v3i1.4771 line 214
//  (Kalimbubu Singalo Ulu Emas, sierkimbang bapa si empo or simupus si empo)
// Tarigan 2019 EUDL NICCT DOI 10.4108/eai.20-9-2019.2296621 line 81
//  (kalimbubu si ngalo ulu emas means the brother of mother's groom)
describe('kinship-aliases kalimbubu singalo ulu emas Karo (v236-i, compound kalimbubu phase iii, marriage depth 1)', () => {
  it('registered entry in the block Karo with all four fields complete', () => {
    const e = KINSHIP_ALIASES_REGIONAL.Karo['kalimbubu singalo ulu emas']
    expect(e).toBeDefined()
    expect(e.kind).toBe('pernikahan')
    expect(e.depth).toBe(1)
    expect(e.region).toBe('Karo')
  })

  it('note contains sense sierkimbang bapa, three DOI, and variant spelling', () => {
    const note = KINSHIP_ALIASES_REGIONAL.Karo['kalimbubu singalo ulu emas'].note
    expect(note?.startsWith('kalimbubu singalo ulu emas Karo')).toBe(true)
    expect(note).toContain('sierkimbang bapa si empo')
    expect(note).toContain('10.31227/osf.io/mz6kh_v1')
    expect(note).toContain('10.57235/jamparing.v3i1.4771')
    expect(note).toContain('10.4108/eai.20-9-2019.2296621')
    expect(note).toContain('si ngalo ulu emas')
  })

  it('positive: resolveAlias region Karo kind marriage depth 1', () => {
    const r = resolveAlias('kalimbubu singalo ulu emas', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('pernikahan')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Karo')
  })

  it('positive: normalization capitalization and space', () => {
    expect(resolveAlias('Kalimbubu Singalo Ulu Emas', 'Karo')?.depth).toBe(1)
    expect(resolveAlias('KALIMBUBU SINGALO ULU EMAS', 'Karo')?.depth).toBe(1)
    expect(resolveAlias('  kalimbubu  singalo  ulu  emas ', 'Karo')?.depth).toBe(1)
  })

  it('negative: without a region none (regional map)', () => {
    expect(resolveAlias('kalimbubu singalo ulu emas')).toBeNull()
  })

  it('negative: other region none', () => {
    expect(resolveAlias('kalimbubu singalo ulu emas', 'Toba')).toBeNull()
    expect(resolveAlias('kalimbubu singalo ulu emas', 'Simalungun')).toBeNull()
  })

  it('negative: ulu emas bare none, homonym fragmen not a key', () => {
    expect(KINSHIP_ALIASES_REGIONAL.Karo['ulu emas']).toBeUndefined()
    expect(resolveAlias('ulu emas', 'Karo')).toBeNull()
  })

  it('negative: singalo ulu bare none, four-word compound must be complete', () => {
    expect(KINSHIP_ALIASES_REGIONAL.Karo['singalo ulu']).toBeUndefined()
    expect(resolveAlias('singalo ulu', 'Karo')).toBeNull()
  })

  it('negative: variant spelling si ngalo ulu emas none as key, canonical only', () => {
    expect(KINSHIP_ALIASES_REGIONAL.Karo['si ngalo ulu emas']).toBeUndefined()
    expect(resolveAlias('si ngalo ulu emas', 'Karo')).toBeNull()
  })

  it('non-regression: kalimbubu basis remains marriage depth 1', () => {
    const r = resolveAlias('kalimbubu', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('pernikahan')
    expect(r?.depth).toBe(1)
    expect(KINSHIP_ALIASES_REGIONAL.Karo['kalimbubu singalo ulu emas']).not.toBe(
      KINSHIP_ALIASES_REGIONAL.Karo['kalimbubu'],
    )
  })

  it('non-regression: singalo bere-bere and singalo perkempun remains resolve old entry depth 2', () => {
    const r1 = resolveAlias('kalimbubu singalo bere-bere', 'Karo')
    expect(r1).not.toBeNull()
    expect(r1?.kind).toBe('pernikahan')
    expect(r1?.depth).toBe(2)
    const r2 = resolveAlias('kalimbubu singalo perkempun', 'Karo')
    expect(r2).not.toBeNull()
    expect(r2?.kind).toBe('pernikahan')
    expect(r2?.depth).toBe(2)
  })

  it('guard alphabetical position: alphabetical insertion between singalo perkempun and siperdemui', () => {
    const sorted = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo).sort()
    const i = sorted.indexOf('kalimbubu singalo ulu emas')
    expect(sorted[i - 1]).toBe('kalimbubu singalo perninin') // v238-i inserted before ulu emas
    expect(sorted[i + 1]).toBe('kalimbubu siperdemui')
  })

  it('guard: object Karo up exactly 33 becomes 34 keys, without duplicates', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo)
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys.length).toBe(36) // v239-i bump 35 jadi 36 (alias perkembaren); v238-i bump 34 jadi 35 (alias kalimbubu singalo perninin); v236-i bump 32 jadi 33 (alias kalimbubu singalo ulu emas); v235-i bump 31 jadi 32 (alias anak beru menteri); v234-i bump 30 jadi 31 (alias puang ni puang)
  })
})
