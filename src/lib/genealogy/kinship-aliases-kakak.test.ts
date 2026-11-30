import { describe, expect, it } from 'vitest'
import { resolveAlias, KINSHIP_ALIASES } from './kinship-aliases'

const KAKAK_ENTRIES = [
  'kakang',
  'kanda',
  'kangmas',
  'mas',
  'kakanda',
  'engkoh',
  'koko',
  'aa',
  'aang',
  'kaka',
  'akang',
  'uda',
  'kang',
] as const

describe('kinship-aliases cluster elder sibling masculine (v184-i)', () => {
  it.each(KAKAK_ENTRIES)('%s resolveAlias kind sibling depth 1', (key) => {
    const r = resolveAlias(key)
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
  })

  it('honorific register only on akang and kakanda', () => {
    const hormatKeys = KAKAK_ENTRIES.filter((key) => resolveAlias(key)?.register === 'hormat')
    expect(hormatKeys.sort()).toEqual(['akang', 'kakanda'])
  })

  it('qualifier cak only on engkoh and koko', () => {
    const cakKeys = KAKAK_ENTRIES.filter((key) => resolveAlias(key)?.qualifier === 'cak')
    expect(cakKeys.sort()).toEqual(['engkoh', 'koko'])
  })

  it('qualifier sunda on aa aang kaka akang (uda neutral since v253xl consolidation)', () => {
    const sundaKeys = KAKAK_ENTRIES.filter((key) => resolveAlias(key)?.qualifier === 'sunda')
    expect(sundaKeys.sort()).toEqual(['aa', 'aang', 'akang', 'kaka'])
  })

  it('guard homonym: mas still resolves as a sibling, does not collide with another entry', () => {
    const r = resolveAlias('mas')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Jawa')
  })

  it('entry bang official v253xxiv wave six: now exists in the table, kind sibling depth 1', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toContain('bang')
    expect(KINSHIP_ALIASES['bang']?.kind).toBe('sibling')
    expect(KINSHIP_ALIASES['bang']?.depth).toBe(1)
  })

  it('there is no entry engkang in table', () => {
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('engkang')
  })

  it('there is no entry bli in table', () => {
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('bli')
  })

  it('normalize uppercase KAKANG remains resolve', () => {
    const r = resolveAlias('KAKANG')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
  })

  it('normalize space in around akang remains resolve', () => {
    const r = resolveAlias(' akang ')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.register).toBe('hormat')
  })

  it('determinism: two kali panggil resolveAlias kang result identical', () => {
    const first = resolveAlias('kang')
    const second = resolveAlias('kang')
    expect(first).toEqual(second)
  })

  it('kang region Tengger', () => {
    const r = resolveAlias('kang')
    expect(r?.region).toBe('Tengger')
  })

  it('cluster elder sibling masculine 13 entries sibling depth 1 remains intact, total depth 1: 23 basis v185-i, +2 sembuyak senina v186-i = 25, +1 nande v187-i = 26, +1 teteh v253-x = 27, +1 ucu v253-xvi = 28, +1 kak v253-xxiii = 29, +1 akak v253xxiv = 30, +2 bang bung v253xxiv = 32, +1 sedulur v253xxviii = 33', () => {
    const siblingDepth1 = Object.entries(KINSHIP_ALIASES).filter(
      ([, entry]) => entry.kind === 'sibling' && entry.depth === 1,
    )
    expect(siblingDepth1.length).toBe(42) // +1 sulung v255 gel32
    const keys = new Set(siblingDepth1.map(([key]) => key))
    for (const key of KAKAK_ENTRIES) {
      expect(keys.has(key)).toBe(true)
    }
  })

  it('all 13 entries unique, there is no duplicate key', () => {
    const unique = new Set(KAKAK_ENTRIES)
    expect(unique.size).toBe(13)
  })

  it('kakanda remains sibling although has honorific register', () => {
    const r = resolveAlias('kakanda')
    expect(r?.kind).toBe('sibling')
    expect(r?.register).toBe('hormat')
  })
})
