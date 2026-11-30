import { describe, expect, it } from 'vitest'
import {
  INLAW_STANDARD_LABELS,
  inlawDisplayForPhrase,
} from './kinship-inlaw-display'
import { aliasDisplay } from './kinship-alias-note'

describe('INLAW_STANDARD_LABELS (v180-i)', () => {
  it('holds 7 standard labels: pasangan, ipar, orang tua tiri, menantu, bisan, mertua, besan', () => {
    expect(INLAW_STANDARD_LABELS).toEqual([
      'pasangan',
      'ipar',
      'orang tua tiri',
      'menantu',
      'bisan',
      'mertua',
      'besan',
    ])
  })
})

describe('inlawDisplayForPhrase (v180-i)', () => {
  it('case 1: every standard label is recognized, label equals the phrase, region and register null', () => {
    for (const label of INLAW_STANDARD_LABELS) {
      const hasil = inlawDisplayForPhrase(label)
      expect(hasil).not.toBeNull()
      expect(hasil?.label).toBe(label)
      expect(hasil?.region).toBeNull()
      expect(hasil?.register).toBeNull()
      expect(hasil?.note).not.toBeNull()
    }
  })

  it('case 2: trim and case-insensitive for id labels', () => {
    expect(inlawDisplayForPhrase('  MERTUA  ')?.label).toBe('mertua')
    expect(inlawDisplayForPhrase('\tMenantu\n')?.label).toBe('menantu')
    expect(inlawDisplayForPhrase('Besan')?.label).toBe('besan')
    expect(inlawDisplayForPhrase('Ipar')?.label).toBe('ipar')
  })

  it('case 3: a phrase that is not a standard label returns null', () => {
    expect(inlawDisplayForPhrase('bukan label')).toBeNull()
    expect(inlawDisplayForPhrase('mertua saya')).toBeNull()
    expect(inlawDisplayForPhrase('')).toBeNull()
    expect(inlawDisplayForPhrase('   ')).toBeNull()
  })

  it('case 4: a regional alias phrase stays on the aliasDisplay path, not the inlaw path', () => {
    // The regional alias recognizes aki; the inlaw path must be null for that phrase.
    expect(inlawDisplayForPhrase('aki')).toBeNull()
    const dariAlias = aliasDisplay('aki')
    expect(dariAlias).not.toBeNull()
    expect(dariAlias?.label).toBe('kakek nenek')
    // UI consumer: aliasDisplay is called first, inlaw only when the alias is null.
    const jalurUi = aliasDisplay('aki') ?? inlawDisplayForPhrase('aki')
    expect(jalurUi?.label).toBe('kakek nenek')
  })

  it('case 5: the general note mentions the marriage-phase term', () => {
    expect(inlawDisplayForPhrase('pasangan')?.note).toBe('marriage term')
    expect(inlawDisplayForPhrase('ipar')?.note).toBe('marriage term')
    expect(inlawDisplayForPhrase('orang tua tiri')?.note).toBe(
      'marriage term',
    )
  })

  it('case 6: the besan note mentions the two-sets-of-parents relation', () => {
    const hasil = inlawDisplayForPhrase('besan')
    expect(hasil?.note).toContain('marriage term')
    expect(hasil?.note).toContain('two sets of parents')
    expect(hasil?.note).toContain('their children')
  })

  it('case 7: the bisan note mentions the two-sets-of-parents relation', () => {
    const hasil = inlawDisplayForPhrase('bisan')
    expect(hasil?.note).toContain('marriage term')
    expect(hasil?.note).toContain('two sets of parents')
    expect(hasil?.note).toContain('their children')
  })

  it('case 8: the mertua and menantu notes are not two-sided notes', () => {
    expect(inlawDisplayForPhrase('mertua')?.note).toBe('marriage term')
    expect(inlawDisplayForPhrase('menantu')?.note).toBe('marriage term')
  })

  it('case 9: locale en falls back to the en label from inlawLabel', () => {
    expect(inlawDisplayForPhrase('mertua', 'en')?.label).toBe("spouse's parent")
    expect(inlawDisplayForPhrase('menantu', 'en')?.label).toBe("child's spouse")
    expect(inlawDisplayForPhrase('ipar', 'en')?.label).toBe("spouse's sibling")
    expect(inlawDisplayForPhrase('pasangan', 'en')?.label).toBe('spouse')
    expect(inlawDisplayForPhrase('besan', 'en')?.label).toBe(
      'child married to their child',
    )
    expect(inlawDisplayForPhrase('bisan', 'en')?.label).toBe(
      "child's parent-in-law",
    )
    expect(inlawDisplayForPhrase('orang tua tiri', 'en')?.label).toBe('stepparent')
  })

  it('case 10: locale en note uses English terms', () => {
    expect(inlawDisplayForPhrase('mertua', 'en')?.note).toBe('marriage term')
    expect(inlawDisplayForPhrase('besan', 'en')?.note).toBe(
      'marriage term: relation between two sets of parents through their children',
    )
  })

  it('case 11: an unknown locale falls back to id', () => {
    expect(inlawDisplayForPhrase('mertua', 'fr' as 'id' | 'en')?.label).toBe('mertua')
    expect(inlawDisplayForPhrase('mertua', 'fr' as 'id' | 'en')?.note).toBe(
      'marriage term',
    )
  })

  it('case 12: compound homonyms are not accepted, only single-word or fixed-phrase standard labels', () => {
    expect(inlawDisplayForPhrase('mertua ipar')).toBeNull()
    expect(inlawDisplayForPhrase('besan bisan')).toBeNull()
    expect(inlawDisplayForPhrase('IPAR')).not.toBeNull()
  })

  it('case 13: the result structure is AliasDisplay-compatible', () => {
    const hasil = inlawDisplayForPhrase('menantu')
    expect(Object.keys(hasil ?? {}).sort()).toEqual([
      'label',
      'note',
      'region',
      'register',
    ])
  })
})
