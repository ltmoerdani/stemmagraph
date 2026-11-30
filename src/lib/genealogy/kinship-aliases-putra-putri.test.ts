import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, KINSHIP_ALIASES_REGIONAL, aliasKinds, resolveAlias } from './kinship-aliases'

/**
 * Guard test key putra putri (v253xlii, test-only).
 * Two sources SOURCES verified: KBBI III mirror kbbi.web.id/putra
 * and kbbi.web.id/putri accessed 14 Oct 2026 HTTP 200 (one lemma per lemma,
 * no numbered homograph, without label regional) plus Wiktionary ID block
 * Indonesian (putra revid 1361443, putri revid 1461278, converges
 * KBBI, reference R:KBBI Daring, rfv flag imported recorded honestly).
 * Kind child pattern anak ananda, without a region (national standard).
 * guard POLYSEMY not mapped: special sense man putra (juara
 * putra, lomba lari 100 m putra), special sense woman putri (lompat
 * high putri, category putri), idiom putri malu Mimosa pudica and
 * putri boyongan, derivative berputra berputri. Variant spelling putera
 * puteri not created as a key (precedent man.tu), recorded honestly in the note.
 * Live entry exists in kinship-aliases.ts child cluster near anak, ananda,
 * alphabetical order internal map: putra before putri.
 */
