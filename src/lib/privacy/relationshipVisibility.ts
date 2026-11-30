/**
 * Relationship-based privacy phase 1 (v412): filter the structural
 * relationship list based on the per-member visibility decision.
 *
 * A PURE module: no imports, no I/O, no clock, no dependencies. The output
 * order follows the input order so two calls with the same input produce the
 * same output (deterministic).
 *
 * The decision source is applyMemberVisibility (v261-i): null means hidden, a
 * name-only object means name-only, an input object returned intact means full.
 * The map this module accepts carries the final normalized decision in the
 * full / name-only / hidden dictionary.
 *
 * Phase 1 core rule: a relationship is dropped when EITHER end is hidden for
 * that viewer. A name-only end still passes because the member identity may
 * still be known; what is protected is the existence of a hidden member, so
 * the existence of its relationship edges is hidden too.
 *
 * Fail-closed decision: a relationship end that is not listed in the map
 * (member missing from the source, orphan data, a value outside the
 * dictionary) is treated as hidden. Consistent with the safe default of the
 * v260-i and v261-i modules: anything doubtful is protected.
 *
 * Product direction: VISION-stemmagraph 0.8, consent and living-person
 * privacy, pillar 6 first-class privacy, principle 4 private by default.
 */

/** Per-member visibility decision dictionary, one-to-one with v260-i. */
export type MemberVisibilityDecision = 'full' | 'name-only' | 'hidden';

/** Minimum relationship shape the filter needs (just the two ends). */
export interface StructuralRelationship {
  memberId: string;
  relatedId: string;
}

export interface FilterRelationshipsInput<R extends StructuralRelationship> {
  /** Map of memberId to the visibility decision for the viewer being served. */
  visibilityByMemberId: Record<string, MemberVisibilityDecision>;
  /** The tree's structural relationship list, free order and preserved. */
  relationships: R[];
}

/**
 * Filter relationships: keep only relationships whose two ends are visible to
 * the viewer. A hidden end drops the relationship; an end absent from the map
 * drops it too (fail closed). The output preserves the input order and element
 * references, with no duplication and no shape change.
 */
export function filterRelationshipsForViewer<
  R extends StructuralRelationship,
>(input: FilterRelationshipsInput<R>): R[] {
  const kept: R[] = [];
  for (const rel of input.relationships) {
    const start = input.visibilityByMemberId[rel.memberId];
    const end = input.visibilityByMemberId[rel.relatedId];
    if (start !== 'full' && start !== 'name-only') continue;
    if (end !== 'full' && end !== 'name-only') continue;
    kept.push(rel);
  }
  return kept;
}
