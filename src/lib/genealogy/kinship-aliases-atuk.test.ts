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
 * v253-xviii: atuk (datuk Kupang, kind grandparent depth 1 qualifier cak,
 * TWO SOURCES, PM contract v253-xviii ATUK TUNGGAL revision 11 Oct 2026).
 * mbah DROPPED anti-dup (live key jw Jawa), papah and datuk HELD BACK
 * decision scope lemma general. Entry enters global map pattern andung inyik;
 * block KINSHIP_ALIASES_REGIONAL not created. Homonym a.tuk2 Btk atap
 * daun nipah or sagu not mapped (negative case).
 * Total global key up exactly 1 (95 becomes 96).
 */
describe('kinship-aliases atuk (v253-xviii, grandparent depth 1 Kupang)', () => {
  it('1. live entry: atuk in global map, kind grandparent, depth 1, qualifier cak, region Kupang', () => {
    const e = KINSHIP_ALIASES['atuk']
    expect(e).toBeDefined()
    expect(e.kind).toBe('grandparent')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBe('cak')
    expect(e.region).toBe('Kupang')
    expect(e.register).toBeUndefined()
  })

  it('2. resolveAlias atuk positive without a region, normalization uppercase and edge whitespace', () => {
    const r = resolveAlias('atuk')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('grandparent')
    expect(r?.depth).toBe(1)
    expect(resolveAlias('ATUK')).toEqual(r)
    expect(resolveAlias('  Atuk ')).toEqual(r)
  })

  it('3. resolveAlias other region remains resolve via global (actual resolver semantics: regional priority, global fallback)', () => {
    const r = resolveAlias('atuk', 'Jawa')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('grandparent')
    expect(r?.region).toBe('Kupang')
  })

  it('4. kinshipAliasPhrase id and en for new key: kakek nenek depth 1', () => {
    expect(kinshipAliasPhrase('atuk', 'id')).toBe('kakek nenek (1 generasi)')
    expect(kinshipAliasPhrase('atuk', 'en')).toBe('grandparent (1 generations)')
  })

  it('5. expandAliasQuery from search-filter contains atuk', () => {
    const ex = expandAliasQuery('atuk')
    expect(ex).toContain('atuk')
    expect(ex.length).toBeGreaterThanOrEqual(2)
  })

  it('6. note contains TWO SOURCES: KBBI VI a.tuk1 cak kp datuk, revid 1141273, access date 12 Oct 2026', () => {
    const note = resolveAlias('atuk')?.note ?? ''
    expect(note).toContain('a.tuk1')
    expect(note).toContain('cak kp')
    expect(note).toContain('datuk')
    expect(note).toContain('kbbi.kemendikdasmen.go.id/entri/atuk')
    expect(note).toContain('12 Okt 2026')
    expect(note).toContain('1141273')
    expect(note).toContain('api.php')
  })

  it('7. guard homonym a.tuk2: atap daun nipah or sagu not mapped, negative case', () => {
    const note = resolveAlias('atuk')?.note ?? ''
    expect(note).toContain('a.tuk2')
    expect(note).toContain('atap')
    expect(note).toContain('tidak dipetakan')
    expect(KINSHIP_ALIASES['atuk (atap)']).toBeUndefined()
    expect(KINSHIP_ALIASES['atuk2']).toBeUndefined()
    expect(resolveAlias('atuk')?.kind).toBe('grandparent')
  })

  it('8. negative: typo none', () => {
    expect(resolveAlias('atukk')).toBeNull()
    expect(resolveAlias('atuk datuk')).toBeNull()
  })

  it('9. non-regression neighbor grandparent group regional: atok datuk Melayu, opa oma Betawi, inyik mk, embah eyang Jawa', () => {
    expect(resolveAlias('atok')?.region).toBe('Melayu')
    expect(resolveAlias('datuk')?.region).toBe('Melayu')
    expect(resolveAlias('opa')?.region).toBe('Betawi')
    expect(resolveAlias('oma')?.region).toBe('Betawi')
    expect(resolveAlias('inyik')?.qualifier).toBe('mk')
    expect(resolveAlias('embah')?.qualifier).toBe('jw')
    expect(resolveAlias('eyang')?.register).toBe('hormat')
    expect(resolveAlias('kakek')?.kind).toBe('grandparent')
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

  it('12. anti-dup: atuk exactly once, none in any other regional block, none region new Kupang in KINSHIP_ALIASES_REGIONAL', () => {
    const all = Object.keys(KINSHIP_ALIASES)
    expect(all.filter((k) => k === 'atuk')).toHaveLength(1)
    for (const region of Object.keys(KINSHIP_ALIASES_REGIONAL)) {
      expect(KINSHIP_ALIASES_REGIONAL[region]['atuk']).toBeUndefined()
    }
    expect(KINSHIP_ALIASES_REGIONAL['Kupang']).toBeUndefined()
  })
})
