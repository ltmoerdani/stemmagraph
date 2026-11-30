/**
 * GOAL v419 phase 2 AC3: on-read normalization of partner relations.
 *
 * spouseIds is the source of truth for partner relations (AC1); the legacy
 * spouseId is still filled as the first spouseIds element for backward-compat (AC2).
 * Old data that stores only spouseId (pre multi-partner) remains readable:
 * on read, spouseIds is built from spouseId (on-read migration).
 *
 * The functions here are pure, no I/O, and idempotent: the normalization result
 * passes through normalization again without change.
 */

export interface SpouseFields {
  spouseIds?: string[];
  spouseId?: string;
}

/**
 * Derive the partner fields { spouseIds, spouseId } from a set of partner ids.
 * Input order is preserved (dedup via Set), the first element becomes the legacy
 * spouseId. Empty yields both fields undefined.
 */
export function deriveSpouseFields(ids: readonly (string | undefined)[]): SpouseFields {
  const cleaned = ids.filter((id): id is string => typeof id === 'string' && id.length > 0);
  const deduped = [...new Set(cleaned)];
  if (deduped.length === 0) return {};
  return { spouseIds: deduped, spouseId: deduped[0] };
}

interface SpouseCarrier {
  id: string;
  spouseId?: string;
  spouseIds?: string[];
}

/**
 * Normalize one family member so the AC2 invariant holds.
 *
 * Rules:
 * 1. Empty ids and self-loops (id = the member's own id) are dropped from spouseIds.
 * 2. Old data without spouseIds but with spouseId: spouseIds = [spouseId].
 * 3. The derived spouseId is always the first spouseIds element, including
 *    fixing corrupt data whose two fields are out of sync.
 * 4. Both fields empty: both undefined (not an empty array).
 *
 * Other fields are passed through as-is; a problem-free input comes out identical.
 */
export function normalizeSpouseIds<T extends SpouseCarrier>(member: T): T {
  const fromList = Array.isArray(member.spouseIds) ? member.spouseIds : [];
  const fromLegacy =
    !Array.isArray(member.spouseIds) && typeof member.spouseId === 'string'
      ? [member.spouseId]
      : [];
  const candidates = [...fromList, ...fromLegacy].filter(
    (id) => typeof id === 'string' && id.length > 0 && id !== member.id,
  );

  const { spouseIds, spouseId } = deriveSpouseFields(candidates);

  if (spouseIds === member.spouseIds && spouseId === member.spouseId) {
    return member;
  }
  return { ...member, spouseId, spouseIds };
}
