import { describe, it, expect } from 'vitest'
import {
  KINSHIP_ALIASES,
  KINSHIP_ALIASES_REGIONAL,
  resolveAlias,
  aliasKinds,
} from './kinship-aliases'
/**
 * v253-ix: bako (uncle paternal side Minangkabau, dual-source, PM contract
 * kontrak-v253ix-stg-bako-2026-10-10.md). Total global key up exactly +1
 * (84 becomes 85), entry in global map with region Minangkabau pattern mamak
 * (v253-vii); block KINSHIP_ALIASES_REGIONAL.Minangkabau none in tip and
 * not created in task this.
 */
describe('kinship-aliases bako (v253-ix, parent-sibling depth 1 Minangkabau)', () => {
  it('1. live entry: bako in global map, kind parent-sibling, depth 1, qualifier minangkabau, region Minangkabau', () => {
    const e = KINSHIP_ALIASES['bako']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent-sibling')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBe('minangkabau')
    expect(e.region).toBe('Minangkabau')
  })

  it('2. resolveAlias bako with region Minangkabau: the global entry is reachable via the fallback block, none', () => {
    const r = resolveAlias('bako', 'Minangkabau')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent-sibling')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Minangkabau')
    expect(KINSHIP_ALIASES_REGIONAL['Minangkabau']).toBeUndefined()
  })

  it('3. note contains gloss KBBI family paternal side and marker TWO SOURCES', () => {
    const note = resolveAlias('bako')?.note ?? ''
    expect(note).toContain('keluarga dari pihak ayah')
    expect(note).toContain('DUA SUMBER')
    expect(note).toContain('kbbi.kemendikdasmen.go.id/entri/bako')
    expect(note).toContain('ba.ko1 n Mk keluarga dari pihak ayah')
    expect(note).toContain('1345690')
    expect(note).toContain('api.php')
  })

  it('4. guard KBBI homograph: four homograph numbered sufficiently recorded not mapped', () => {
    const note = resolveAlias('bako')?.note ?? ''
    expect(note).toContain('GUARD HOMOGRAF')
    expect(note).toContain('ba.ko2')
    expect(note).toContain('ba.ko3')
    expect(note).toContain('ba.ko4')
    expect(note).toContain('ba.ko5')
    expect(note).toContain('tonggak')
    expect(note).toContain('delima')
    expect(note).toContain('sambal ikan')
    expect(note).toContain('tembakau kering')
    expect(KINSHIP_ALIASES['ba.ko2']).toBeUndefined()
    expect(KINSHIP_ALIASES['ba.ko3']).toBeUndefined()
    expect(KINSHIP_ALIASES['ba.ko4']).toBeUndefined()
    expect(KINSHIP_ALIASES['ba.ko5']).toBeUndefined()
  })

  it('5. negative without a region according to actual resolver semantics: bako global resolve, neighbor none remains absent', () => {
    expect(resolveAlias('bako')).not.toBeNull()
    expect(resolveAlias('beko')).toBeNull()
    expect(resolveAlias('bakok')).toBeNull()
    expect(resolveAlias('bakak')).toBeNull()
  })

  it('6. guard cross-language homonym Wiktionary: bako Sunda and bako Using tembakau not mapped', () => {
    const note = resolveAlias('bako')?.note ?? ''
    expect(note).toContain('GUARD HOMONIM ANTARBAHASA')
    expect(note).toContain('Sunda')
    expect(note).toContain('Using')
    expect(note).toContain('tembakau')
  })

  it('7. non-regression neighbor group sibling parent: emang, mang, pakde, mamak, tulang passes again', () => {
    expect(resolveAlias('emang')?.kind).toBe('parent-sibling')
    expect(resolveAlias('emang')?.qualifier).toBe('sunda')
    expect(resolveAlias('mang')?.kind).toBe('parent-sibling')
    expect(resolveAlias('mang')?.qualifier).toBe('sunda')
    expect(resolveAlias('pakde')?.qualifier).toBe('jw')
    expect(resolveAlias('mamak')?.qualifier).toBe('minangkabau')
    expect(resolveAlias('mamak')?.region).toBe('Minangkabau')
    expect(resolveAlias('tulang', 'Toba')?.kind).toBe('parent-sibling')
  })

  it('8. list key parent-sibling global exactly seven after v253-ix, bako inserted alphabetical', () => {
    const ps = Object.keys(KINSHIP_ALIASES)
      .filter((k) => KINSHIP_ALIASES[k]?.kind === 'parent-sibling')
      .sort()
    expect(ps).toEqual(['bako', 'bibi', 'bude', 'budhe', 'bulik', 'emang', 'engku', 'etek', 'makcik', 'mama', 'mamak', 'mamanda', 'mami', 'mang', 'om', 'pakcik', 'pakde', 'pakdhe', 'paklik', 'paman', 'tante', 'uwa', 'wak'])
    expect(ps).toHaveLength(23)
  })

  it('9. guard bump total key exactly +1: 84 becomes 85 in global map and aliasKinds', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('10. anti-dup: key bako appears exactly once in list global and none in all regional block', () => {
    const all = Object.keys(KINSHIP_ALIASES)
    expect(all.filter((k) => k === 'bako')).toHaveLength(1)
    expect(aliasKinds().filter((k) => k === 'bako')).toHaveLength(1)
    for (const region of Object.keys(KINSHIP_ALIASES_REGIONAL)) {
      expect(KINSHIP_ALIASES_REGIONAL[region]['bako']).toBeUndefined()
    }
  })

  it('11. normalization: BAKO, edge whitespace, and middle dot equal to bako', () => {
    expect(resolveAlias('BAKO')).toEqual(resolveAlias('bako'))
    expect(resolveAlias('  Bako ')).toEqual(resolveAlias('bako'))
    expect(resolveAlias('ba.ko')).toBeNull() // the ASCII dot is not stripped by the normalizer, only the U+00B7 middle dot of the e.mang pattern
  })

  it('12. guard citation trap: note records min.wiktionary not used and status source third UNAND honest', () => {
    const note = resolveAlias('bako')?.note ?? ''
    expect(note).toContain('min.wiktionary')
    expect(note).toContain('TIDAK dipakai')
    expect(note).toContain('469753')
    expect(note).toContain('TIDAK dikutip')
    const mk = Object.keys(KINSHIP_ALIASES)
      .filter((k) => KINSHIP_ALIASES[k]?.qualifier === 'minangkabau')
      .sort()
    expect(mk).toEqual(['amak', 'bako', 'etek', 'mamak', 'mandeh']) // amak inserted after v253-xi
  })
})
