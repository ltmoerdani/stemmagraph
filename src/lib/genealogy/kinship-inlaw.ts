/**
 * Marriage-phase (in-law) lexicon, GOAL v179iii phase i PURE ONLY.
 *
 * GEDCOM 7 pattern: semantics are stored as a relation basis plus a marriage
 * modifier, and language labels are derived at render time per locale. No
 * whole-label storage, and no touching of the existing 13 KinshipKind kinds.
 *
 * Double modifier (two sides): besan and bisan do NOT become a new enum,
 * they are derived from the pair of modifiers facing each other.
 * KBBI meaning: besan (bisan) is the relation between two sets of parents
 * because their children marry; menantu is the child's husband or wife.
 */

/** Relation basis that can carry a marriage-phase modifier. */
export type InlawBasis = 'self' | 'sibling' | 'parent' | 'child'

/** Marriage-phase modifier on top of a relation basis. */
export type InlawModifier = 'none' | 'spouse' | 'spouseParent' | 'childSpouse'

/** Basis-plus-modifier combination as the in-law relation identity. */
export interface InlawRelation {
  basis: InlawBasis
  modifier: InlawModifier
}

/** Applied modifier (not none). */
export function hasInlawModifier(modifier: InlawModifier): boolean {
  return modifier !== 'none'
}

/**
 * Homonym guard: 'mertua' is a single standard word, not a compound.
 * A compound label is only valid when a double modifier is explicitly
 * allowed by the caller (two-sided pair).
 */
export function isComposedInlawLabel(relation: InlawRelation): boolean {
  if (relation.modifier === 'none') return false
  if (relation.basis === 'self' && relation.modifier === 'spouse') return false
  return true
}

/**
 * Two-sided pair: from the opposite perspective, besan and bisan
 * are derived from the double modifier without a fifth enum.
 */
export function inlawCounterpart(relation: InlawRelation): InlawRelation {
  switch (relation.modifier) {
    case 'spouseParent':
      return { basis: 'child', modifier: 'childSpouse' }
    case 'childSpouse':
      return { basis: 'parent', modifier: 'spouseParent' }
    case 'spouse':
      return { basis: 'sibling', modifier: 'spouse' }
    case 'none':
    default:
      return { basis: relation.basis, modifier: 'none' }
  }
}

/**
 * Standard Indonesian labels, KBBI phonemes: mertua, menantu, ipar, besan, bisan.
 * Regional terms ONLY through the phrase path (GEDCOM 7 pattern), not a new enum.
 * Full labels via inlawLabels() below.
 */

/**
 * Per-locale label with an id fallback when the locale is unknown.
 * Style anchor: kinship-labels.ts (KINSHIP_LABELS).
 */
export function inlawLabel(
  relation: InlawRelation,
  locale: 'id' | 'en' | string,
): string {
  const key: 'id' | 'en' = locale === 'en' ? 'en' : 'id'
  return inlawLabels(relation)[key]
}

/** Full label table of the 13 contract combinations (4 bases x valid modifiers). */
export function inlawLabels(
  relation: InlawRelation,
): Record<'id' | 'en', string> {
  const { basis, modifier } = relation
  switch (`${basis}:${modifier}`) {
    case 'self:none':
      return { id: 'anda', en: 'you' }
    case 'sibling:none':
      return { id: 'saudara', en: 'sibling' }
    case 'parent:none':
      return { id: 'orang tua', en: 'parent' }
    case 'child:none':
      return { id: 'anak', en: 'child' }
    case 'self:spouse':
      return { id: 'pasangan', en: 'spouse' }
    case 'sibling:spouse':
      // ipar: the spouse's sibling.
      return { id: 'ipar', en: "spouse's sibling" }
    case 'parent:spouse':
      return { id: 'orang tua tiri', en: 'stepparent' }
    case 'child:spouse':
      // menantu: the child's husband or wife.
      return { id: 'menantu', en: "child's spouse" }
    case 'parent:spouseParent':
      // bisan (variant of besan): relation between two sets of parents
      // because their children marry (KBBI besan sense 2), a two-sided double combination.
      return { id: 'bisan', en: "child's parent-in-law" }
    case 'child:childSpouse':
      // besan seen from the other family: our partner becomes a
      // child-in-law to our child's partner's family (two sets of parents).
      return { id: 'besan', en: "child married to their child" }
    case 'self:spouseParent':
      // mertua: the spouse's parent.
      return { id: 'mertua', en: "spouse's parent" }
    case 'self:childSpouse':
      // menantu: the child's husband or wife (KBBI menantu), not besan.
      return { id: 'menantu', en: "child's spouse" }
    default:
      return { id: 'relasi fase pernikahan', en: 'in-law relation' }
  }
}

/**
 * Regional phrase path: when the phrase is not a standard label, return the
 * original phrase as a display modifier without a new enum (GEDCOM 7
 * PHRASE pattern). The UI consumer decides how to present it.
 */
export function inlawPhraseOverride(
  relation: InlawRelation,
  phrase: string,
): string {
  const standard = inlawLabels(relation).id
  return phrase === standard ? standard : `${phrase} (istilah regional)`
}
