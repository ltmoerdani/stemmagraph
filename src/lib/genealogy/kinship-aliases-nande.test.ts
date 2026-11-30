import { describe, expect, it } from 'vitest'

import {
  KINSHIP_ALIASES,
  aliasKinds,
  resolveAlias,
} from './kinship-aliases'

describe('alias Karo nande ibukota group (v187-i)', () => {
  it('nande resolve to sibling depth 1 region Karo', () => {
    const e = resolveAlias('nande')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('sibling')
    expect(e?.depth).toBe(1)
    expect(e?.region).toBe('Karo')
  })

  it('nande normalized case-insensitive and trim', () => {
    expect(resolveAlias('Nande')).not.toBeNull()
    expect(resolveAlias(' Nande ')).not.toBeNull()
    expect(resolveAlias('NANDE')).not.toBeNull()
  })

  it('nande has note evidence notes/442', () => {
    expect(resolveAlias('nande')?.note).toContain('evidence notes/442')
    expect(resolveAlias('nande')?.note).toContain('ibu')
  })

  it('structure entry nande exactly 4 field kind depth region note', () => {
    const e = resolveAlias('nande')
    expect(e).not.toBeNull()
    expect(Object.keys(e as object).sort()).toEqual(['depth', 'kind', 'note', 'region'])
  })

  it('aliasKinds contains nande, remains sorted', () => {
    const kinds = aliasKinds()
    expect(kinds).toContain('nande')
    const sorted = [...kinds].sort()
    expect(kinds).toEqual(sorted)
  })

  it('nande key is registered as a single entry in KINSHIP_ALIASES', () => {
    const keys = Object.keys(KINSHIP_ALIASES).filter((k) => k === 'nande')
    expect(keys).toEqual(['nande'])
  })

  it('negative: nanam unregistered', () => {
    expect(resolveAlias('nanam')).toBeNull()
  })

  it('negative: nana unregistered', () => {
    expect(resolveAlias('nana')).toBeNull()
  })

  it('negative: namuk unregistered', () => {
    expect(resolveAlias('namuk')).toBeNull()
  })

  it('negative: namo unregistered', () => {
    expect(resolveAlias('namo')).toBeNull()
  })

  it('negative: perpusteknik not key kinship', () => {
    expect(resolveAlias('perpusteknik')).toBeNull()
  })

  it('characterization: entry sembuyak and senina remains intact unchanged after addition nande', () => {
    const sembuyak = resolveAlias('sembuyak')
    const senina = resolveAlias('senina')
    expect(sembuyak?.kind).toBe('sibling')
    expect(sembuyak?.depth).toBe(1)
    expect(sembuyak?.region).toBe('Karo')
    expect(sembuyak?.note).toContain('evidence notes/440')
    expect(senina?.kind).toBe('sibling')
    expect(senina?.depth).toBe(1)
    expect(senina?.region).toBe('Karo')
    expect(senina?.note).toContain('evidence notes/440')
  })

  it('deterministic: resolveAlias nande called two kali produces result same', () => {
    const first = resolveAlias('nande')
    const second = resolveAlias('nande')
    expect(first).toEqual(second)
  })
})
