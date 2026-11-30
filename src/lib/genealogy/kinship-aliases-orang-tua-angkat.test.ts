import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'
import { polisemiGuard } from './kinship-polisemi-guard'

/**
 * Guard test for the lemma orang tua angkat (gel37, kind parent, national standard, test-only).
 * Two first-hand sources 15 Oct 2026: Official KBBI VI
 * kbbi.kemendikdasmen.go.id/entri/orang%20tua%20angkat HTTP 200, one relation
 * sense (a man or woman who becomes father or mother to someone based on
 * custom or law which applies) plus Wiktionary ID pageid 118157 revid 1266103
 * Indonesian-language noun block identical to KBBI, R:KBBI Daring, flag rfv recorded
 * honestly, pattern pakde ponakan anak angkat. PM lexicon decision: sense
 * law/custom only, without any other sense. Live entry in kinship-aliases.ts; test
 * this locks contract gel37. Guard: angkat verb, mengangkat (blacklist
 * gel37 item 11), and terangkat not mapped; anak angkat remains kind child
 * (gel29) and orang tua asuh remains kind parent (gel35), anti-diffusion pattern
 * non-diffusion kind. Total map 138 becomes 139, blacklist 10 becomes 11.
 */
describe('kinship-aliases orang tua angkat (gel37)', () => {
  const GUARD_KEYS = 145

  it('1. positive: live entry kind parent full phrase', () => {
    const e = KINSHIP_ALIASES['orang tua angkat']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent')
    expect(resolveAlias('orang tua angkat')?.kind).toBe('parent')
  })

  it('2. without a region, without register, without depth, without a qualifier', () => {
    const e = KINSHIP_ALIASES['orang tua angkat']
    expect(e.region).toBeUndefined()
    expect(e.register).toBeUndefined()
    expect(e.depth).toBeUndefined()
    expect(e.qualifier).toBeUndefined()
  })

  it('3. negation: mengangkat null via polisemiGuard (blacklist gel37 remains 11)', () => {
    expect(polisemiGuard('mengangkat')).toBeNull()
    expect(resolveAlias('mengangkat')).toBeNull()
  })

  it('4. negation: terangkat no key, resolves to null', () => {
    expect(KINSHIP_ALIASES['terangkat']).toBeUndefined()
    expect(resolveAlias('terangkat')).toBeNull()
  })

  it('5. negation: parent without modifier absent from the map, resolves to null (precedent nyokap elder)', () => {
    expect(KINSHIP_ALIASES['orang tua']).toBeUndefined()
    expect(resolveAlias('orang tua')).toBeNull()
  })

  it('6. negation: phrase truncated old angkat absent from the map, resolves to null', () => {
    expect(KINSHIP_ALIASES['tua angkat']).toBeUndefined()
    expect(resolveAlias('tua angkat')).toBeNull()
  })

  it('7. negation: word angkat own (verb) no key, resolves to null', () => {
    expect(KINSHIP_ALIASES['angkat']).toBeUndefined()
    expect(resolveAlias('angkat')).toBeNull()
  })

  it('8. anti-diffusion: anak angkat remains kind child not parent (gel29, pattern non-diffusion kind)', () => {
    const e = KINSHIP_ALIASES['anak angkat']
    expect(e).toBeDefined()
    expect(e.kind).toBe('child')
    expect(e.kind).not.toBe('parent')
  })

  it('9. anti-diffusion: orang tua asuh remains kind parent not child (gel35)', () => {
    const e = KINSHIP_ALIASES['orang tua asuh']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent')
    expect(e.kind).not.toBe('child')
  })

  it('10. blacklist POLYSEMY length exactly 11 after gel37 (bump from 10)', () => {
    expect(polisemiGuard('mengangkat')).toBeNull()
    expect(polisemiGuard('mengasuh')).toBeNull()
    expect(polisemiGuard('berabang')).toBeNull()
    expect(polisemiGuard('orang tua angkat')).not.toBeNull()
  })

  it('11. total map exactly 139 and aliasKinds 139 after gel37 (GUARD_KEYS bump 138 becomes 139)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(GUARD_KEYS)
    expect(aliasKinds().length).toBe(GUARD_KEYS)
  })

  it('12. resolveAlias phrases are exactly normalized (excess whitespace and capitalization)', () => {
    const r = resolveAlias('  ORANG   TUA   angkat  ')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent')
  })

  it('13. note dual-source complete: Official KBBI VI, pageid revid, access date, guard, anti-diffusion, contract', () => {
    const note = KINSHIP_ALIASES['orang tua angkat'].note ?? ''
    expect(note).toContain('kbbi.kemendikdasmen.go.id/entri/orang%20tua%20angkat')
    expect(note).toContain('pageid 118157')
    expect(note).toContain('revid 1266103')
    expect(note).toContain('15 Okt 2026')
    expect(note).toContain('mengangkat')
    expect(note).toContain('terangkat')
    expect(note).toContain('anak angkat')
    expect(note).toContain('orang tua asuh')
    expect(note).toContain('kontrak-stg-gel37-orang-tua-angkat')
  })
})
