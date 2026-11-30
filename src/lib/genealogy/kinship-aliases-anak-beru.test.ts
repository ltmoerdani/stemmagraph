import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, KINSHIP_ALIASES_REGIONAL, resolveAlias } from './kinship-aliases'

describe('kinship-aliases anak beru Karo (v225-i, kind marriage depth 1, reciprocal kalimbubu)', () => {
  it('anak beru resolve to marriage depth 1 region Karo', () => {
    const e = resolveAlias('anak beru', 'Karo')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('pernikahan')
    expect(e?.depth).toBe(1)
    expect(e?.region).toBe('Karo')
  })

  it('normalization case-insensitive and trim', () => {
    expect(resolveAlias('Anak Beru', 'Karo')).not.toBeNull()
    expect(resolveAlias(' Anak Beru ', 'Karo')).not.toBeNull()
  })

  it('negative direction reciprocity: note anak beru contains direction female taker, not giver (v222-i kalimbubu cabang separate)', () => {
    const ab = resolveAlias('anak beru', 'Karo')
    expect(ab).not.toBeNull()
    expect(ab?.note).toContain('pengambil perempuan')
    expect(ab?.note).toContain('resiprokal dengan kalimbubu')
  })

  it('negative direction reciprocity: note anak beru not claims female giver', () => {
    expect(resolveAlias('anak beru', 'Karo')?.note).not.toContain('anak beru adalah pemberi')
  })

  it('negative homonym: beru bare none, not lemma berdiri own', () => {
    expect(resolveAlias('beru')).toBeNull()
  })

  it('negative homonym: anak bare none (anak is entry main map different sense, anakanak also none as string) remains non-regression', () => {
    expect(resolveAlias('anakberu')).toBeNull()
  })

  it('negative: anak beru2 (variant fictitious) none', () => {
    expect(resolveAlias('anak beru2')).toBeNull()
  })

  it('note contains FOUR SOURCES: Meiliana LITERA DOI, Wahyuni Puteri Hijau DOI, Woollams line 220-224, Singarimbun DOI', () => {
    const note = resolveAlias('anak beru', 'Karo')?.note ?? ''
    expect(note).toContain('10.21831/ltr.v19i1.30478')
    expect(note).toContain('10.24114/ph.v8i2.47936')
    expect(note).toContain('1885/145878')
    expect(note).toContain('10.2307/jj.13167910')
    expect(note).toContain('hakim moral')
  })

  it('note contains direction reciprocity explicit: anak beru taker, kalimbubu giver', () => 
{
    const note = resolveAlias('anak beru', 'Karo')?.note ?? ''
    expect(note).toContain('anak beru adalah pengambil')
    expect(note).toContain('kalimbubu adalah pemberi')
  })

  it('non-regression entry Karo existing: senina sembuyak eda lemirat kalimbubu remains intact', () => {
    expect(resolveAlias('senina', 'Karo')).not.toBeNull()
    expect(resolveAlias('sembuyak', 'Karo')).not.toBeNull()
    expect(resolveAlias('eda', 'Karo')).not.toBeNull()
    expect(resolveAlias('lemirat', 'Karo')).not.toBeNull()
    expect(resolveAlias('nande', 'Karo')).not.toBeNull()
    expect(resolveAlias('impal', 'Karo')).not.toBeNull()
    expect(resolveAlias('kaka', 'Karo')).not.toBeNull()
  })

  it('non-regression entry main map: anak remains child, not overwritten alias anak beru', () => {
    expect(resolveAlias('anak')?.kind).toBe('child')
    expect(KINSHIP_ALIASES).not.toHaveProperty('anak beru')
  })

  it('exactly one key in the regional map for Karo, none in the main map', () => {
    const karoKeys = Object.keys(KINSHIP_ALIASES_REGIONAL.Karo).filter((k) => k.includes('anak'))
    expect(karoKeys).toEqual(['anak beru', 'anak beru menteri']) // v235-i +1 anak beru menteri
  })

  it('structure entry exactly 4 field depth kind note region', () => {
    const e = resolveAlias('anak beru', 'Karo')
    expect(e).not.toBeNull()
    expect(Object.keys(e as object).sort()).toEqual(['depth', 'kind', 'note', 'region'])
  })
})
