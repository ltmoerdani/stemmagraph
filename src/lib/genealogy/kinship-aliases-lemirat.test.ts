import { describe, expect, it } from 'vitest'
import { resolveAlias } from './kinship-aliases'
import { expectNoteContains, regionalNote } from './__tests__/alias-entry'

describe('kinship-aliases lemirat Karo (v202-i, kind marriage, dual-source across era)', () => {
  it('1. resolveAlias lemirat region Karo return kind marriage', () => {
    const r = resolveAlias('lemirat', 'Karo')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('pernikahan')
  })

  it('2. resolveAlias lemirat region Karo depth 1', () => {
    expect(resolveAlias('lemirat', 'Karo')?.depth).toBe(1)
  })

  it('3. resolveAlias lemirat region Karo region Karo', () => {
    expect(resolveAlias('lemirat', 'Karo')?.region).toBe('Karo')
  })

  it('4. homonym: LEMIRAT uppercase equal to lemirat (normalization lowercase)', () => {
    expect(resolveAlias('LEMIRAT', 'Karo')).toEqual(resolveAlias('lemirat', 'Karo'))
    expect(resolveAlias('LEMIRAT', 'Karo')).not.toBeNull()
  })

  it('5. resolveAlias lemirat without a region returns null: lemirat exists only in the regional map for Karo', () => {
    expect(resolveAlias('lemirat')).toBeNull()
  })

  it('6. resolveAlias lemirat region Toba returns null', () => {
    expect(resolveAlias('lemirat', 'Toba')).toBeNull()
  })

  it('7. note contains trace source 1: van der Tuuk 1861 gloss levirat complete without bayar ulang', () => {
    expectNoteContains('Karo', 'lemirat', ['van der Tuuk 1861', 'notes/475', 'tanpa bayar ulang'])
  })

  it('8. note contains trace source 2: Joustra 1926 monografi custom p. 32', () => {
    expectNoteContains('Karo', 'lemirat', ['Joustra 1926', 'notes/476'])
  })

  it('9. note mentions TWO SOURCES across era', () => {
    expectNoteContains('Karo', 'lemirat', ['DUA SUMBER lintas era'])
  })

  it('10. note does not contain an em dash character or a two-minus-sign substitute', () => {
    const note = regionalNote('Karo', 'lemirat')
    expect(note.includes('\u2014')).toBe(false)
    expect(note.includes('--')).toBe(false)
  })

  it('11. negative lock: term afinitas other (suhut bao kula kalin) remains unregistered', () => {
    expect(resolveAlias('suhut')).toBeNull()
    expect(resolveAlias('bao')).toBeNull()
    expect(resolveAlias('kula')).toBeNull()
    expect(resolveAlias('kalin')).toBeNull()
  })

  it('12. kind marriage is a legal member of the KinshipKind union and the id/en label is registered (v201-i, living)', async () => {
    const labels = await import('./kinship-labels')
    // KINSHIP_LABELS bertipe Record<KinshipKind,...>: indexing with literal
    // 'marriage' fails compilation (tsc gate) if the union does not contain it.
    expect(Object.keys(labels.KINSHIP_LABELS)).toContain('pernikahan')
    expect(labels.KINSHIP_LABELS['pernikahan'].id.length).toBeGreaterThan(0)
    expect(labels.KINSHIP_LABELS['pernikahan'].en.length).toBeGreaterThan(0)
  })
})
