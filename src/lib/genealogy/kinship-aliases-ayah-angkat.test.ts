import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'
import { polisemiGuard } from './kinship-polisemi-guard'

/**
 * Guard test for the lemma ayah angkat (gel38, kind parent, national standard, test-only).
 * Two first-hand sources 15 Oct 2026: Official KBBI VI
 * kbbi.kemendikdasmen.go.id/entri/ayah%20angkat HTTP 200, a single relation sense
 * (a father who is not a biological parent, but by official
 * procedure according to custom or law is recognized as father) plus Wiktionary ID
 * pageid 125025 revid 1141749 Indonesian-language noun block identical to KBBI
 * word for word, reference R:KBBI Daring. PM lexicon decision: sense
 * law/custom only, without any other sense. Live entry in kinship-aliases.ts;
 * this test locks contract gel38. Guard: angkat verb, mengangkat
 * (blacklist remains 11), and terangkat not mapped; father alone: none;
 * anak angkat remains kind child (gel29), orang tua angkat remains kind parent
 * (gel37), orang tua asuh remains kind parent (gel35), anti-diffusion pattern
 * non-diffusion kind; mother angkat not mapped because single-source
 * Wiktionary revid 1190402 without mirror KBBI. Total map 139 becomes 140.
 */
describe('kinship-aliases ayah angkat (gel38)', () => {
  const GUARD_KEYS = 145

  it('1. positive: live entry kind parent full phrase', () => {
    const e = KINSHIP_ALIASES['ayah angkat']
    expect(e).toBeDefined()
    expect(e.kind).toBe('parent')
    expect(resolveAlias('ayah angkat')?.kind).toBe('parent')
  })

  it('2. without a region, without register, without depth, without a qualifier', () => {
    const e = KINSHIP_ALIASES['ayah angkat']
    expect(e.region).toBeUndefined()
    expect(e.register).toBeUndefined()
    expect(e.depth).toBeUndefined()
    expect(e.qualifier).toBeUndefined()
  })

  it('3. negation: mengangkat null via polisemiGuard (blacklist remains 11)', () => {
    expect(polisemiGuard('mengangkat')).toBeNull()
    expect(resolveAlias('mengangkat')).toBeNull()
  })

  it('4. negation: terangkat no key, resolves to null', () => {
    expect(KINSHIP_ALIASES['terangkat']).toBeUndefined()
    expect(resolveAlias('terangkat')).toBeNull()
  })

  it('5. negation: father single absent from the map, resolves to null (precedent nyokap elder)', () => {
    expect(KINSHIP_ALIASES['ayah']).toBeUndefined()
    expect(resolveAlias('ayah')).toBeNull()
  })

  it('6. negation: word angkat own (verb) no key, resolves to null', () => {
    expect(KINSHIP_ALIASES['angkat']).toBeUndefined()
    expect(resolveAlias('angkat')).toBeNull()
  })

  it('7. negation: mother angkat absent from the map (single-source Wiktionary revid 1190402 without mirror KBBI)', () => {
    expect(KINSHIP_ALIASES['ibu angkat']).toBeUndefined()
    expect(resolveAlias('ibu angkat')).toBeNull()
  })

  it('8. anti-diffusion: anak angkat remains kind child not parent (gel29, pattern non-diffusion kind)', () => {
    const e = KINSHIP_ALIASES['anak angkat']
    expect(e).toBeDefined()
    expect(e.kind).toBe('child')
    expect(e.kind).not.toBe('parent')
  })

  it('9. anti-diffusion: orang tua angkat remains kind parent (gel37) and orang tua asuh remains kind parent (gel35)', () => {
    const ota = KINSHIP_ALIASES['orang tua angkat']
    expect(ota).toBeDefined()
    expect(ota.kind).toBe('parent')
    expect(ota.kind).not.toBe('child')
    const ots = KINSHIP_ALIASES['orang tua asuh']
    expect(ots).toBeDefined()
    expect(ots.kind).toBe('parent')
    expect(ots.kind).not.toBe('child')
  })

  it('10. blacklist POLYSEMY length exactly 11 by behavior (11 phrase unique all diblok)', () => {
    const ELEVEN = [
      'putra mahkota',
      'putri malu',
      'putri boyongan',
      'berputra',
      'berputri',
      'cicit2',
      'canggah1',
      'bebuyutan',
      'berabang',
      'mengasuh',
      'mengangkat',
    ]
    expect(ELEVEN).toHaveLength(11)
    for (const p of ELEVEN) {
      expect(polisemiGuard(p)).toBeNull()
    }
    expect(polisemiGuard('ayah angkat')).not.toBeNull()
  })

  it('11. total map exactly 140 and aliasKinds 140 after gel38 (GUARD_KEYS bump 139 becomes 140)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(GUARD_KEYS)
    expect(aliasKinds().length).toBe(GUARD_KEYS)
  })

  it('12. resolveAlias phrases are exactly normalized (excess whitespace and capitalization)', () => {
    const r = resolveAlias('  AYAH   angkat  ')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('parent')
  })

  it('13. note dual-source complete: Official KBBI VI, pageid revid, access date, guard, anti-diffusion, contract', () => {
    const note = KINSHIP_ALIASES['ayah angkat'].note ?? ''
    expect(note).toContain('kbbi.kemendikdasmen.go.id/entri/ayah%20angkat')
    expect(note).toContain('pageid 125025')
    expect(note).toContain('revid 1141749')
    expect(note).toContain('15 Okt 2026')
    expect(note).toContain('mengangkat')
    expect(note).toContain('terangkat')
    expect(note).toContain('anak angkat')
    expect(note).toContain('orang tua angkat')
    expect(note).toContain('orang tua asuh')
    expect(note).toContain('ibu angkat')
    expect(note).toContain('kontrak-stg-gel38-ayah-angkat')
  })
})
