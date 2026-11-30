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
 * v253-xvi: ucu (sibling bungsu ark register, dual-source, absent in src as
 * key before the entry). Entry enters global map pattern seniority etek teteh;
 * block KINSHIP_ALIASES_REGIONAL not created. Total global key up exactly 1
 * (92 becomes 93).
 *
 * TWO SOURCES: KBBI VI u.cu n ark bungsu (accessed 11 Oct 2026, HTTP 200, one
 * lemma none homograph) plus Wiktionary ID revid 1297573 via api.php (block id
 * n archaic bungsu, reference R:KBBI Daring). Guard: block ms (kepri) bungsu in
 * Wiktionary the same page not mapped; gloss single bungsu not
 * mapped as key; ark register none counterpart interface, recorded in the note.
 */
describe('kinship-aliases ucu (v253-xvi, sibling depth 1, marker bungsu ark register)', () => {
  it('1. live entry: ucu in global map, kind sibling, depth 1, without a qualifier without region and without register', () => {
    const e = KINSHIP_ALIASES['ucu']
    expect(e).toBeDefined()
    expect(e.kind).toBe('sibling')
    expect(e.depth).toBe(1)
    expect(e.qualifier).toBeUndefined()
    expect(e.region).toBeUndefined()
    expect(e.register).toBeUndefined()
  })

  it('2. resolveAlias ucu positive equivalent sibling, direction balik label canonical consistent', () => {
    const r = resolveAlias('ucu')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
    expect(kinshipAliasPhrase('ucu', 'id')).toBe('saudara (1 generasi)')
    expect(kinshipAliasPhrase('ucu', 'en')).toBe('sibling (1 generations)')
    expect(expandAliasQuery('ucu')).toEqual(['ucu', 'saudara (1 generasi)'])
  })

  it('3. guard marker ark in the note: KBBI VI and revid 1297573 listed, ark register in the note not field', () => {
    const note = resolveAlias('ucu')?.note ?? ''
    expect(note).toContain('ark')
    expect(note).toContain('DUA SUMBER')
    expect(note).toContain('kbbi.kemendikdasmen.go.id/entri/ucu')
    expect(note).toContain('1297573')
    expect(note).toContain('R:KBBI Daring')
    expect(KINSHIP_ALIASES['ucu'].register).toBeUndefined()
  })

  it('4. guard block ms Kepri negative: not mapped as key, note guard exists in the note', () => {
    expect(KINSHIP_ALIASES['kepri']).toBeUndefined()
    expect(resolveAlias('bungsu Kepri')).toBeNull()
    const note = resolveAlias('ucu')?.note ?? ''
    expect(note).toContain('ms')
    expect(note).toContain('Kepri')
    expect(note).toContain('TIDAK dipetakan')
  })

  it('5. revision gel41: bungsu now key sibling own, symmetry ucu archaic vs bungsu standard', () => {
    const b = KINSHIP_ALIASES['bungsu']
    expect(b).toBeDefined()
    expect(b.kind).toBe('sibling')
    expect(b.depth).toBe(1)
    expect(b.register).toBeUndefined()
    const u = KINSHIP_ALIASES['ucu']
    expect(u).toBeDefined()
    expect(u.kind).toBe('sibling')
    expect(u.depth).toBe(1)
    expect(KINSHIP_ALIASES['bungsu']).not.toBe(u)
  })

  it('6. non-regression sibling live: etek teteh and neighbor sibling cluster remains kind same', () => {
    expect(resolveAlias('etek')?.kind).toBe('parent-sibling')
    expect(resolveAlias('teteh')?.kind).toBe('sibling')
    expect(resolveAlias('kaka')?.kind).toBe('sibling')
    expect(resolveAlias('dik')?.kind).toBe('sibling')
    expect(resolveAlias('mbak')?.kind).toBe('sibling')
  })

  it('7. guard bump total key: Object.keys(KINSHIP_ALIASES) and aliasKinds exactly 100 after v253-xviii', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('8. anti-dup: ucu exactly once, none in any other regional block', () => {
    const all = Object.keys(KINSHIP_ALIASES)
    expect(all.filter((k) => k === 'ucu')).toHaveLength(1)
    for (const region of Object.keys(KINSHIP_ALIASES_REGIONAL)) {
      expect(KINSHIP_ALIASES_REGIONAL[region]['ucu']).toBeUndefined()
    }
  })

  it('9. negative homonym: cucu remains grandchild not swapped ucu, typo none, normalization capitalization', () => {
    expect(resolveAlias('cucu')?.kind).toBe('grandchild')
    expect(resolveAlias('ucux')).toBeNull()
    expect(resolveAlias('UCU')).toEqual(resolveAlias('ucu'))
    expect(resolveAlias('  Ucu ')).toEqual(resolveAlias('ucu'))
  })

  it('10. insertion position: ucu inserted in sibling cluster order sort between turang and uda (tail added yayu v253xxxiv)', () => {
    const sib = Object.keys(KINSHIP_ALIASES)
      .filter((k) => KINSHIP_ALIASES[k]?.kind === 'sibling')
      .sort()
    expect(sib[sib.length - 4]).toBe('ucu')
    expect(sib[sib.length - 3]).toBe('uda')
    expect(sib[sib.length - 2]).toBe('uni')
    expect(sib[sib.length - 1]).toBe('yayu') // +1 yayu v253xxxiv gelombang lima belas
    expect(sib.filter((k) => k === 'ucu')).toHaveLength(1)
  })
})
