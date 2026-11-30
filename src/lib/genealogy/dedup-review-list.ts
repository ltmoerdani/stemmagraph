/**
 * Duplicate candidate zoning for the review page.
 * Pure module: no external imports other than types from ./dedup-detect.
 *
 * Zones:
 * - STRONG: score >= 80 (candidate safe to merge directly)
 * - REVIEW: score 60 to 79 (needs a reviewer decision)
 * - Below 60: ignored
 */

import type { DedupCandidate } from "./dedup-detect";

export type { DedupCandidate };

export const STRONG_THRESHOLD = 80;
export const REVIEW_MIN_SCORE = 60;

export interface DedupReviewList {
  strong: DedupCandidate[];
  review: DedupCandidate[];
}

export type ReviewerDecision = "ACCEPT" | "REJECT" | "SKIP";

export interface ReviewerDecisionRecord {
  pairId: string;
  decision: ReviewerDecision;
}

const VALID_DECISIONS: readonly ReviewerDecision[] = ["ACCEPT", "REJECT", "SKIP"];

/**
 * Split candidates into the strong and review zones.
 * Order within each zone follows input order (stable, deterministic).
 */
export function buildDedupReviewList(candidates: DedupCandidate[]): DedupReviewList {
  const strong: DedupCandidate[] = [];
  const review: DedupCandidate[] = [];

  for (const candidate of candidates) {
    if (candidate.score >= STRONG_THRESHOLD) {
      strong.push(candidate);
    } else if (candidate.score >= REVIEW_MIN_SCORE) {
      review.push(candidate);
    }
    // Below 60 is ignored.
  }

  return { strong, review };
}

/**
 * Record a reviewer decision on one duplicate pair.
 * Pure: returns the decision record, no side effects.
 * ACCEPT means merge, REJECT means not a duplicate, SKIP means defer.
 */
export function applyReviewerDecision(
  pairId: string,
  decision: ReviewerDecision,
): ReviewerDecisionRecord {
  if (!VALID_DECISIONS.includes(decision)) {
    throw new Error(`reviewer decision is not valid: ${String(decision)}`);
  }
  return { pairId, decision };
}

/**
 * Review queue summary, no side effects.
 */
export function reviewQueueSummary(list: DedupReviewList): {
  strongCount: number;
  reviewCount: number;
  total: number;
} {
  const strongCount = list.strong.length;
  const reviewCount = list.review.length;
  return { strongCount, reviewCount, total: strongCount + reviewCount };
}
