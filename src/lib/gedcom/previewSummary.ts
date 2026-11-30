/**
 * v417 phase 1: mapping the dry-run pipeline result into the GEDCOM preview
 * response summary.
 *
 * A single pure function so the numbers in the JSON body have one source of truth
 * and can be unit tested without a server. No side effects.
 *
 * PURE module: no DB, no server, no filesystem.
 */
import type { MergePlan, MergePlanEntry } from './importMergePlan';

export interface PreviewSummary {
  /** Number of merge plan entries (INDI + FAM that can be assessed). */
  total: number;
  new: number;
  matchCandidate: number;
  skipped: number;
  /** Number of lines rejected by import-gate. */
  gateRejectCount: number;
  /** Import plan members suggested as living. */
  livingAffected: number;
}

function countByStatus(
  entries: MergePlanEntry[],
): { new: number; matchCandidate: number; skipped: number } {
  let newCount = 0;
  let matchCount = 0;
  let skippedCount = 0;
  for (const entry of entries) {
    if (entry.status === 'NEW') newCount += 1;
    else if (entry.status === 'MATCH_CANDIDATE') matchCount += 1;
    else skippedCount += 1;
  }
  return { new: newCount, matchCandidate: matchCount, skipped: skippedCount };
}

export function buildPreviewSummary(
  mergePlan: MergePlan,
  gateRejectCount: number,
  livingAffected: number,
): PreviewSummary {
  const counts = countByStatus(mergePlan.entries);
  return {
    total: mergePlan.entries.length,
    new: counts.new,
    matchCandidate: counts.matchCandidate,
    skipped: counts.skipped,
    gateRejectCount,
    livingAffected,
  };
}
