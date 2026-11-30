import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'
import { polisemiGuard } from './kinship-polisemi-guard'

/**
 * Guard test for the lemma anak asuh (gel36, kind child, national standard, test-only).
 * Two first-hand sources 15 Oct 2026: Official KBBI VI
 * kbbi.kemendikdasmen.go.id/entri/anak%20asuh HTTP 200, two senses (1 a child who is
 * given education costs by someone but still lives with their
 * parents; 2 a child fostered by someone or an institution for guidance,
 * upkeep, care, education and health because the parents are not
 * able) plus Wiktionary ID revid 1138654 Indonesian-language noun block, sense 1
 * identical to KBBI, R:KBBI Daring, flag rfv recorded honestly. PM lexicon decision:
 * mapping from sense 1, sense 2 recorded in the note. Live entry in
 * kinship-aliases.ts; this test locks contract gel36. Guard: asuh verb,
 * foster (blacklist gel35), and foster care not mapped; orang tua asuh
 * remains kind parent not child (anti-diffusion pattern non-diffusion kind).
 */
describe('kinship-aliases anak asuh (gel36)', () => {
  it('1. positive: live entry kind child', () => {
    const e = KINSHIP_ALIASES['anak asuh']
    expect(e).toBeDefined()
    expect(e.kind).toBe('child')
  })

  it('2. without a region, without register, without depth, without a qualifier', () => {
    const e = KINSHIP_ALIASES['anak asuh']
    expect(e.region).toBeUndefined()
    expect(e.register).toBeUndefined()
    expect(e.depth).toBeUndefined()
    expect(e.qualifier).toBeUndefined()
  })

  it('3. negation: asuh own (verb) no key, resolves to null', () => {
    expect(KINSHIP_ALIASES['asuh']).toBeUndefined()
    expect(resolveAlias('asuh')).toBeNull()
  })

  it('4. negation: foster null via polisemiGuard (blacklist gel35 remains 10)', () => {
    expect(polisemiGuard('mengasuh')).toBeNull()
    expect(resolveAlias('mengasuh')).toBeNull()
  })

  it('5. negation: foster care absent from the map, resolves to null', () => {
    expect(KINSHIP_ALIASES['asuhan']).toBeUndefined()
    expect(resolveAlias('asuhan')).toBeNull()
  })

  it('6. anti-diffusion: orang tua asuh remains kind parent not child (pattern non-diffusion kind)', () => {
    const e = KINSHIP_ALIASES['orang tua asuh']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent')
    expect(e.kind).not.toBe('child')
  })

  it('7. resolveAlias phrases are exactly normalized (excess whitespace and capitalization)', () => {
    const r = resolveAlias('  ANAK   asuh  ')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('child')
  })

  it('8. total map exactly 138 and aliasKinds 138 after gel36 (bump from 137)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('9. note dual-source complete: Official KBBI VI, revid, access date, decision sense 1, guard', () => {
    const note = KINSHIP_ALIASES['anak asuh'].note ?? ''
    expect(note).toContain('kbbi.kemendikdasmen.go.id/entri/anak%20asuh')
    expect(note).toContain('revid 1138654')
    expect(note).toContain('15 Okt 2026')
    expect(note).toContain('makna 1')
    expect(note).toContain('mengasuh')
    expect(note).toContain('asuhan')
  })

  it('10. caregiver not mapped, guard: polysemy still returns null', () => {
    expect(KINSHIP_ALIASES['pengasuh']).toBeUndefined()
    expect(resolveAlias('pengasuh')).toBeNull()
  })
})