describe('kinship-aliases putra putri (v253xlii)', () => {
  it('1. entry putra live: kind child, without a qualifier, without a region, without register', () => {
    const e = KINSHIP_ALIASES['putra']
    expect(e).toBeDefined()
    expect(e.kind).toBe('child')
    expect(e.depth).toBeUndefined()
    expect(e.qualifier).toBeUndefined()
    expect(e.region).toBeUndefined()
    expect(e.register).toBeUndefined()
  })

  it('2. entry putri live: kind child, without a qualifier, without a region, without register', () => {
    const e = KINSHIP_ALIASES['putri']
    expect(e).toBeDefined()
    expect(e.kind).toBe('child')
    expect(e.depth).toBeUndefined()
    expect(e.qualifier).toBeUndefined()
    expect(e.region).toBeUndefined()
    expect(e.register).toBeUndefined()
  })

  it('3. resolveAlias putra putri to child bidirectional, normalization capitalization and space still matches', () => {
    expect(resolveAlias('putra')?.kind).toBe('child')
    expect(resolveAlias('putri')?.kind).toBe('child')
    expect(resolveAlias('putra')?.kind).not.toBe('parent')
    expect(resolveAlias('putri')?.kind).not.toBe('sibling')
    expect(resolveAlias('PUTRA')?.kind).toBe('child')
    expect(resolveAlias('  Putri  ')?.kind).toBe('child')
  })

  it('4. note putra contains relation sense, source ganda, and revid 1361443', () => {
    const note = KINSHIP_ALIASES['putra'].note ?? ''
    expect(note).toContain('anak kandung laki-laki')
    expect(note).toContain('anak laki-laki')
    expect(note).toContain('kbbi.web.id/putra')
    expect(note).toContain('akses 14 Okt 2026')
    expect(note).toContain('1361443')
    expect(note).toContain('konvergen KBBI')
  })

  it('5. note putri contains relation sense, source ganda, and revid 1461278', () => {
    const note = KINSHIP_ALIASES['putri'].note ?? ''
    expect(note).toContain('anak perempuan')
    expect(note).toContain('anak kandung wanita')
    expect(note).toContain('kbbi.web.id/putri')
    expect(note).toContain('akses 14 Okt 2026')
    expect(note).toContain('1461278')
    expect(note).toContain('konvergen KBBI')
  })

  it('6. guard polysemy special sense putra: juara putra and lomba lari 100 m putra not a key', () => {
    const note = KINSHIP_ALIASES['putra'].note ?? ''
    expect(note).toContain('juara putra')
    expect(note).toContain('lomba lari 100 m putra')
    expect(KINSHIP_ALIASES['juara putra']).toBeUndefined()
    expect(resolveAlias('juara putra')).toBeNull()
    expect(resolveAlias('lomba lari 100 m putra')).toBeNull()
  })

  it('7. guard polysemy special sense putri: lompat high putri and category putri not a key', () => {
    const note = KINSHIP_ALIASES['putri'].note ?? ''
    expect(note).toContain('lompat tinggi putri')
    expect(note).toContain('kategori putri')
    expect(KINSHIP_ALIASES['lompat tinggi putri']).toBeUndefined()
    expect(resolveAlias('lompat tinggi putri')).toBeNull()
    expect(resolveAlias('kategori putri')).toBeNull()
  })

  it('8. guard idiom putri malu putri boyongan and derivative berputra berputri no key', () => {
    const note = KINSHIP_ALIASES['putri'].note ?? ''
    expect(note).toContain('putri malu')
    expect(note).toContain('putri boyongan')
    expect(note).toContain('Mimosa pudica')
    expect(resolveAlias('putri malu')).toBeNull()
    expect(resolveAlias('putri boyongan')).toBeNull()
    expect(KINSHIP_ALIASES['berputra']).toBeUndefined()
    expect(KINSHIP_ALIASES['berputri']).toBeUndefined()
    expect(resolveAlias('berputra')).toBeNull()
    expect(resolveAlias('berputri')).toBeNull()
  })

  it('9. variant spelling putera puteri does not become a key, recorded honestly in the note precedent man.tu', () => {
    expect(KINSHIP_ALIASES['putera']).toBeUndefined()
    expect(KINSHIP_ALIASES['puteri']).toBeUndefined()
    expect(resolveAlias('putera')).toBeNull()
    expect(resolveAlias('puteri')).toBeNull()
    expect(KINSHIP_ALIASES['putra'].note).toContain('putera')
    expect(KINSHIP_ALIASES['putri'].note).toContain('puteri')
    expect(KINSHIP_ALIASES['putra'].note).toContain('man.tu')
  })

  it('10. phrase compounds anak putra and anak putri are not a single key in the alias map', () => {
    expect(KINSHIP_ALIASES['anak putra']).toBeUndefined()
    expect(KINSHIP_ALIASES['anak putri']).toBeUndefined()
    expect(resolveAlias('anak putra')).toBeNull()
    expect(resolveAlias('anak putri')).toBeNull()
  })

  it('11. regression child cluster: anak and ananda remain old entries intact without change', () => {
    expect(KINSHIP_ALIASES['anak']).toEqual({ kind: 'child' })
    expect(KINSHIP_ALIASES['ananda'].kind).toBe('child')
    expect(resolveAlias('anak')?.kind).toBe('child')
    expect(resolveAlias('ananda')?.kind).toBe('child')
    const childKeys = Object.keys(KINSHIP_ALIASES).filter((k) => KINSHIP_ALIASES[k]?.kind === 'child')
    expect(childKeys.sort()).toEqual(['anak', 'anak angkat', 'anak asuh', 'anak susuan', 'ananda', 'putra', 'putri'])
  })

  it('12. alphabetical order child cluster: putra then putri, in between ananda and cucu', () => {
    const all = Object.keys(KINSHIP_ALIASES)
    expect(all.indexOf('putra')).toBeGreaterThanOrEqual(0)
    expect(all.indexOf('putra')).toBeLessThan(all.indexOf('putri'))
    expect(all.indexOf('ananda')).toBeLessThan(all.indexOf('putra'))
    expect(all.indexOf('putri')).toBeLessThan(all.indexOf('cucu'))
  })

  it('13. guard bump total key (129 becomes 131 when gel26, now 136 after gel32) and non-diffusion regional: no putra putri in the regional map', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
    for (const region of Object.keys(KINSHIP_ALIASES_REGIONAL)) {
      expect(KINSHIP_ALIASES_REGIONAL[region]['putra']).toBeUndefined()
      expect(KINSHIP_ALIASES_REGIONAL[region]['putri']).toBeUndefined()
    }
  })

  it('14. note refers contract standing v253xlii', () => {
    expect(KINSHIP_ALIASES['putra'].note).toContain('drafts/kontrak-stg-v253xlii-putra-putri-2026-10-14.md')
    expect(KINSHIP_ALIASES['putri'].note).toContain('drafts/kontrak-stg-v253xlii-putra-putri-2026-10-14.md')
  })
})
