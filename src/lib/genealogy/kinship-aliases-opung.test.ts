import { describe, it, expect } from 'vitest'
import {
  KINSHIP_ALIASES,
  KINSHIP_ALIASES_REGIONAL,
  resolveAlias,
} from './kinship-aliases'

/**
 * v253-iii: opung (grandparent Toba, dual-source, contract kontrak-v253iii-stg-opung-2026-10-09.md).
 * Canonical spelling opung follows KBBI (PM decision); ompung (double m) is routed to
 * the compound 'ompung suhut' (depth 2), a separate entry that must not be touched.
 */
describe('kinship-aliases opung (v253-iii, grandparent Toba, none depth explicit)', () => {
  it('1. live entry: opung in KINSHIP_ALIASES_REGIONAL.Toba, kind grandparent, region Toba, without depth field', () => {
    const entry = KINSHIP_ALIASES_REGIONAL.Toba['opung']
    expect(entry).toBeDefined()
    expect(entry.kind).toBe('grandparent')
    expect(entry.region).toBe('Toba')
    expect(entry.depth).toBeUndefined()
    expect('depth' in entry).toBe(false)
    const note = entry.note
    expect(note).toContain('KBBI VI')
    expect(note).toContain('kbbi.kemendikdasmen.go.id/entri/opung')
    expect(note).toContain('Wiktionary ID')
    expect(note).toContain('1133439')
    expect(note).toContain('ompung suhut')
    expect(note).toContain('JANGAN disentuh')
  })

  it('2. resolveAlias opung with region Toba grandparent; without a region none because opung regional not a global alias', () => {
    const r = resolveAlias('opung', 'Toba')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('grandparent')
    expect(r?.region).toBe('Toba')
    expect(resolveAlias('opung')).toBeNull()
    expect(KINSHIP_ALIASES['opung']).toBeUndefined()
  })

  it('3. guard anti-dup compound: ompung standalone none, ompung suhut remains grandparent depth 2', () => {
    expect(resolveAlias('ompung')).toBeNull()
    expect(resolveAlias('ompung', 'Toba')).toBeNull()
    expect(KINSHIP_ALIASES_REGIONAL.Toba['ompung']).toBeUndefined()
    const komp = resolveAlias('ompung suhut', 'Toba')
    expect(komp).not.toBeNull()
    expect(komp?.kind).toBe('grandparent')
    expect(komp?.depth).toBe(2)
    expect(komp?.region).toBe('Toba')
  })

  it('4. guard homonym: kakek remains grandparent main map without pergeseran, no key opung in KINSHIP_ALIASES', () => {
    const kakek = resolveAlias('kakek')
    expect(kakek).not.toBeNull()
    expect(kakek?.kind).toBe('grandparent')
    expect(KINSHIP_ALIASES['kakek']?.kind).toBe('grandparent')
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('opung')
  })

  it('5. guard bump: key Toba exactly 13 alphabetical, order ompung suhut then opung then pahompu', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Toba).sort()
    expect(keys).toHaveLength(15) // v253-v bump: parumaen entered
    expect(keys).toEqual([
      'amangboru',
      'boru',
      'butet',
      'dongan sa-',
      'haha',
      'hula-hula',
      'iboto',
      'lae',
      'namboru',
      'ompung suhut',
      'opung',
      'pahompu',
      'pariban',
      'parumaen',
      'tulang',
    ])
    const iOmpungSuhut = keys.indexOf('ompung suhut')
    const iOpung = keys.indexOf('opung')
    const iPahompu = keys.indexOf('pahompu')
    expect(iOpung).toBe(iOmpungSuhut + 1)
    expect(iPahompu).toBe(iOpung + 1)
  })

  it('6. non-regression neighbor Toba: butet child and pariban cousin remains intact', () => {
    const butet = resolveAlias('butet', 'Toba')
    expect(butet).not.toBeNull()
    expect(butet?.kind).toBe('child')
    expect(butet?.depth).toBe(1)
    const pariban = resolveAlias('pariban', 'Toba')
    expect(pariban).not.toBeNull()
    expect(pariban?.kind).toBe('cousin')
    expect(pariban?.depth).toBe(1)
  })
})
