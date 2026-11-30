import { describe, expect, it } from 'vitest'
import {
  resolveAlias,
  KINSHIP_ALIASES,
  KINSHIP_ALIASES_REGIONAL,
} from './kinship-aliases'
import { regionalNote } from './__tests__/alias-entry'
import { expandAliasQuery } from './search-filter'

describe('kinship-aliases bulang Karo-Langkat (v252-x, kind grandparent depth 1)', () => {
  it('1. positive: bulang (block Langkat) resolve kind grandparent depth 1, region Karo-Langkat', () => {
    const r = resolveAlias('bulang', 'Langkat')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('grandparent')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Karo-Langkat')
  })

  it('2. guard homonym: sense headgear or taji KBBI bulang1 not mapped (block Langkat exactly two keys bulang and nondong)', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL['Langkat'] ?? {}).sort()
    expect(keys).toEqual(['bulang', 'nondong'])
    expect(keys).not.toContain('bulang2')
    expect(resolveAlias('bulang', 'Karo')).toBeNull()
    expect(resolveAlias('bulang', 'Toba')).toBeNull()
    expect(resolveAlias('bulang', 'Simalungun')).toBeNull()
  })

  it('3. negative control: without a region none alias (not a global alias)', () => {
    expect(resolveAlias('bulang')).toBeNull()
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('bulang')
  })

  it('4. non-regression compound live: nini bulang remains live kind grandparent region Karo', () => {
    const r = resolveAlias('nini bulang', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('grandparent')
    expect(r?.region).toBe('Karo')
  })

  it('5. non-regression nondong after v252-ix: remains grandparent depth 1 region Langkat', () => {
    const r = resolveAlias('nondong', 'Langkat')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('grandparent')
    expect(r?.depth).toBe(1)
  })

  it('6. expandAliasQuery recognizes new key', () => {
    const q = expandAliasQuery('bulang')
    expect(Array.isArray(q)).toBe(true)
    expect(q.length).toBeGreaterThanOrEqual(1)
    expect(q[0]).toBe('bulang')
  })

  it('7. count key block Langkat up exactly 1 from v252-ix (nondong plus bulang)', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL['Langkat'] ?? {})
    expect(keys).toHaveLength(2)
  })

  it('8. note contains two official anchor and guard KBBI homonym', () => {
    const note = regionalNote('Langkat', 'bulang')
    expect(note).toContain('Wikipedia ID Orat Tutur oldid 27551096')
    expect(note).toContain('Woollams 1996 baris 319')
    expect(note).toContain('bulang1')
    expect(note).toContain('TIDAK dipetakan')
  })

  it('9. case-insensitive and trim', () => {
    expect(resolveAlias('BULANG', 'Langkat')).toEqual(
      resolveAlias('bulang', 'Langkat'),
    )
    expect(resolveAlias('  Bulang  ', 'Langkat')).not.toBeNull()
  })

  it('10. guard list region remains four block: Karo, Langkat, Simalungun, Toba', () => {
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL).sort()).toEqual([
      'Karo',
      'Langkat',
      'Simalungun',
      'Toba',
    ])
  })
})
