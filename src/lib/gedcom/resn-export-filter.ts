/**
 * RESN filter for GEDCOM export (STG v134-a).
 *
 * Pure module: no DB, prisma, or fs imports. Normalization and delegation
 * precedence ke event-resn.ts.
 *
 * Removing Data spec rule: CONFIDENTIAL values are dropped entirely so the
 * deletion chain holds and that data never reaches export output.
 * PRIVACY and LOCKED pass this phase to preserve round-trip fidelity.
 */
import {
  effectiveResn,
  normalizeResnLine,
} from './event-resn'

const BLOCKED_FOR_EXPORT: readonly string[] = ['CONFIDENTIAL']

/**
 * Filters a list of RESN values for export.
 *
 * - null/undefined/empty array yields an empty array.
 * - Each value is normalized via normalizeResnLine then flattened.
 * - CONFIDENTIAL is dropped entirely.
 * - Empty items from normalization are dropped.
 * - Dedupe keeps the first-appearance order, so it is idempotent:
 *   filterResnForExport(filterResnForExport(x)) === filterResnForExport(x).
 */
export function filterResnForExport(
  input: string[] | null | undefined,
): string[] {
  if (input == null || input.length === 0) return []

  const result: string[] = []
  for (const raw of input) {
    for (const level of normalizeResnLine(raw)) {
      if (BLOCKED_FOR_EXPORT.includes(level)) continue
      if (!result.includes(level)) result.push(level)
    }
  }
  return result
}

/**
 * Merges event RESN and record RESN for export.
 *
 * Precedence is delegated to effectiveResn: the event RESN wins over the record RESN.
 * The result then passes filterResnForExport. A null input yields an empty array.
 */
export function resolveExportResn(input: {
  resn?: string | null
  resnMulti?: string[] | null
} | null): string[] {
  if (input == null) return []
  const merged = effectiveResn(
    { resn: input.resn ?? null },
    { resn: input.resnMulti ?? null },
  )
  return filterResnForExport(merged)
}
