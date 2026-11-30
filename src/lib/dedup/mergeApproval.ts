/**
 * Risk assessment for merging duplicate members, pure decision logic
 * (v392 Risky-Merge Approval Workflow, phase 1).
 *
 * This module does NOT touch the database and has NO dependencies: the
 * assessMergeRisk function takes counts produced by the merge planners
 * (planRelationshipRewire, planEventReassign in mergeMembers.ts) as plain
 * numbers plus one generation-connection indicator, then decides whether the
 * merge may run immediately or must wait for owner/editor approval
 * (NEEDS_APPROVAL).
 *
 * Thresholds (any one is enough for NEEDS_APPROVAL):
 * - rewired relationships >= MERGE_APPROVAL_REWIRE_THRESHOLD;
 * - internal relationships deleted >= MERGE_APPROVAL_DELETE_THRESHOLD;
 * - facts moved >= MERGE_APPROVAL_FACTS_THRESHOLD;
 * - primary and duplicate are both connected to the generation graph
 *   (merging two living branches of a family).
 *
 * Deterministic: the reasons order always follows the constant order
 * (rewire, delete, facts, generation), with no influence from time or randomness.
 */

/** Rewire limit: from this count on the merge is considered risky. */
export const MERGE_APPROVAL_REWIRE_THRESHOLD = 4;

/** Deleted-internal-relationship limit: even one is already risky. */
export const MERGE_APPROVAL_DELETE_THRESHOLD = 1;

/** Moved-facts limit: from this count on the merge is considered risky. */
export const MERGE_APPROVAL_FACTS_THRESHOLD = 6;

/** Reason code for why the merge is queued for approval. */
export type MergeRiskReasonCode =
  | 'RELATION_REWIRE'
  | 'RELATION_DELETE'
  | 'FACTS_MOVED'
  | 'GENERATION_BOTH_CONNECTED';

/** One risky reason: code + triggering number (for audit and UI). */
export interface MergeRiskReason {
  code: MergeRiskReasonCode;
  /** Measured value from the plan that triggered this reason. */
  actual: number;
  /** Threshold that was violated (1 for boolean indicators). */
  threshold: number;
}

export interface AssessMergeRiskInput {
  /** Number of relationships to rewire (planRelationshipRewire.rewire). */
  rewireCount: number;
  /** Number of internal relationships deleted (planRelationshipRewire.delete). */
  deleteCount: number;
  /** Number of facts moved (planEventReassign + duplicate lifeEvent). */
  movedFactCount: number;
  /** True when BOTH the primary and the duplicate are connected to the generation graph. */
  bothGenerationsConnected: boolean;
}

export interface MergeRiskAssessment {
  /** True = the merge is NOT executed and must go through owner/editor approval. */
  needsApproval: boolean;
  /** Decision code; NEEDS_APPROVAL is the only risky value. */
  risk: 'NEEDS_APPROVAL' | 'LOW';
  /** Deterministically ordered reason list (threshold constant order). */
  reasons: MergeRiskReason[];
  /** The plan counts that were assessed, kept for audit. */
  stats: {
    rewireCount: number;
    deleteCount: number;
    movedFactCount: number;
    bothGenerationsConnected: boolean;
  };
}

/**
 * Assess a merge from the plan counts. No I/O, no Date, no Math.random:
 * the same input always produces the same output.
 */
export function assessMergeRisk(input: AssessMergeRiskInput): MergeRiskAssessment {
  const reasons: MergeRiskReason[] = [];
  if (input.rewireCount >= MERGE_APPROVAL_REWIRE_THRESHOLD) {
    reasons.push({
      code: 'RELATION_REWIRE',
      actual: input.rewireCount,
      threshold: MERGE_APPROVAL_REWIRE_THRESHOLD,
    });
  }
  if (input.deleteCount >= MERGE_APPROVAL_DELETE_THRESHOLD) {
    reasons.push({
      code: 'RELATION_DELETE',
      actual: input.deleteCount,
      threshold: MERGE_APPROVAL_DELETE_THRESHOLD,
    });
  }
  if (input.movedFactCount >= MERGE_APPROVAL_FACTS_THRESHOLD) {
    reasons.push({
      code: 'FACTS_MOVED',
      actual: input.movedFactCount,
      threshold: MERGE_APPROVAL_FACTS_THRESHOLD,
    });
  }
  if (input.bothGenerationsConnected) {
    reasons.push({ code: 'GENERATION_BOTH_CONNECTED', actual: 1, threshold: 1 });
  }
  const needsApproval = reasons.length > 0;
  return {
    needsApproval,
    risk: needsApproval ? 'NEEDS_APPROVAL' : 'LOW',
    reasons,
    stats: {
      rewireCount: input.rewireCount,
      deleteCount: input.deleteCount,
      movedFactCount: input.movedFactCount,
      bothGenerationsConnected: input.bothGenerationsConnected,
    },
  };
}

/**
 * Generation-connection indicator: true when the member appears in at least one
 * parent-child relationship of the tree (they are someone's parent or child).
 * Not a depth measure; enough to mark that the member lives inside the
 * generation graph rather than being a detached entry.
 */
export function isGenerationConnected(memberId: string, rels: MergeApprovalRelRow[]): boolean {
  return rels.some(
    (r) =>
      (r.type === 'parent' || r.type === 'child') &&
      (r.memberId === memberId || r.relatedId === memberId),
  );
}

/** Minimal relationship row shape for the generation-connection indicator. */
export interface MergeApprovalRelRow {
  id: string;
  memberId: string;
  relatedId: string;
  type: string;
}
