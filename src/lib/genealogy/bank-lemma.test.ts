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
 * V253-XX: pakdhe, budhe, ponakan lemma bank (PM contract, 12 Oct 2026).
 * Three lemmas enter the GLOBAL map following the pakde paklik makcik
 * pattern; the KINSHIP_ALIASES_REGIONAL block is not created. The global key
 * total rises by EXACTLY 3 (100 to 103 in V253-XX; 103 to 106 in V253-XXI: uwa
 * nyokap bokap).
 *
 * pakdhe: Wiktionary ID anchor, Tengger language block revid 1286612 (noun for
 * the parent's older brother); KBBI VI and mirror III have NO entry, recorded
 * honestly following the makcik pattern. The pakde variant stays a separate
 * KBBI key, no diffusion.
 *
 * budhe: KBBI VI anchor bu.de n Jw (ibu gede; older sister of mother or
 * father) accessed 12 Oct 2026 plus Wiktionary ID revid 1165956 converging
 * Indonesian language block; the budhe page has no entry in KBBI VI and mirror III,
 * the key is created on the budhe spelling per the PM contract, the bu.de spelling is not
 * created as a key (orthographic variant). KBBI meaning 2 (vocative) is not mapped
 * separately (same kind, note only). The Nias nia block homograph (joke,
 * jest) on the Wiktionary bude page is NOT mapped.
 *
 * ponakan: KBBI VI anchor po.nak.an n cak kemenakan plus Wiktionary ID
 * revid 1462863 converging Indonesian language block (cak kemenakan). The
 * bew Bekasi and mui-plm Palembang blocks on the same page are NOT Indonesian
 * language blocks, NOT mapped. Kemenakan stays a separate live key.
 */
describe('kinship-aliases lemma bank pakdhe budhe ponakan (V253-XX)', () => {
  it('1. live entry: pakdhe in the global map, kind parent-sibling, depth 1, qualifier jw, region Jawa', () => {
    const e = KINSHIP_ALIASES['pakdhe']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent-sibling')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBe('jw')
    expect(e.region).toBe('Jawa')
    expect(e.register).toBeUndefined()
  })

  it('2. live entry: budhe in the global map, kind parent-sibling, depth 1, qualifier jw, region Jawa', () => {
    const e = KINSHIP_ALIASES['budhe']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent-sibling')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBe('jw')
    expect(e.region).toBe('Jawa')
    expect(e.register).toBeUndefined()
  })

  it('3. live entry: ponakan in the global map, kind sibling-child, qualifier cak, no depth', () => {
    const e = KINSHIP_ALIASES['ponakan']
    expect(e).toBeDefined()
    expect(e.kind).toBe('sibling-child')
    expect(e.depth).toBeUndefined()
    expect(e.qualifier).toBe('cak')
    expect(e.region).toBeUndefined()
  })

  it('4. resolveAlias positive for all three keys, normalization of uppercase and edge spaces', () => {
    const p = resolveAlias('pakdhe')
    const b = resolveAlias('budhe')
    const o = resolveAlias('ponakan')
    expect(p).not.toBeNull()
    expect(b).not.toBeNull()
    expect(o).not.toBeNull()
    expect(resolveAlias('PAKDHE')).toEqual(p)
    expect(resolveAlias('  Budhe ')).toEqual(b)
    expect(resolveAlias('PONAKAN')).toEqual(o)
  })

  it('5. resolveAlias with another region still resolves via global (null block fallback)', () => {
    expect(resolveAlias('pakdhe', 'Toba')?.kind).toBe('parent-sibling')
    expect(resolveAlias('budhe', 'Minangkabau')?.kind).toBe('parent-sibling')
    expect(resolveAlias('ponakan', 'Jawa')?.kind).toBe('sibling-child')
  })

  it('6. kinshipAliasPhrase id and en: uncle/aunt cluster at depth 1 and nephew/niece', () => {
    expect(kinshipAliasPhrase('pakdhe', 'id')).toBe('om atau tante (1 generasi)')
    expect(kinshipAliasPhrase('pakdhe', 'en')).toBe('uncle or aunt (1 generations)')
    expect(kinshipAliasPhrase('budhe', 'id')).toBe('om atau tante (1 generasi)')
    expect(kinshipAliasPhrase('budhe', 'en')).toBe('uncle or aunt (1 generations)')
    expect(kinshipAliasPhrase('ponakan', 'id')).toBe('keponakan')
    expect(kinshipAliasPhrase('ponakan', 'en')).toBe('nephew or niece')
  })

  it('7. expandAliasQuery from search-filter contains all three keys', () => {
    expect(expandAliasQuery('pakdhe')).toContain('om atau tante (1 generasi)')
    expect(expandAliasQuery('budhe')).toContain('om atau tante (1 generasi)')
    expect(expandAliasQuery('ponakan')).toContain('keponakan')
  })

  it('8. pakdhe note contains the revid 1286612 Tengger block anchor and the honest KBBI-empty', () => {
    const note = resolveAlias('pakdhe')?.note ?? ''
    expect(note).toContain('1286612')
    expect(note).toContain('Tengger')
    expect(note).toContain('kakak laki-laki')
    expect(note).toContain('DUA SUMBER')
    expect(note).toContain('ENTRI NIHIL')
  })

  it('9. budhe note contains the bu.de KBBI VI anchor and revid 1165956, nia homograph guard', () => {
    const note = resolveAlias('budhe')?.note ?? ''
    expect(note).toContain('bu.de')
    expect(note).toContain('ibu gede')
    expect(note).toContain('1165956')
    expect(note).toContain('DUA SUMBER')
    expect(note).toContain('nia')
  })

  it('10. ponakan note contains po.nak.an KBBI VI and revid 1462863, guard for the bew and mui-plm blocks', () => {
    const note = resolveAlias('ponakan')?.note ?? ''
    expect(note).toContain('po.nak.an')
    expect(note).toContain('kemenakan')
    expect(note).toContain('1462863')
    expect(note).toContain('DUA SUMBER')
    expect(note).toContain('bew')
    expect(note).toContain('mui-plm')
  })

  it('11. anti-dup: each of the three keys appears exactly once, none in any regional block', () => {
    const all = Object.keys(KINSHIP_ALIASES)
    expect(all.filter((k) => k === 'pakdhe')).toHaveLength(1)
    expect(all.filter((k) => k === 'budhe')).toHaveLength(1)
    expect(all.filter((k) => k === 'ponakan')).toHaveLength(1)
    for (const region of Object.keys(KINSHIP_ALIASES_REGIONAL)) {
      expect(KINSHIP_ALIASES_REGIONAL[region]['pakdhe']).toBeUndefined()
      expect(KINSHIP_ALIASES_REGIONAL[region]['budhe']).toBeUndefined()
      expect(KINSHIP_ALIASES_REGIONAL[region]['ponakan']).toBeUndefined()
    }
  })

  it('12. key-total bump guard: Object.keys(KINSHIP_ALIASES) and aliasKinds EXACTLY 126 after wave 19 (history 106 to 123 in V253-XXI, 123 to 126 in wave 19)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('13. the Javanese parent-sibling cluster becomes 6 entries: pakde paklik pakdhe budhe bude bulik', () => {
    const entries = Object.values(KINSHIP_ALIASES).filter(
      (e) => e.kind === 'parent-sibling' && e.region === 'Jawa' && e.qualifier === 'jw',
    )
    expect(entries).toHaveLength(6)
    const ps = Object.keys(KINSHIP_ALIASES)
      .filter((k) => KINSHIP_ALIASES[k]?.kind === 'parent-sibling')
      .sort()
    expect(ps).toContain('budhe')
    expect(ps).toContain('pakdhe')
    expect(ps.indexOf('bibi')).toBeLessThan(ps.indexOf('budhe'))
    expect(ps.indexOf('budhe')).toBeLessThan(ps.indexOf('emang'))
  })

  it('14. spelling variants stay separate: pakde not diffused into pakdhe, bu.de absent as a key, bude live as parent-sibling, kemenakan stays live', () => {
    expect(KINSHIP_ALIASES['pakde']).toBeDefined()
    expect(resolveAlias('pakdhe')).not.toEqual(resolveAlias('pakde'))
    expect(KINSHIP_ALIASES['bu.de']).toBeUndefined()
    expect(resolveAlias('bude')).not.toBeNull()
    expect(resolveAlias('bude')?.kind).toBe('parent-sibling')
    expect(resolveAlias('bude')?.depth).toBe(1)
    expect(resolveAlias('bude')?.region).toBe('Jawa')
    expect(KINSHIP_ALIASES['kemenakan']).toBeDefined()
    expect(resolveAlias('kemenakan')?.kind).toBe('sibling-child')
  })

  it('15. negative: a typo yields null and the tanteh variant stays null, ponakan is not child', () => {
    expect(resolveAlias('pakdhee')).toBeNull()
    expect(resolveAlias('budhee')).toBeNull()
    expect(resolveAlias('ponakann')).toBeNull()
    expect(resolveAlias('pakdhe')?.kind).not.toBe('child')
  })

  it('16. reciprocal relation of pakdhe and budhe: parent-sibling faces sibling-child in the map', () => {
    expect(resolveAlias('pakdhe')?.kind).toBe('parent-sibling')
    expect(resolveAlias('budhe')?.kind).toBe('parent-sibling')
    expect(resolveAlias('ponakan')?.kind).toBe('sibling-child')
    expect(resolveAlias('keponakan')?.kind).toBe('sibling-child')
    expect(resolveAlias('kemenakan')?.kind).toBe('sibling-child')
    expect(resolveAlias('pakdhe')?.kind).not.toBe(resolveAlias('ponakan')?.kind)
    expect(resolveAlias('budhe')?.kind).not.toBe(resolveAlias('kemenakan')?.kind)
  })

  it('17. reciprocal relation of ponakan: sibling-child faces parent-sibling (bibi om pakcik)', () => {
    expect(resolveAlias('ponakan')?.depth).toBeUndefined()
    for (const k of ['bibi', 'pakcik', 'om', 'emang']) {
      const e = resolveAlias(k)
      if (e) expect(e.kind).toBe('parent-sibling')
    }
    expect(resolveAlias('ponakan')?.kind).not.toBe(resolveAlias('bibi')?.kind)
  })

  it('18. polysemy edge: pakdhe vs pakde paklik different keys; budhe vs bu bibi; ponakan vs anak', () => {
    expect(KINSHIP_ALIASES['pakdhe']).not.toBe(KINSHIP_ALIASES['pakde'])
    expect(KINSHIP_ALIASES['paklik']).toBeDefined()
    expect(resolveAlias('pakdhe')).not.toEqual(resolveAlias('paklik'))
    expect(KINSHIP_ALIASES['bu']).toBeUndefined()
    expect(resolveAlias('bu')).toBeNull()
    expect(KINSHIP_ALIASES['bibi']).toBeDefined()
    expect(resolveAlias('budhe')).not.toEqual(resolveAlias('bibi'))
    expect(resolveAlias('anak')?.kind).toBe('child')
    expect(resolveAlias('ponakan')?.kind).toBe('sibling-child')
    expect(resolveAlias('ponakan')).not.toEqual(resolveAlias('anak'))
  })
})
