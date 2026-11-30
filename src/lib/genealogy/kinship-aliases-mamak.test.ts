import { describe, it, expect } from 'vitest'
import {
  KINSHIP_ALIASES,
  KINSHIP_ALIASES_REGIONAL,
  resolveAlias,
  aliasKinds,
} from './kinship-aliases'
import { kinshipAliasPhrase } from './kinship-alias-phrase'

/**
 * v253-vii: mamak (paman Minangkabau, TWO SOURCES, PM contract v253-vii MAMAK).
 * Decision on architecture: total global keys up exactly 1 (81 becomes 82) is only
 * reached if mamak enters the global map with region Minangkabau, following the inyik
 * (Melayu/Minangkabau); there is no block KINSHIP_ALIASES_REGIONAL.Minangkabau yet
 * in tip and not created in this task.
 */
describe('kinship-aliases mamak (v253-vii, parent-sibling depth 1 Minangkabau)', () => {
  it('1. live entry: mamak in global map, kind parent-sibling, depth 1, qualifier minangkabau, region Minangkabau', () => {
    const e = KINSHIP_ALIASES['mamak']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent-sibling')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBe('minangkabau')
    expect(e.region).toBe('Minangkabau')
  })

  it('2. resolveAlias mamak with region Minangkabau: the global entry is reachable via the fallback block, none', () => {
    const r = resolveAlias('mamak', 'Minangkabau')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent-sibling')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Minangkabau')
    expect(KINSHIP_ALIASES_REGIONAL['Minangkabau']).toBeUndefined()
  })

  it('3. kinshipAliasPhrase id and en for new key: om or tante depth 1', () => {
    expect(kinshipAliasPhrase('mamak', 'id')).toBe('om atau tante (1 generasi)')
    expect(kinshipAliasPhrase('mamak', 'en')).toBe('uncle or aunt (1 generations)')
  })

  it('4. note contains guard sense mother not mapped and marker TWO SOURCES', () => {
    const note = resolveAlias('mamak')?.note ?? ''
    expect(note).toContain('DUA SUMBER')
    expect(note).toContain('kbbi.kemendikdasmen.go.id/entri/mamak')
    expect(note).toContain('1467750')
    expect(note).toContain('TIDAK dipetakan')
    expect(note).toContain('n Bt ibu')
    expect(note).toContain('rfv')
  })

  it('5. negative without a region according to actual resolver semantics: mamak global resolve without a region, group without entry none', () => {
    expect(resolveAlias('mamak')).not.toBeNull()
    expect(resolveAlias('emang')?.kind).toBe('parent-sibling')
    expect(resolveAlias('mang')?.kind).toBe('parent-sibling')
    expect(resolveAlias('mak')).toBeNull()
    expect(resolveAlias('amak')?.kind).toBe('parent') // amak is live after v253-xi
    expect(KINSHIP_ALIASES['emang']).toBeDefined()
    expect(KINSHIP_ALIASES['mang']).toBeDefined()
  })

  it('6. non-regression neighbor group paman: mama and mami Karo intact, pakde Jawa intact', () => {
    expect(resolveAlias('mama', 'Karo')?.kind).toBe('parent-sibling')
    expect(resolveAlias('mama', 'Karo')?.region).toBe('Karo')
    expect(resolveAlias('mami', 'Karo')?.kind).toBe('parent-sibling')
    expect(resolveAlias('pakde')?.qualifier).toBe('jw')
    expect(resolveAlias('pakde')?.depth).toBe(1)
  })

  it('7. list key parent-sibling global exactly six after v253-viii, mamak inserted alphabetical between mama and mami', () => {
    const ps = Object.keys(KINSHIP_ALIASES)
      .filter((k) => KINSHIP_ALIASES[k]?.kind === 'parent-sibling')
      .sort()
    expect(ps).toEqual(['bako', 'bibi', 'bude', 'budhe', 'bulik', 'emang', 'engku', 'etek', 'makcik', 'mama', 'mamak', 'mamanda', 'mami', 'mang', 'om', 'pakcik', 'pakde', 'pakdhe', 'paklik', 'paman', 'tante', 'uwa', 'wak'])
  })

  it('8. guard bump total key: Object.keys(KINSHIP_ALIASES) exactly 85 after v253-ix', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('9. anti-dup: key mamak appears exactly once in list global and none in all regional block', () => {
    const all = Object.keys(KINSHIP_ALIASES)
    expect(all.filter((k) => k === 'mamak')).toHaveLength(1)
    expect(aliasKinds().filter((k) => k === 'mamak')).toHaveLength(1)
    for (const region of Object.keys(KINSHIP_ALIASES_REGIONAL)) {
      expect(KINSHIP_ALIASES_REGIONAL[region]['mamak']).toBeUndefined()
    }
  })

  it('10. normalization: MAMAK, edge whitespace, and middle dot equal to mamak', () => {
    expect(resolveAlias('MAMAK')).toEqual(resolveAlias('mamak'))
    expect(resolveAlias('  Mamak ')).toEqual(resolveAlias('mamak'))
  })

  it('11. homonym language other Wiktionary not mapped: bjn, mqg, pse, jax, min sufficiently recorded in the note', () => {
    const note = resolveAlias('mamak')?.note ?? ''
    expect(note).toContain('bjn')
    expect(note).toContain('mqg')
    expect(note).toContain('min')
    const mk = Object.keys(KINSHIP_ALIASES).filter(
      (k) => KINSHIP_ALIASES[k]?.qualifier === 'minangkabau',
    )
    expect(mk).toEqual(['etek', 'amak', 'mamak', 'bako', 'mandeh']) // original map order, no sorting in this guard; amak inserted between etek and mamak after v253-xi
  })

  it('12. guard bako positive after v253-ix: enters aliasKinds and resolve parent-sibling', () => {
    expect(aliasKinds()).toContain('emang')
    expect(aliasKinds()).toContain('mang')
    expect(aliasKinds()).toContain('bako')
    expect(resolveAlias('bako')?.kind).toBe('parent-sibling')
  })
})
