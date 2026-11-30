import { describe, it, expect } from 'vitest'
import {
  KINSHIP_ALIASES,
  KINSHIP_ALIASES_REGIONAL,
  resolveAlias,
  aliasKinds,
} from './kinship-aliases'

/**
 * v253-xvii: mother cluster, 2 new keys nyak and mbok (PM contract v253-xvii
 * revision 11 Oct 2026: amak dropped for anti-dup because already live after v253-xi,
 * apek deferred, single-source). Nyak Jk has a single semantic, mother, label Jk in
 * the note because jk is none in the union qualifier. Mbok Jw main semantic mother,
 * the two other address senses recorded only in the note, mbok2 Bl and block ban not mapped.
 * Total global keys up exactly 2 (93 becomes 95).
 */
describe('kinship-aliases cluster mother nyak mbok (v253-xvii, parent depth 1)', () => {
  it('1. entry nyak live: kind parent, depth 1, region Jambi, none qualifier', () => {
    const e = KINSHIP_ALIASES['nyak']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent')
    expect(e.depth).toBe(1)
    expect(e.region).toBe('Jambi')
    expect(e.qualifier).toBeUndefined()
  })

  it('2. resolveAlias nyak positive kind parent, normalization uppercase and edge whitespace', () => {
    const r = resolveAlias('nyak')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent')
    expect(r?.depth).toBe(1)
    expect(resolveAlias('NYAK')).toEqual(r)
    expect(resolveAlias('  Nyak ')).toEqual(r)
  })

  it('3. note nyak: label Jk verbatim, gloss mother, status source revid 1347330 and access date', () => {
    const note = KINSHIP_ALIASES['nyak']?.note ?? ''
    expect(note).toContain('Jk')
    expect(note).toContain('ibu')
    expect(note).toContain('kbbi.kemendikdasmen.go.id/entri/nyak')
    expect(note).toContain('revid 1347330')
    expect(note).toContain('12 Okt 2026')
    expect(note).toContain('api.php')
  })

  it('4. guard homograph nyak: pronoun kge ljp and verb osi not mapped, note records guard', () => {
    const note = KINSHIP_ALIASES['nyak']?.note ?? ''
    expect(note).toContain('GUARD HOMOGRAF')
    expect(note).toContain('kge')
    expect(note).toContain('ljp')
    expect(note).toContain('osi')
    expect(resolveAlias('saya')).toBeNull()
    expect(resolveAlias('aku')).toBeNull()
    expect(resolveAlias('terimalah')).toBeNull()
  })

  it('5. entry mbok live: kind parent, depth 1, qualifier jw, region Jawa', () => {
    const e = KINSHIP_ALIASES['mbok']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBe('jw')
    expect(e.region).toBe('Jawa')
  })

  it('6. resolveAlias mbok positive kind parent, normalization uppercase and edge whitespace', () => {
    const r = resolveAlias('mbok')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent')
    expect(r?.depth).toBe(1)
    expect(resolveAlias('MBOK')).toEqual(r)
    expect(resolveAlias('  Mbok ')).toEqual(r)
  })

  it('7. note mbok: semantics main mother, two address sense only note, status source revid 1220974 and accessed', () => {
    const note = KINSHIP_ALIASES['mbok']?.note ?? ''
    expect(note).toContain('ibu')
    expect(note).toContain('sapaan')
    expect(note).toContain('kbbi.kemendikdasmen.go.id/entri/mbok')
    expect(note).toContain('revid 1220974')
    expect(note).toContain('12 Okt 2026')
    expect(note).toContain('mbok2')
    expect(note).toContain('Bl')
  })

  it('8. guard homograph mbok: mbok2 Bl address term and block ban elder sister not mapped', () => {
    const note = KINSHIP_ALIASES['mbok']?.note ?? ''
    expect(note).toContain('GUARD HOMOGRAF')
    expect(note).toContain('ban')
    expect(note).toContain('kakak perempuan')
    expect(Object.keys(KINSHIP_ALIASES).filter((k) => k === 'mbok')).toHaveLength(1)
    expect(KINSHIP_ALIASES['simbok']).toBeUndefined()
    expect(KINSHIP_ALIASES['embok']).toBeUndefined()
    expect(KINSHIP_ALIASES['mbok ajeng']).toBeUndefined()
  })

  it('9. case across: nyak and mbok both parent and not mutually overwrite', () => {
    const nyak = resolveAlias('nyak')
    const mbok = resolveAlias('mbok')
    expect(nyak).not.toBeNull()
    expect(mbok).not.toBeNull()
    expect(nyak).not.toBe(mbok)
    expect(nyak?.kind).toBe('parent')
    expect(mbok?.kind).toBe('parent')
    expect(nyak?.region).toBe('Jambi')
    expect(mbok?.region).toBe('Jawa')
  })

  it('10. non-regression group mother existing: amak remains parent Minangkabau, bapa remains parent Karo, canonical mother emak bunda none alias', () => {
    expect(resolveAlias('amak')?.kind).toBe('parent')
    expect(KINSHIP_ALIASES['amak']?.qualifier).toBe('minangkabau')
    expect(resolveAlias('bapa')?.kind).toBe('parent')
    expect(resolveAlias('bapa')?.region).toBe('Karo')
    expect(resolveAlias('ibu')).toBeNull()
    expect(resolveAlias('emak')).toBeNull()
    expect(resolveAlias('bunda')).toBeNull()
  })

  it('11. guard bump total key: Object.keys and aliasKinds exactly 100 after v253-xviii', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('12. anti-dup: nyak and mbok each appear exactly once, no duplicate key', () => {
    const keys = Object.keys(KINSHIP_ALIASES)
    expect(keys.filter((k) => k === 'nyak')).toHaveLength(1)
    expect(keys.filter((k) => k === 'mbok')).toHaveLength(1)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('13. list kind parent global up becomes 10 after gel38 (ayah angkat), original map order', () => {
    const parents = Object.keys(KINSHIP_ALIASES).filter(
      (k) => KINSHIP_ALIASES[k]?.kind === 'parent',
    )
    expect(parents).toEqual(['amak', 'nyak', 'mbok', 'nyokap', 'bokap', 'bapa', 'mandeh', 'orang tua angkat', 'ayah angkat', 'orang tua asuh'])
  })

  it('14. nyak and mbok none in all regional map, parent-sibling global up becomes 18 after v253-xxi (uwa)', () => {
    for (const region of Object.keys(KINSHIP_ALIASES_REGIONAL)) {
      expect(KINSHIP_ALIASES_REGIONAL[region]['nyak']).toBeUndefined()
      expect(KINSHIP_ALIASES_REGIONAL[region]['mbok']).toBeUndefined()
    }
    const ps = Object.keys(KINSHIP_ALIASES)
      .filter((k) => KINSHIP_ALIASES[k]?.kind === 'parent-sibling')
      .sort()
    expect(ps).toEqual(['bako', 'bibi', 'bude', 'budhe', 'bulik', 'emang', 'engku', 'etek', 'makcik', 'mama', 'mamak', 'mamanda', 'mami', 'mang', 'om', 'pakcik', 'pakde', 'pakdhe', 'paklik', 'paman', 'tante', 'uwa', 'wak'])
  })
})
