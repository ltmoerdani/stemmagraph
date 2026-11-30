import { describe, expect, it } from 'vitest'
import {
  hasInlawModifier,
  inlawCounterpart,
  inlawLabel,
  inlawLabels,
  inlawPhraseOverride,
  isComposedInlawLabel,
  type InlawRelation,
} from './kinship-inlaw'

const rel = (basis: InlawRelation['basis'], modifier: InlawRelation['modifier']): InlawRelation => ({
  basis,
  modifier,
})

describe('kinship-inlaw (GOAL v179-iii phase i, pure only)', () => {
  it('a spouse modifier on the self basis yields pasangan', () => {
    expect(inlawLabels(rel('self', 'spouse')).id).toBe('pasangan')
  })

  it('mertua from spouseParent (a self combination)', () => {
    expect(inlawLabels(rel('self', 'spouseParent')).id).toBe('mertua')
  })

  it('menantu from child plus spouse', () => {
    expect(inlawLabels(rel('child', 'spouse')).id).toBe('menantu')
  })

  it('ipar from the sibling basis plus the spouse modifier', () => {
    expect(inlawLabels(rel('sibling', 'spouse')).id).toBe('ipar')
  })

  it('menantu from childSpouse without a fifth enum (double combination)', () => {
    expect(inlawLabels(rel('self', 'childSpouse')).id).toBe('menantu')
  })

  it('bisan derives from the two-sided double combination parent spouseParent', () => {
    expect(inlawLabels(rel('parent', 'spouseParent')).id).toBe('bisan')
  })

  it('the counterpart of mertua is menantu, seen from child childSpouse', () => {
    expect(inlawCounterpart(rel('self', 'spouseParent'))).toEqual(rel('child', 'childSpouse'))
  })

  it('the counterpart of besan returns to mertua (two sides facing each other)', () => {
    expect(inlawCounterpart(rel('self', 'childSpouse'))).toEqual(rel('parent', 'spouseParent'))
  })

  it('an unknown locale falls back to id', () => {
    expect(inlawLabel(rel('self', 'spouseParent'), 'jv')).toBe('mertua')
  })

  it('locale en works normally', () => {
    expect(inlawLabel(rel('sibling', 'spouse'), 'en')).toBe("spouse's sibling")
  })

  it('the regional phrase path without a new enum', () => {
    expect(inlawPhraseOverride(rel('self', 'spouseParent'), 'mintho')).toBe(
      'mintho (istilah regional)',
    )
  })

  it('a phrase identical to the standard label gets no regional marker', () => {
    expect(inlawPhraseOverride(rel('self', 'spouseParent'), 'mertua')).toBe('mertua')
  })

  it('homonym guard: a compound label only for a double modifier or sibling', () => {
    expect(isComposedInlawLabel(rel('self', 'spouseParent'))).toBe(true)
    expect(isComposedInlawLabel(rel('sibling', 'none'))).toBe(false)
    expect(hasInlawModifier('none')).toBe(false)
    expect(hasInlawModifier('spouse')).toBe(true)
  })

  it('besan and bisan stay the two-sets-of-parents relation after the KBBI correction', () => {
    // KBBI besan sense 2: the family relation between two sets of parents because
    // their children marry; not a term for the child's spouse.
    expect(inlawLabels(rel('child', 'childSpouse')).id).toBe('besan')
    expect(inlawLabels(rel('parent', 'spouseParent')).id).toBe('bisan')
  })

  it('two-sided label correspondence: menantu here is bisan there', () => {
    expect(inlawLabels(inlawCounterpart(rel('self', 'childSpouse'))).id).toBe('bisan')
    expect(inlawLabels(inlawCounterpart(rel('parent', 'spouseParent'))).id).toBe('besan')
  })
})
