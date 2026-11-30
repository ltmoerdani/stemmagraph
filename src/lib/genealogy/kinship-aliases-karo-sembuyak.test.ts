import { describe, expect, it } from 'vitest'

import {
  KINSHIP_ALIASES,
  aliasKinds,
  resolveAlias,
} from './kinship-aliases'

describe('alias Karo group kinship (v186-i)', () => {
  it('sembuyak resolve to sibling depth 1 region Karo', () => {
    const e = resolveAlias('sembuyak')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('sibling')
    expect(e?.depth).toBe(1)
    expect(e?.region).toBe('Karo')
  })

  it('senina resolve to sibling depth 1 region Karo', () => {
    const e = resolveAlias('senina')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('sibling')
    expect(e?.depth).toBe(1)
    expect(e?.region).toBe('Karo')
  })

  it('sembuyak normalized case-insensitive and trim', () => {
    expect(resolveAlias('Sembuyak')).not.toBeNull()
    expect(resolveAlias(' Sembuyak ')).not.toBeNull()
  })

  it('senina normalized case-insensitive and trim', () => {
    expect(resolveAlias('Senina')).not.toBeNull()
    expect(resolveAlias(' Senina ')).not.toBeNull()
  })

  it('sembuyak and senina two separate key', () => {
    const keys = Object.keys(KINSHIP_ALIASES).filter(
      (k) => k === 'sembuyak' || k === 'senina',
    )
    expect(keys).toEqual(['sembuyak', 'senina'])
  })

  it('negative: ersemina none, kinship term Karo different unregistered', () => {
    expect(resolveAlias('ersemina')).toBeNull()
  })

  it('negative: sembuyak2 (gelar marga fictitious) none', () => {
    expect(resolveAlias('sembuyak2')).toBeNull()
  })

  it('negative: kalin unregistered (truncated lemma kalin not key; kalimbubu full live since v222-i)', () => {
    expect(resolveAlias('kalin')).toBeNull()
  })

  it('entry has note evidence notes 440 and anchor group', () => {
    expect(resolveAlias('sembuyak')?.note).toContain('segalur')
    expect(resolveAlias('sembuyak')?.note).toContain('evidence notes/440')
    expect(resolveAlias('senina')?.note).toContain('silima')
    expect(resolveAlias('senina')?.note).toContain('evidence notes/440')
  })

  it('structure entry sembuyak exactly 4 field kind depth region note', () => {
    const e = resolveAlias('sembuyak')
    expect(e).not.toBeNull()
    expect(Object.keys(e as object).sort()).toEqual(['depth', 'kind', 'note', 'region'])
  })

  it('structure entry senina exactly 4 field kind depth region note', () => {
    const e = resolveAlias('senina')
    expect(e).not.toBeNull()
    expect(Object.keys(e as object).sort()).toEqual(['depth', 'kind', 'note', 'region'])
  })

  it('aliasKinds contains sembuyak and senina, remains sorted', () => {
    const kinds = aliasKinds()
    expect(kinds).toContain('sembuyak')
    expect(kinds).toContain('senina')
    const sorted = [...kinds].sort()
    expect(kinds).toEqual(sorted)
  })
})
