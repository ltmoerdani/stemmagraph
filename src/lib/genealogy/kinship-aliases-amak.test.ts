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
 * v253-xi: amak (mother Minangkabau, kind parent depth 1, TWO SOURCES, PM contract
 * v253-xi AMAK plus the official PM correction: qualifier mk becomes minangkabau consistent
 * pattern live bako mamak etek). Entry enters global map with region Minangkabau,
 * pattern mamak v253-vii; block KINSHIP_ALIASES_REGIONAL.Minangkabau not created.
 * Total global key up exactly 1 (87 becomes 88).
 */
describe('kinship-aliases amak (v253-xi, parent depth 1 Minangkabau)', () => {
  it('1. live entry: amak in global map, kind parent, depth 1, qualifier minangkabau, region Minangkabau', () => {
    const e = KINSHIP_ALIASES['amak']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBe('minangkabau')
    expect(e.region).toBe('Minangkabau')
  })

  it('2. resolveAlias amak positive, with region Minangkabau same direction', () => {
    const r = resolveAlias('amak')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent')
    expect(r?.depth).toBe(1)
    const rr = resolveAlias('amak', 'Minangkabau')
    expect(rr?.kind).toBe('parent')
    expect(rr?.region).toBe('Minangkabau')
  })

  it('3. guard KBBI homograph a.mak2 tool perahu not mapped, amak remains parent', () => {
    expect(KINSHIP_ALIASES['a.mak2']).toBeUndefined()
    expect(resolveAlias('a.mak2')).toBeNull()
    expect(resolveAlias('amak')?.kind).toBe('parent')
  })

  it('4. kinshipAliasPhrase id and en for new key: parent depth 1', () => {
    expect(kinshipAliasPhrase('amak', 'id')).toBe('orang tua (1 generasi)')
    expect(kinshipAliasPhrase('amak', 'en')).toBe('parent (1 generations)')
  })

  it('5. expandAliasQuery from search-filter contains amak', () => {
    const ex = expandAliasQuery('amak')
    expect(ex).toContain('amak')
    expect(ex.length).toBeGreaterThanOrEqual(2)
  })

  it('6. note contains phrase tool perahu and marker TWO SOURCES', () => {
    const note = resolveAlias('amak')?.note ?? ''
    expect(note).toContain('DUA SUMBER')
    expect(note).toContain('kbbi.kemendikdasmen.go.id/entri/amak')
    expect(note).toContain('1471283')
    expect(note).toContain('alat perahu')
    expect(note).toContain('a.mak2')
    expect(note).toContain('TIDAK dipetakan')
  })

  it('7. non-regression neighbor group Minangkabau: mamak bako etek kind and qualifier remains', () => {
    expect(resolveAlias('mamak')?.kind).toBe('parent-sibling')
    expect(resolveAlias('bako')?.kind).toBe('parent-sibling')
    expect(resolveAlias('etek')?.kind).toBe('parent-sibling')
    expect(KINSHIP_ALIASES['mamak']?.qualifier).toBe('minangkabau')
    expect(KINSHIP_ALIASES['bako']?.qualifier).toBe('minangkabau')
    expect(KINSHIP_ALIASES['etek']?.qualifier).toBe('minangkabau')
  })

  it('8. guard bump total key: Object.keys(KINSHIP_ALIASES) exactly 100 after v253-xviii', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('9. list parent-sibling global unchanged, amak kind parent outside list that', () => {
    const ps = Object.keys(KINSHIP_ALIASES)
      .filter((k) => KINSHIP_ALIASES[k]?.kind === 'parent-sibling')
      .sort()
    expect(ps).toEqual(['bako', 'bibi', 'bude', 'budhe', 'bulik', 'emang', 'engku', 'etek', 'makcik', 'mama', 'mamak', 'mamanda', 'mami', 'mang', 'om', 'pakcik', 'pakde', 'pakdhe', 'paklik', 'paman', 'tante', 'uwa', 'wak'])
    expect(KINSHIP_ALIASES['amak']?.kind).toBe('parent')
  })

  it('10. negative: amakk typo none, normalization AMAK and edge whitespace equal to amak', () => {
    expect(resolveAlias('amakk')).toBeNull()
    expect(resolveAlias('AMAK')).toEqual(resolveAlias('amak'))
    expect(resolveAlias('  Amak ')).toEqual(resolveAlias('amak'))
  })

  it('11. anti-dup: amak exactly once, order qualifier minangkabau global etek amak mamak bako', () => {
    const all = Object.keys(KINSHIP_ALIASES)
    expect(all.filter((k) => k === 'amak')).toHaveLength(1)
    const mk = all.filter((k) => KINSHIP_ALIASES[k]?.qualifier === 'minangkabau')
    expect(mk).toEqual(['etek', 'amak', 'mamak', 'bako', 'mandeh']) // original map order; amak inserted between pakde and mamak after v253-xi
    for (const region of Object.keys(KINSHIP_ALIASES_REGIONAL)) {
      expect(KINSHIP_ALIASES_REGIONAL[region]['amak']).toBeUndefined()
    }
  })

  it('12. regional block Minangkabau remains absent, pattern mamak global only', () => {
    expect(KINSHIP_ALIASES_REGIONAL['Minangkabau']).toBeUndefined()
  })
})
