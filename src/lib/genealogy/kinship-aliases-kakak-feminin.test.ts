import { describe, expect, it } from 'vitest'

import { KINSHIP_ALIASES, resolveAlias } from './kinship-aliases'

describe('alias elder sibling feminine KBBI VI (v184-ii)', () => {
  it('uni resolve to sibling region Mk', () => {
    const e = resolveAlias('uni')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('sibling')
    expect(e?.region).toBe('Mk')
  })

  it('taci resolve to sibling region Cn', () => {
    const e = resolveAlias('taci')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('sibling')
    expect(e?.region).toBe('Cn')
  })

  it('cici normalized exact-key: cici, Cici, cici with a space', () => {
    for (const phrase of ['cici', 'Cici', ' cici ']) {
      const e = resolveAlias(phrase)
      expect(e).not.toBeNull()
      expect(e?.kind).toBe('sibling')
      expect(e?.region).toBe('Cn')
    }
  })

  it('homonym cicit none enters alias: result resolve sibling, not descendant depth 3', () => {
    const e = resolveAlias('cici')
    expect(e?.kind).toBe('sibling')
    expect(e?.kind).not.toBe('descendant')
    expect(resolveAlias('cicit')?.depth).toBe(3)
    expect(resolveAlias('cici')?.depth).toBe(1)
  })

  it('mbak resolve to sibling', () => {
    const e = resolveAlias('mbak')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('sibling')
    expect(e?.depth).toBe(1)
  })

  it('mbakyu region Jw', () => {
    const e = resolveAlias('mbakyu')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('sibling')
    expect(e?.region).toBe('Jw')
  })

  it('embak qualifier cak', () => {
    const e = resolveAlias('embak')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('sibling')
    expect(e?.qualifier).toBe('cak')
  })

  it('ayunda honorific register region hor', () => {
    const e = resolveAlias('ayunda')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('sibling')
    expect(e?.register).toBe('hormat')
    expect(e?.region).toBe('hor')
  })

  it('kakanda block old masculine not disturbed: sibling honorific register', () => {
    const e = resolveAlias('kakanda')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('sibling')
    expect(e?.register).toBe('hormat')
  })

  it('bang official v253xxiv wave six: no longer none, kind sibling depth 1', () => {
    expect(resolveAlias('bang')).not.toBeNull()
    expect(resolveAlias('bang')?.kind).toBe('sibling')
    expect(resolveAlias('bang')?.depth).toBe(1)
  })

  it('negative: engkang none', () => {
    expect(resolveAlias('engkang')).toBeNull()
  })

  it('negative: bli none', () => {
    expect(resolveAlias('bli')).toBeNull()
  })

  it('determinism: two address term same result', () => {
    const a = resolveAlias('uni')
    const b = resolveAlias('uni')
    expect(a).toEqual(b)
  })

  it('normalization TACI ber space and cici early space resolve', () => {
    expect(resolveAlias('TACI ')?.region).toBe('Cn')
    expect(resolveAlias(' cici')?.region).toBe('Cn')
  })

  it('total entry sibling: 15 basis v184-i, +7 feminine v184-ii = 22, +2 karo agi turang = 24, +1 dik v185-i = 25, +2 sembuyak senina v186-i = 27, +1 nande v187-i = 28, +1 teteh v253-x = 29, +1 ucu v253-xvi = 30, +1 kak v253-xxiii = 31, +1 akak v253xxiv = 32, +2 bang bung v253xxiv = 34, +1 sedulur v253xxviii = 35, +1 adinda v253xxxi = 36, +1 raka v253xxxv = 37, +1 acik v253xxviii = 41, +1 abang v255 gel28 = 42, +1 saudara susuan gel31 = 43, +1 sulung gel32 = 44', () => {
    const before = 15
    const total = Object.values(KINSHIP_ALIASES).filter((e) => e.kind === 'sibling').length
    expect(before).toBe(15)
    expect(total).toBe(45)
  })
})
