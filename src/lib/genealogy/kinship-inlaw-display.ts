/**
 * In-law display labels for standard phrases, GOAL v180-i phase ii (UI consumer).
 *
 * Bridge between the pure kinship-inlaw.ts lexicon and the AliasDisplay
 * display contract (kinship-alias-note.ts). Pure module: no i18n, store, or
 * react imports. Call order in the UI consumer: aliasDisplay first, then
 * inlawDisplayForPhrase when the alias is null, so regional alias phrases
 * still go through the alias path and standard in-law labels go through this one.
 */
import { inlawLabel, inlawLabels, type InlawRelation } from './kinship-inlaw'
import type { AliasDisplay } from './kinship-alias-note'

/** Meaningful combinations of standard in-law labels together with their source relation. */
const INLAW_PHRASE_RELATIONS: ReadonlyArray<{
  readonly labelId: string
  readonly relation: InlawRelation
}> = [
  { labelId: 'pasangan', relation: { basis: 'self', modifier: 'spouse' } },
  { labelId: 'ipar', relation: { basis: 'sibling', modifier: 'spouse' } },
  { labelId: 'orang tua tiri', relation: { basis: 'parent', modifier: 'spouse' } },
  // menantu: son-in-law or daughter-in-law (KBBI), anchored on self:childSpouse.
  { labelId: 'menantu', relation: { basis: 'self', modifier: 'childSpouse' } },
  { labelId: 'bisan', relation: { basis: 'parent', modifier: 'spouseParent' } },
  { labelId: 'mertua', relation: { basis: 'self', modifier: 'spouseParent' } },
  { labelId: 'besan', relation: { basis: 'child', modifier: 'childSpouse' } },
]

/**
 * Standard id label list derived from inlawLabels: pasangan, ipar, orang tua
 * tiri, menantu, bisan, mertua, besan. Order follows the table above.
 */
export const INLAW_STANDARD_LABELS: readonly string[] = INLAW_PHRASE_RELATIONS.map(
  (entry) => inlawLabels(entry.relation).id,
)

/** Whether the relation touches two sets of parents (besan/bisan, double modifier). */
function isTwoSidedParents(relation: InlawRelation): boolean {
  return (
    (relation.basis === 'parent' && relation.modifier === 'spouseParent') ||
    (relation.basis === 'child' && relation.modifier === 'childSpouse')
  )
}

/** Display note; besan/bisan name the two-sets-of-parents relation. */
function inlawDisplayNote(relation: InlawRelation): string {
  if (isTwoSidedParents(relation)) {
    return 'marriage term: relation between two sets of parents through their children'
  }
  return 'marriage term'
}

/**
 * Map an in-law standard label phrase to an AliasDisplay-compatible structure.
 * Trim and case-insensitive matching for id labels; other phrases
 * (including regional aliases) return null.
 */
export function inlawDisplayForPhrase(
  phrase: string,
  locale: 'id' | 'en' = 'id',
): AliasDisplay | null {
  const normalized = phrase.trim().toLowerCase()
  const entry = INLAW_PHRASE_RELATIONS.find((e) => e.labelId === normalized)
  if (entry === undefined) return null
  return {
    label: inlawLabel(entry.relation, locale),
    note: inlawDisplayNote(entry.relation),
    region: null,
    register: null,
  }
}
