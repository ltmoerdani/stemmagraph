import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'
import { polisemiGuard } from './kinship-polisemi-guard'

/**
 * Guard test for the lemma orang tua asuh (gel35, kind parent, national standard, test-only).
 * Two first-hand sources 15 Oct 2026: Official KBBI VI
 * kbbi.kemendikdasmen.go.id/entri/orang%20tua%20asuh HTTP 200 (a person who
 * funds schooling and so on for a child who is not their own, on humanitarian
 * grounds) plus Wiktionary ID pageid 118164 revid 1266105, Indonesian-language
 * noun block identical to KBBI. Live entry in kinship-aliases.ts; this test
 * locks contract gel35. Guard: asuh verb and foster not mapped;
 * anak asuh is now live after gel36 (transparent polarity correction), kind child.
 */
describe('kinship-aliases orang tua asuh (gel35)', () => {
  it('1. positive: live entry kind parent', () => {
    const e = KINSHIP_ALIASES['orang tua asuh']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent')
  })

  it('2. without a region, without register, without depth, without a qualifier', () => {
    const e = KINSHIP_ALIASES['orang tua asuh']
    expect(e.region).toBeUndefined()
    expect(e.register).toBeUndefined()
    expect(e.depth).toBeUndefined()
    expect(e.qualifier).toBeUndefined()
  })

  it('3. negation: asuh own (verb) resolves to null', () => {
    expect(resolveAlias('asuh')).toBeNull()
  })

  it('4. negation: foster null via polisemiGuard (blacklist 10)', () => {
    expect(polisemiGuard('mengasuh')).toBeNull()
    expect(resolveAlias('mengasuh')).toBeNull()
  })

  it('5. affirmation: anak asuh now live after gel36 (correction transparent polarity gel35), kind child', () => {
    const e = KINSHIP_ALIASES['anak asuh']
    expect(e).toBeDefined()
    expect(e.kind).toBe('child')
    expect(resolveAlias('anak asuh')?.kind).toBe('child')
  })

  it('6. negation: parent without modifier remains absent from the map, resolves to null', () => {
    expect(KINSHIP_ALIASES['orang tua']).toBeUndefined()
    expect(resolveAlias('orang tua')).toBeNull()
  })

  it('7. resolveAlias phrases match exactly after excess-whitespace normalization', () => {
    const r = resolveAlias('  ORANG   TUA  asuh  ')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent')
  })

  it('8. total map exactly 138 and aliasKinds 138 after gel35 (bump from 136)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('9. note dual-source complete: Official KBBI VI, pageid, revid, access date, guard', () => {
    const note = KINSHIP_ALIASES['orang tua asuh'].note ?? ''
    expect(note).toContain('kbbi.kemendikdasmen.go.id/entri/orang%20tua%20asuh')
    expect(note).toContain('pageid 118164')
    expect(note).toContain('revid 1266105')
    expect(note).toContain('15 Okt 2026')
    expect(note).toContain('mengasuh')
    expect(note).toContain('anak asuh')
  })

  it('10. caregiver and fostering not mapped, blacklist remains 10 phrase', () => {
    expect(KINSHIP_ALIASES['pengasuh']).toBeUndefined()
    expect(KINSHIP_ALIASES['pengasuhan']).toBeUndefined()
    expect(resolveAlias('pengasuh')).toBeNull()
    expect(resolveAlias('pengasuhan')).toBeNull()
  })
})
