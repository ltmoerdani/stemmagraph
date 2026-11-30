import { describe, expect, it } from 'vitest'
import { aliasKinds, resolveAlias, KINSHIP_ALIASES, KINSHIP_ALIASES_REGIONAL } from './kinship-aliases'
import { regionalEntry, regionalNote } from './__tests__/alias-entry'

describe('kinship-aliases dongan sa- Toba (v221-i, kind sibling, collective kawan se-perut, THREE SOURCES)', () => {
  it('1. positive: dongan sa- Toba kind sibling, depth 1, region Toba', () => {
    const r = resolveAlias('dongan sa-', 'Toba')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
    expect(r?.region).toBe('Toba')
  })

  it('2. variant sapoesok, saboetoeha, saboltok recorded as konten note, not key separate', () => {
    const note = regionalNote('Toba', 'dongan sa-')
    for (const v of ['dongan sapoesok', 'saboetoeha', 'saboltok', 'sapoesok']) {
      expect(note, v).toContain(v === 'dongan sapoesok' ? 'sapoesok' : v)
    }
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Toba)
    for (const v of ['dongan sapoesok', 'dongan saboetoeha', 'dongan saboltok']) {
      expect(keys).not.toContain(v)
      expect(resolveAlias(v, 'Toba'), v).toBeNull()
    }
  })

  it('3. non-duplicate: dongan bare remains null in Toba and global', () => {
    expect(resolveAlias('dongan', 'Toba')).toBeNull()
    expect(resolveAlias('dongan')).toBeNull()
    expect(Object.keys(KINSHIP_ALIASES_REGIONAL.Toba)).not.toContain('dongan')
  })

  it('4. negative homonym: dongan saboltok pistol and tondong not kinship', () => {
    expect(resolveAlias('dongan saboltok pistol', 'Toba')).toBeNull()
    expect(resolveAlias('dongan saboltok pistol')).toBeNull()
    expect(resolveAlias('tondong', 'Toba')).toBeNull()
    expect(resolveAlias('tondong')).toBeNull()
  })

  it('5. structure field exactly kind, depth, region, register, note', () => {
    const e = regionalEntry('Toba', 'dongan sa-')
    expect(Object.keys(e).sort()).toEqual(['depth', 'kind', 'note', 'region', 'register'])
    expect(e.register).toBe('netral')
    expect(typeof e.note).toBe('string')
  })

  it('6. note contains buikgenoot, Stap 1912, Holle, Tuuk 1897 and count source', () => {
    const note = regionalNote('Toba', 'dongan sa-')
    for (const f of ['buikgenoot', 'Stap 1912', 'hlm 85', 'Holle', 'hlm 354', 'Tuuk 1897', 'hlm 853', 'TIGA SUMBER', 'bloedverwant', 'se-perut', 'se-pusar', 'se-kandungan']) {
      expect(note, f).toContain(f)
    }
  })

  it('7. case-insensitive, trim, and double space produces an entry which same', () => {
    const base = resolveAlias('dongan sa-', 'Toba')
    expect(resolveAlias('DONGAN SA-', 'Toba')).toEqual(base)
    expect(resolveAlias('  Dongan Sa- ', 'Toba')).toEqual(base)
    expect(resolveAlias('dongan   sa-', 'Toba')).toEqual(base)
  })

  it('8. single key: exactly one in the Toba map, there is no entry in the global map or other regions', () => {
    const keys = Object.keys(KINSHIP_ALIASES_REGIONAL.Toba)
    expect(keys.filter((k) => k === 'dongan sa-')).toHaveLength(1)
    expect(new Set(keys).size).toBe(keys.length)
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('dongan sa-')
    expect(resolveAlias('dongan sa-')).toBeNull()
    expect(resolveAlias('dongan sa-', 'Karo')).toBeNull()
    expect(resolveAlias('dongan sa-', 'Simalungun')).toBeNull()
  })

  it('9. regression karuhun ancestor global remains intact', () => {
    expect(resolveAlias('karuhun')?.kind).toBe('ancestor')
  })

  it('10. regression pariban Toba cousin depth 1 remains intact', () => {
    const r = resolveAlias('pariban', 'Toba')
    expect(r?.kind).toBe('cousin')
    expect(r?.depth).toBe(1)
  })

  it('11. regression eda Karo sibling depth 1 remains intact', () => {
    const r = resolveAlias('eda', 'Karo')
    expect(r?.kind).toBe('sibling')
    expect(r?.depth).toBe(1)
  })

  it('12. aliasKinds remains sorted and does not leak key regional', () => {
    const keys = aliasKinds()
    expect(keys).toEqual([...keys].sort())
    expect(keys).toEqual(Object.keys(KINSHIP_ALIASES).sort())
    expect(keys).not.toContain('dongan sa-')
  })

  it('13. negative sapoesok bare null in Toba and global', () => {
    expect(resolveAlias('sapoesok', 'Toba')).toBeNull()
    expect(resolveAlias('sapoesok')).toBeNull()
    expect(resolveAlias('saboetoeha', 'Toba')).toBeNull()
  })

  it('14. idempotent: two kali resolve result same and identical with isi map', () => {
    const a = resolveAlias('dongan sa-', 'Toba')
    const b = resolveAlias('dongan sa-', 'Toba')
    expect(a).toEqual(b)
    expect(a).toBe(KINSHIP_ALIASES_REGIONAL.Toba['dongan sa-'])
  })

  it('15. note without em dash or double hyphen, and records evidence notes/517 and notes/518', () => {
    const note = regionalNote('Toba', 'dongan sa-')
    expect(note.includes('\u2014')).toBe(false)
    expect(note.includes('--')).toBe(false)
    expect(note).toContain('notes/517')
    expect(note).toContain('notes/518')
  })
})
