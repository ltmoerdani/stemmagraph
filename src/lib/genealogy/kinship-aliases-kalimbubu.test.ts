import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, KINSHIP_ALIASES_REGIONAL, resolveAlias } from './kinship-aliases'

describe('kinship-aliases kalimbubu Karo (v222-i, kind marriage depth 1, reciprocal anak beru)', () => {
  it('kalimbubu resolve to marriage depth 1 region Karo', () => {
    const e = resolveAlias('kalimbubu', 'Karo')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('pernikahan')
    expect(e?.depth).toBe(1)
    expect(e?.region).toBe('Karo')
  })

  it('normalization case-insensitive and trim', () => {
    expect(resolveAlias('Kalimbubu', 'Karo')).not.toBeNull()
    expect(resolveAlias(' Kalimbubu ', 'Karo')).not.toBeNull()
  })

  it('direction reciprocity: note contains female giver and reciprocal anak beru', () => {
    const note = resolveAlias('kalimbubu', 'Karo')?.note ?? ''
    expect(note).toContain('pemberi perempuan')
    expect(note).toContain('resiprokal dengan anak beru')
    expect(note).toContain('kalimbubu adalah pemberi')
  })

  it('note contains five source: Woollams hdl, Singarimbun DOI, Meiliana DOI, Wahyuni DOI, Simbolika DOI', () => {
    const note = resolveAlias('kalimbubu', 'Karo')?.note ?? ''
    expect(note).toContain('1885/145878')
    expect(note).toContain('10.2307/jj.13167910.12')
    expect(note).toContain('10.21831/ltr.v19i1.30478')
    expect(note).toContain('10.24114/ph.v8i2.47936')
    expect(note).toContain('10.31289/simbolika.v9i2.10139')
  })

  it('compound puang kalimbubu becomes separate key since v226-i, resolve full depth 2', () => {
    expect(KINSHIP_ALIASES_REGIONAL.Karo['puang kalimbubu']).toBeDefined()
    const e = resolveAlias('puang kalimbubu', 'Karo')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('pernikahan')
    expect(e?.depth).toBe(2)
  })

  it('negative homonym: kalim bare none, not a key', () => {
    expect(resolveAlias('kalim')).toBeNull()
  })

  it('negative homonym EN Wiktionary: sense Lindu bubble not Karo, not mapped as konten', () => {
    const note = resolveAlias('kalimbubu', 'Karo')?.note ?? ''
    expect(note).not.toContain('Lindu')
  })

  it('negative direction reciprocity: note not claims kalimbubu taker', () => {
    expect(resolveAlias('kalimbubu', 'Karo')?.note).not.toContain('kalimbubu adalah pengambil')
  })

  it('reciprocal consistent with anak beru (v225-i): bidirectional note, crossed directions', () => {
    const kal = resolveAlias('kalimbubu', 'Karo')?.note ?? ''
    const ab = resolveAlias('anak beru', 'Karo')?.note ?? ''
    expect(kal).toContain('anak beru')
    expect(ab).toContain('kalimbubu')
  })

  it('negative: kalimbubu2 variant fictitious none', () => {
    expect(resolveAlias('kalimbubu2')).toBeNull()
  })

  it('the key is in the regional map for Karo, not the main map', () => {
    expect(KINSHIP_ALIASES).not.toHaveProperty('kalimbubu')
    expect(KINSHIP_ALIASES_REGIONAL.Karo).toHaveProperty('kalimbubu')
  })

  it('guard position: kalimbubu terletak between impal and kempu in the block Karo', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo)
    const i = keys.indexOf('kalimbubu')
    expect(keys[i - 1]).toBe('impal')
    expect(keys[i + 1]).toBe('kempu')
  })

  it('non-regression entry marriage Karo existing: lemirat ngalih ngerbani anak beru remains intact', () => {
    expect(resolveAlias('lemirat', 'Karo')?.kind).toBe('pernikahan')
    expect(resolveAlias('ngalih', 'Karo')?.kind).toBe('pernikahan')
    expect(resolveAlias('ngerbani', 'Karo')?.kind).toBe('pernikahan')
    expect(resolveAlias('anak beru', 'Karo')?.kind).toBe('pernikahan')
  })

  it('non-regression entry Karo group: sembuyak senina nande impal kaka', () => {
    expect(resolveAlias('sembuyak', 'Karo')).not.toBeNull()
    expect(resolveAlias('senina', 'Karo')).not.toBeNull()
    expect(resolveAlias('nande', 'Karo')).not.toBeNull()
    expect(resolveAlias('impal', 'Karo')).not.toBeNull()
    expect(resolveAlias('kaka', 'Karo')).not.toBeNull()
  })
})
