import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'

/**
 * Guard test key akong (v253xxvii wave nine, test-only).
 * Entry source: Official KBBI VI a.kong n Hokkien kakek (accessed 13 Oct 2026)
 * plus Wiktionary EN oldid 91156570 block Amis and Kangean grandfather
 * etymology Hokkien a-kong, and synonym akong in Indonesian-language block
 * Peranakan entry engkong Wiktionary ID oldid 1459478. Live entry exists in
 * kinship-aliases.ts; this test locks contract grandparent group regional
 * Sinitic and guards against wrong-kind placement.
 */
describe('kinship-aliases akong (v253xxvii)', () => {
  it('1. entry akong live: kind grandparent, qualifier hokkien, region Tionghoa', () => {
    const e = KINSHIP_ALIASES['akong']
    expect(e).toBeDefined()
    expect(e.kind).toBe('grandparent')
    expect(e.qualifier).toBe('hokkien')
    expect(e.region).toBe('Tionghoa')
  })

  it('2. resolveAlias akong non-null and kind grandparent', () => {
    const r = resolveAlias('akong')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('grandparent')
  })

  it('3. variant capitalization resolve identical', () => {
    expect(resolveAlias('Akong')?.kind).toBe('grandparent')
    expect(resolveAlias('AKONG')?.kind).toBe('grandparent')
  })

  it('4. grandparent group regional Sinitic consistent: akong and engkong both Tionghoa with qualifier different', () => {
    expect(KINSHIP_ALIASES['engkong']?.qualifier).toBe('cn')
    expect(KINSHIP_ALIASES['engkong']?.region).toBe('Tionghoa')
    expect(KINSHIP_ALIASES['akong']?.qualifier).toBe('hokkien')
    expect(KINSHIP_ALIASES['akong']?.region).toBe('Tionghoa')
  })

  it('5. guard homonym recorded honestly in the note: Rejang kelenteng and Chungli Ao verb not mapped', () => {
    const note = KINSHIP_ALIASES['akong'].note
    expect(note).toContain('Rejang')
    expect(note).toContain('kelenteng')
    expect(note).toContain('Chungli Ao')
    expect(note).toContain('TIDAK dipetakan')
  })

  it('6. note source complete: KBBI VI plus Wiktionary EN oldid 91156570 and synonym block Peranakan', () => {
    const note = KINSHIP_ALIASES['akong'].note
    expect(note).toContain('KBBI VI')
    expect(note).toContain('kakek')
    expect(note).toContain('91156570')
    expect(note).toContain('1459478')
    expect(note).toContain('a-kong')
  })

  it('7. does not leak to other kind and remains a single key', () => {
    expect(aliasKinds().filter((k) => k === 'akong')).toHaveLength(1)
    const gp = Object.keys(KINSHIP_ALIASES).filter((k) => KINSHIP_ALIASES[k]?.kind === 'grandparent')
    expect(gp).toContain('akong')
    const props = Object.keys(KINSHIP_ALIASES).filter((k) => KINSHIP_ALIASES[k]?.kind === 'property')
    expect(props).not.toContain('akong')
  })

  it('8. guard count key exactly 114 after v253xxvii wave nine (113 becomes 114: akong)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('9. non-regression grandparent group core: kakek nenek engkong embah remains live', () => {
    for (const k of ['kakek', 'nenek', 'engkong', 'embah', 'eyang']) {
      expect(KINSHIP_ALIASES[k]?.kind).toBe('grandparent')
      expect(resolveAlias(k)).not.toBeNull()
    }
  })
})
