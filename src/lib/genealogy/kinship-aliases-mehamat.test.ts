import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, KINSHIP_ALIASES_REGIONAL, resolveAlias } from './kinship-aliases'

const KEY = 'mehamat man kalimbubu'

describe('kinship-aliases mehamat man kalimbubu Karo (v227-i, compound formula afinal depth 2)', () => {
  it('entry mehamat man kalimbubu registered in the block Karo with all four fields complete', () => {
    const e = KINSHIP_ALIASES_REGIONAL.Karo[KEY]
    expect(e).toBeDefined()
    expect(e.kind).toBe('pernikahan')
    expect(e.depth).toBe(2)
    expect(e.region).toBe('Karo')
    expect((e.note ?? '').length).toBeGreaterThan(50)
  })

  it('resolves fully via resolveAlias region Karo', () => {
    const e = resolveAlias(KEY, 'Karo')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('pernikahan')
    expect(e?.depth).toBe(2)
  })

  it('normalization uppercase and double space remains resolve', () => {
    expect(resolveAlias('  Mehamat  Man  Kalimbubu ', 'Karo')?.depth).toBe(2)
    expect(resolveAlias('MEHAMAT MAN KALIMBUBU', 'Karo')?.depth).toBe(2)
  })

  it('negative homonym: mehamat bare none, with or without a region', () => {
    expect(KINSHIP_ALIASES_REGIONAL.Karo.mehamat).toBeUndefined()
    expect(resolveAlias('mehamat', 'Karo')).toBeNull()
    expect(resolveAlias('mehamat')).toBeNull()
  })

  it('negative truncated formula: mehamat man none', () => {
    expect(KINSHIP_ALIASES_REGIONAL.Karo['mehamat man']).toBeUndefined()
    expect(resolveAlias('mehamat man', 'Karo')).toBeNull()
  })

  it('negative truncated formula: man kalimbubu none', () => {
    expect(KINSHIP_ALIASES_REGIONAL.Karo['man kalimbubu']).toBeUndefined()
    expect(resolveAlias('man kalimbubu', 'Karo')).toBeNull()
  })

  it('negative non-duplicate component formula other: metenget ersenina none (not registered in this item)', () => {
    expect(KINSHIP_ALIASES_REGIONAL.Karo['metenget ersenina']).toBeUndefined()
    expect(resolveAlias('metenget ersenina', 'Karo')).toBeNull()
  })

  it('negative non-duplicate component formula other: metami man anak beru none', () => {
    expect(KINSHIP_ALIASES_REGIONAL.Karo['metami man anak beru']).toBeUndefined()
    expect(resolveAlias('metami man anak beru', 'Karo')).toBeNull()
  })

  it('non-regression: kalimbubu depth 1 still resolves and not overwritten by compound', () => {
    const e = resolveAlias('kalimbubu', 'Karo')
    expect(e).not.toBeNull()
    expect(e?.depth).toBe(1)
    expect(KINSHIP_ALIASES_REGIONAL.Karo.kalimbubu?.depth).toBe(1)
  })

  it('non-regression: anak beru remains resolve', () => {
    expect(resolveAlias('anak beru', 'Karo')).not.toBeNull()
  })

  it('non-regression: puang kalimbubu v226-i remains resolve depth 2', () => {
    expect(resolveAlias('puang kalimbubu', 'Karo')?.depth).toBe(2)
  })

  it('note contains DOI JAMPARING and sense respect utk kalimbubu', () => {
    const note = resolveAlias(KEY, 'Karo')?.note ?? ''
    expect(note).toContain('10.57235/jamparing.v3i1.4771')
    expect(note).toContain('Dibata Ni Idah')
  })

  it('note contains DOI SIMBOLIKA with honest status abstrak-only', () => {
    const note = resolveAlias(KEY, 'Karo')?.note ?? ''
    expect(note).toContain('10.31289/simbolika.v9i2.10139')
    expect(note).toContain('403')
  })

  it('note contains reinforcement JERUMI', () => {
    const note = resolveAlias(KEY, 'Karo')?.note ?? ''
    expect(note).toContain('10.57235/jerumi.v3i1.6375')
  })

  it('main map KINSHIP_ALIASES not touched entry compound this', () => {
    expect(KINSHIP_ALIASES.mehamat).toBeUndefined()
    expect(KINSHIP_ALIASES[KEY]).toBeUndefined()
  })
})
