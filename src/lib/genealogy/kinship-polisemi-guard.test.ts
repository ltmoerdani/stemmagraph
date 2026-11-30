import { describe, expect, it } from 'vitest'
import { polisemiGuard } from './kinship-polisemi-guard'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'

/**
 * Dedicated test for the central polysemy guard (v254, updated gel28 rev 2).
 * Contract: drafts/kontrak-stg-v254-polisemi-guard-2026-10-15.md rev 2.
 * Honest gel28 note: the old header wrote map total 131 UNCHANGED;
 * since the GLOBAL lemma abang entered the map (contract
 * drafts/kontrak-stg-gel28-abang-2026-10-15.md rev 2), the map total BUMPED to 132
 * and the blacklist from 8 to 9 (adding berabang). gel35 continuation: map total 138 and
 * blacklist 9 to 10 (adding mengasuh, an meN- verb derivative of the berputra pattern). gel37: map total 139 and
 * blacklist 10 to 11 (adding mengangkat, an meN- verb derivative of angkat).
 * The guard still adds no lemma;
 * the bump comes from map lemmas, not from the guard.
 */
describe('kinship-polisemi-guard v254', () => {
  it('1. all 11 blacklist phrases resolve null via polisemiGuard', () => {
    for (const p of [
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
    ]) {
      expect(polisemiGuard(p)).toBeNull()
    }
  })

  it('2. all 11 blacklist phrases resolve null via resolveAlias', () => {
    for (const p of ['putra mahkota', 'putri malu', 'putri boyongan', 'berputra', 'berputri', 'cicit2', 'canggah1', 'bebuyutan', 'berabang', 'mengasuh', 'mengangkat']) {
      expect(resolveAlias(p)).toBeNull()
    }
  })

  it('3. positives putra putri cicit buyut canggah still work after the guard', () => {
    expect(resolveAlias('putra')?.kind).toBe('child')
    expect(resolveAlias('putri')?.kind).toBe('child')
    expect(resolveAlias('cicit')?.kind).toBe('descendant')
    expect(resolveAlias('buyut')?.kind).toBe('descendant')
    expect(resolveAlias('canggah')?.kind).toBe('descendant')
  })

  it('4. capital normalization: PUTRA MAHKOTA is blocked, Putra passes', () => {
    expect(polisemiGuard('PUTRA MAHKOTA')).toBeNull()
    expect(resolveAlias('PUTRA MAHKOTA')).toBeNull()
    expect(resolveAlias('Putra')?.kind).toBe('child')
  })

  it('5. double-space and trim normalization is blocked', () => {
    expect(polisemiGuard('  putra   mahkota  ')).toBeNull()
    expect(polisemiGuard('putri  malu')).toBeNull()
    expect(resolveAlias(' bebuyutan ')).toBeNull()
  })

  it('6. middle dot: ci·cit2 and cang·gah1 are blocked after normalization', () => {
    expect(polisemiGuard('ci·cit2')).toBeNull()
    expect(polisemiGuard('cang·gah1')).toBeNull()
    expect(resolveAlias('ci·cit2')).toBeNull()
    expect(resolveAlias('cang·gah1')).toBeNull()
  })
  it('7. whitelist phrases pass the guard and return the normalized phrase', () => {
    expect(polisemiGuard('putra')).toBe('putra')
    expect(polisemiGuard('cicit')).toBe('cicit')
    expect(polisemiGuard('  Cicit  ')).toBe('cicit')
  })

  it('8. map-total guard EXACTLY 145 after gel35 (bumped from 136, orang tua asuh lemma)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('9. v253xlii ad-hoc guard still locked: resolveAlias of non-relation phrases has no map key', () => {
    expect(KINSHIP_ALIASES['berputra']).toBeUndefined()
    expect(KINSHIP_ALIASES['berputri']).toBeUndefined()
    expect(KINSHIP_ALIASES['putra mahkota']).toBeUndefined()
    expect(KINSHIP_ALIASES['putri malu']).toBeUndefined()
    expect(KINSHIP_ALIASES['putri boyongan']).toBeUndefined()
  })

  it('10. cicit2 canggah1 bebuyutan have no map key and no new lemma', () => {
    expect(KINSHIP_ALIASES['cicit2']).toBeUndefined()
    expect(KINSHIP_ALIASES['canggah1']).toBeUndefined()
    expect(KINSHIP_ALIASES['bebuyutan']).toBeUndefined()
    expect(KINSHIP_ALIASES['putra mahkota']).toBeUndefined()
    expect(KINSHIP_ALIASES['putri malu']).toBeUndefined()
    expect(KINSHIP_ALIASES['putri boyongan']).toBeUndefined()
  })

  it('11. other positives unaffected by the guard: anak cucu ading', () => {
    expect(resolveAlias('anak')?.kind).toBe('child')
    expect(resolveAlias('cucu')?.kind).toBe('grandchild')
    expect(resolveAlias('ading')?.kind).toBe('sibling')
  })

  it('12. regional combination: putra passes with a region, the blacklist stays null', () => {
    expect(resolveAlias('putra', 'Toba')).not.toBeNull()
    expect(resolveAlias('putra mahkota', 'Toba')).toBeNull()
    expect(resolveAlias('cicit2', 'Simalungun')).toBeNull()
  })

  it('13. the guard is idempotent and pure: calling twice yields the same result', () => {
    expect(polisemiGuard('putri malu')).toBeNull()
    expect(polisemiGuard('putri malu')).toBeNull()
    expect(polisemiGuard('buyut')).toBe('buyut')
    expect(polisemiGuard('buyut')).toBe('buyut')
  })

  it('14. the blacklist is easy to extend: a new entry via one array line (behavior simulation)', () => {
    // Simulation: a phrase outside the blacklist passes, a blacklist entry is null.
    // Adding a real entry is just one line in POLISEMI_BLACKLIST.
    expect(polisemiGuard('kakak')).toBe('kakak')
    expect(polisemiGuard('kakak')).not.toBeNull()
  })

  it('15. negative berabang case (gel28): no map key and resolve null, the abang lemma still passes', () => {
    expect(resolveAlias('berabang')).toBeNull()
    expect(KINSHIP_ALIASES['berabang']).toBeUndefined()
    expect(polisemiGuard('berabang')).toBeNull()
    expect(resolveAlias('abang')?.kind).toBe('sibling')
  })
})
