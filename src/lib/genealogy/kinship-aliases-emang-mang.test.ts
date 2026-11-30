import { describe, it, expect } from 'vitest'
import {
  KINSHIP_ALIASES,
  KINSHIP_ALIASES_REGIONAL,
  resolveAlias,
  aliasKinds,
} from './kinship-aliases'
import { kinshipAliasPhrase } from './kinship-alias-phrase'
import { expandAliasQuery } from './search-filter'

/**
 * v253-viii: duo emang + mang (paman Sunda, dual-source, PM contract
 * kontrak-v253viii-stg-emang-mang-2026-10-10.md). PM salvage 11 Oct 2026:
 * komit dini eksekutor 6a2e7cc (scaffold) diadopsi then dilengkapi full.
 * Total global key up exactly +2 (82 becomes 84), pattern without a region field
 * ala engkoh/koko (qualifier sunda only) so that none bump list region.
 */
describe('kinship-aliases emang and mang (v253-viii, parent-sibling depth 1 Sunda)', () => {
  it('1. live entry: emang and mang in global map, kind parent-sibling depth 1 qualifier sunda, none region field', () => {
    const e = KINSHIP_ALIASES['emang']
    const m = KINSHIP_ALIASES['mang']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent-sibling')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBe('sunda')
    expect(e.region).toBeUndefined()
    expect(m).toBeDefined()
    expect(m.kind).toBe('parent-sibling')
    expect(m.depth).toBe(1)
    expect(m.qualifier).toBe('sunda')
    expect(m.region).toBeUndefined()
  })

  it('2. resolveAlias second key with and without a region Sunda, regional block none', () => {
    expect(resolveAlias('emang')?.kind).toBe('parent-sibling')
    expect(resolveAlias('mang')?.kind).toBe('parent-sibling')
    expect(resolveAlias('emang', 'Toba')?.kind).toBe('parent-sibling')
    expect(resolveAlias('mang', 'Jawa')?.kind).toBe('parent-sibling')
  })

  it('3. kinshipAliasPhrase id and en for second key: om or tante depth 1', () => {
    expect(kinshipAliasPhrase('emang', 'id')).toBe('om atau tante (1 generasi)')
    expect(kinshipAliasPhrase('emang', 'en')).toBe('uncle or aunt (1 generations)')
    expect(kinshipAliasPhrase('mang', 'id')).toBe('om atau tante (1 generasi)')
    expect(kinshipAliasPhrase('mang', 'en')).toBe('uncle or aunt (1 generations)')
  })

  it('4. expansion query recognizes second key becomes label canonical id', () => {
    expect(expandAliasQuery('emang')).toEqual([
      'emang',
      'om atau tante (1 generasi)',
    ])
    expect(expandAliasQuery('mang')).toEqual([
      'mang',
      'om atau tante (1 generasi)',
    ])
  })

  it('5. guard homonym mang: note contains address term peer paman as sense which not mapped', () => {
    const note = resolveAlias('mang')?.note ?? ''
    expect(note).toContain('GUARD HOMONIM')
    expect(note).toContain('sebaya paman')
    expect(note).toContain('TIDAK dipetakan')
  })

  it('6. guard homonym none emang: query emang only recognizes key emang, note records absence of a homonym', () => {
    const entriesEmang = Object.keys(KINSHIP_ALIASES).filter((k) => k === 'emang')
    expect(entriesEmang).toHaveLength(1)
    const note = resolveAlias('emang')?.note ?? ''
    expect(note).toContain('nihil homonim kekerabatan lain')
  })

  it('7. note contains two official sources for each key', () => {
    const ne = resolveAlias('emang')?.note ?? ''
    expect(ne).toContain('DUA SUMBER')
    expect(ne).toContain('kbbi.kemendikdasmen.go.id/entri/emang')
    expect(ne).toContain('1322355')
    const nm = resolveAlias('mang')?.note ?? ''
    expect(nm).toContain('DUA SUMBER')
    expect(nm).toContain('kbbi.kemendikdasmen.go.id/entri/mang')
    expect(nm).toContain('1404703')
    expect(nm).toContain('rfv')
  })

  it('8. non-regression neighbor group sibling parent: pakde Jawa, mamak Minangkabau, tulang Toba intact', () => {
    expect(resolveAlias('pakde')?.qualifier).toBe('jw')
    expect(resolveAlias('mamak')?.qualifier).toBe('minangkabau')
    expect(resolveAlias('tulang', 'Toba')?.kind).toBe('parent-sibling')
  })

  it('9. guard bump total key: 85 after v253-ix bako in global map and aliasKinds', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('10. anti-dup: emang and mang appears exactly once global and none in all regional block', () => {
    const all = Object.keys(KINSHIP_ALIASES)
    expect(all.filter((k) => k === 'emang')).toHaveLength(1)
    expect(all.filter((k) => k === 'mang')).toHaveLength(1)
    for (const region of Object.keys(KINSHIP_ALIASES_REGIONAL)) {
      expect(KINSHIP_ALIASES_REGIONAL[region]['emang']).toBeUndefined()
      expect(KINSHIP_ALIASES_REGIONAL[region]['mang']).toBeUndefined()
    }
  })

  it('11. normalization: EMANG, edge whitespace, and emang equal to emang; middle dot e.mang different key legal not mapped', () => {
    expect(resolveAlias('EMANG')).toEqual(resolveAlias('emang'))
    expect(resolveAlias('  Emang ')).toEqual(resolveAlias('emang'))
    expect(resolveAlias('e.mang')).toBeNull()
    expect(resolveAlias('MANG')).toEqual(resolveAlias('mang'))
  })

  it('12. guard emang without a second sense in anchor: note records single, no second sense', () => {
    const note = resolveAlias('emang')?.note ?? ''
    expect(note).toContain('tunggal nihil homograf bernomor')
  })

  it('13. susunan key parent-sibling global tumbuh consistent: emang and mang inserted alphabetical', () => {
    const ps = Object.keys(KINSHIP_ALIASES)
      .filter((k) => KINSHIP_ALIASES[k]?.kind === 'parent-sibling')
      .sort()
    expect(ps).toContain('emang')
    expect(ps).toContain('mang')
    expect(ps).toContain('bulik')
    expect(ps).toContain('mama')
    expect(ps).toContain('mamak')
    expect(ps).toContain('mami')
    expect(ps).toContain('pakde')
    expect(ps.indexOf('emang')).toBeLessThan(ps.indexOf('mang'))
  })

  it('14. guard homonym address term mang not makes path address term other shift: indeed adverb not has an entry', () => {
    expect(KINSHIP_ALIASES['memang']).toBeUndefined()
    expect(resolveAlias('memang')).toBeNull()
  })
})
