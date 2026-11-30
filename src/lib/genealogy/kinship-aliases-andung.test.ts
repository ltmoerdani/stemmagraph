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
 * v253-xii: andung (nenek Melayu/Minangkabau, kind grandparent depth 1,
 * TWO SOURCES, PM contract v253-xii ANDUNG). Entry enters global map with
 * region Melayu/Minangkabau, pattern inyik; block
 * KINSHIP_ALIASES_REGIONAL not created because inyik live in global.
 * Total global key up exactly 1 (88 becomes 89).
 */
describe('kinship-aliases andung (v253-xii, grandparent depth 1 Melayu/Minangkabau)', () => {
  it('1. live entry: andung in global map, kind grandparent, depth 1, qualifier mk, region Melayu/Minangkabau', () => {
    const e = KINSHIP_ALIASES['andung']
    expect(e).toBeDefined()
    expect(e.kind).toBe('grandparent')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBe('mk')
    expect(e.region).toBe('Melayu/Minangkabau')
    expect(e.register).toBeUndefined()
  })

  it('2. resolveAlias andung positive without a region, with region Melayu/Minangkabau same direction', () => {
    const r = resolveAlias('andung')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('grandparent')
    expect(r?.depth).toBe(1)
    const rr = resolveAlias('andung', 'Melayu/Minangkabau')
    expect(rr?.kind).toBe('grandparent')
    expect(rr?.region).toBe('Melayu/Minangkabau')
  })

  it('3. resolveAlias other region remains resolve via global (actual resolver semantics: regional priority, global fallback)', () => {
    const r = resolveAlias('andung', 'Jawa')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('grandparent')
    expect(r?.region).toBe('Melayu/Minangkabau')
  })

  it('4. kinshipAliasPhrase id and en for new key: kakek nenek depth 1', () => {
    expect(kinshipAliasPhrase('andung', 'id')).toBe('kakek nenek (1 generasi)')
    expect(kinshipAliasPhrase('andung', 'en')).toBe('grandparent (1 generations)')
  })

  it('5. expandAliasQuery from search-filter contains andung', () => {
    const ex = expandAliasQuery('andung')
    expect(ex).toContain('andung')
    expect(ex.length).toBeGreaterThanOrEqual(2)
  })

  it('6. note contains TWO SOURCES, revid 1299035, and the guard covers the Bakumpai tree homonym', () => {
    const note = resolveAlias('andung')?.note ?? ''
    expect(note).toContain('DUA SUMBER')
    expect(note).toContain('kbbi.kemendikdasmen.go.id/entri/andung')
    expect(note).toContain('1299035')
    expect(note).toContain('rfv')
    expect(note).toContain('Bakumpai')
    expect(note).toContain('TIDAK dipetakan')
    expect(note).toContain('Deli/Langkat')
  })

  it('7. negative homonym case: andung Bakumpai tree name pohon absent, andung remains grandparent', () => {
    expect(KINSHIP_ALIASES['andung (pohon)']).toBeUndefined()
    expect(resolveAlias('andung Bakumpai')).toBeNull()
    expect(resolveAlias('andung')?.kind).toBe('grandparent')
  })

  it('8. negative: typo none, normalization uppercase and edge whitespace equal to andung', () => {
    expect(resolveAlias('andungg')).toBeNull()
    expect(resolveAlias('ANDUNG')).toEqual(resolveAlias('andung'))
    expect(resolveAlias('  Andung ')).toEqual(resolveAlias('andung'))
  })

  it('9. non-regression neighbor grandparent group regional: inyik and compound ompung suhut kind remains', () => {
    expect(resolveAlias('inyik')?.kind).toBe('grandparent')
    expect(resolveAlias('inyik')?.qualifier).toBe('mk')
    expect(resolveAlias('inyik')?.register).toBe('hormat')
    expect(resolveAlias('ompung suhut', 'Toba')?.kind).toBe('grandparent')
    expect(resolveAlias('ompung suhut', 'Toba')?.depth).toBe(2)
    expect(resolveAlias('ompung suhut')).toBeNull()
    expect(resolveAlias('ninik')?.kind).toBe('grandparent')
    expect(resolveAlias('nenek')?.kind).toBe('grandparent')
  })

  it('10. guard bump total key: Object.keys(KINSHIP_ALIASES) exactly 100 after v253-xviii', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('11. list key grandparent group global toEqual after v253xxx wave eleven (18 keys, atuk inserted after atok before opa, simbah inserted after embah before engkong)', () => {
    const gp = Object.keys(KINSHIP_ALIASES).filter(
      (k) => KINSHIP_ALIASES[k]?.kind === 'grandparent'
    )
    expect(gp).toEqual([
      'kakek',
      'nenek',
      'aki',
      'datuk',
      'atok',
      'atuk',
      'opa',
      'oma',
      'eyang',
      'mbah',
      'embah',
      'simbah',
      'engkong',
      'akong',
      'andung',
      'inyik',
      'nini',
      'ninik',
    ])
    expect(gp).toHaveLength(18)
  })

  it('12. anti-dup: andung exactly once, none in any other regional block', () => {
    const all = Object.keys(KINSHIP_ALIASES)
    expect(all.filter((k) => k === 'andung')).toHaveLength(1)
    for (const region of Object.keys(KINSHIP_ALIASES_REGIONAL)) {
      expect(KINSHIP_ALIASES_REGIONAL[region]['andung']).toBeUndefined()
    }
  })

  it('13. regional block not created: none region new KINSHIP_ALIASES_REGIONAL after v253-xii', () => {
    expect(KINSHIP_ALIASES_REGIONAL['Melayu/Minangkabau']).toBeUndefined()
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL)).not.toContain('Melayu/Minangkabau')
  })
})
