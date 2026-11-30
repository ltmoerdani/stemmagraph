/**
 * merge_person change-proposal payload builder (pure, no I/O).
 * GOAL v149-i STG merge proposal, pillar 3 dedup engine, gap 1.11 VISION.
 *
 * Pattern follows the FamilySearch merge analysis: one record is chosen as the
 * survivor, the duplicate record becomes the copy source. Per-pair constraint:
 * the merge result must have exactly one birth and no duplicate relationships,
 * so resourcePlan locks the copy direction from duplicate to survivor.
 *
 * The payload follows the change-proposal contract (src/lib/changes):
 * targetType 'member', free text only in reasonNote via validateReasonNote.
 * An optional reviewer decision trail is re-validated via
 * applyReviewerDecision so no decision outside ACCEPT/REJECT/SKIP slips in.
 */

import { validateReasonNote } from '../changes';
import { applyReviewerDecision, type ReviewerDecisionRecord } from './dedup-review-list';

/** Proposal type specific to merging two people. */
export const MERGE_PROPOSAL_TYPE = 'merge_person' as const;

/**
 * Resource constraint per merge pair.
 * source is always duplicate, target is always survivor: a one-way copy.
 */
export const MERGE_RESOURCE_CONSTRAINT = {
  BIRTH_SINGLE: 'KEEP_SINGLE_BIRTH',
  RELATIONSHIP_UNIQUE: 'MERGE_UNIQUE_RELATIONSHIPS',
} as const;

export interface MergeResourcePlanEntry {
  source: 'duplicate';
  target: 'survivor';
  constraint: (typeof MERGE_RESOURCE_CONSTRAINT)[keyof typeof MERGE_RESOURCE_CONSTRAINT];
}

export interface MergeResourcePlan {
  birth: MergeResourcePlanEntry;
  relationship: MergeResourcePlanEntry;
}

export interface MergeProposalInput {
  /** Record kept after the merge. */
  survivorId: string;
  /** Duplicate record whose content is copied and then set aside. */
  duplicateId: string;
  /** Merge reason, free text up to 500 characters (validateReasonNote). */
  reason: string;
  /** Reviewer decision trail underlying this merge, optional. */
  decisions?: readonly ReviewerDecisionRecord[];
}

export interface MergeProposalFields {
  survivorId: string;
  duplicateId: string;
  resourcePlan: MergeResourcePlan;
}

export interface MergeProposalPayload {
  type: typeof MERGE_PROPOSAL_TYPE;
  targetType: 'member';
  /** The proposal points at the survivor record; duplicate is carried in fields. */
  targetId: string;
  fields: MergeProposalFields;
  reasonNote: string;
  decisions: ReviewerDecisionRecord[];
}

/**
 * Default resource plan: single birth and unique relationships,
 * both copying from duplicate to survivor. Deterministic, no input.
 */
export function defaultMergeResourcePlan(): MergeResourcePlan {
  return {
    birth: {
      source: 'duplicate',
      target: 'survivor',
      constraint: MERGE_RESOURCE_CONSTRAINT.BIRTH_SINGLE,
    },
    relationship: {
      source: 'duplicate',
      target: 'survivor',
      constraint: MERGE_RESOURCE_CONSTRAINT.RELATIONSHIP_UNIQUE,
    },
  };
}

function requireId(value: string, label: string): string {
  if (typeof value !== 'string') {
    throw new Error(`${label} must be a string`);
  }
  const trimmed = value.trim();
  if (trimmed === '') {
    throw new Error(`${label} must not be empty`);
  }
  return trimmed;
}

/**
 * Build a merge_person change-proposal payload from one duplicate pair.
 * Pure: no side effects, deterministic result, throws an Error
 * with a validator message when the input violates the contract.
 */
export function buildMergeProposal(input: MergeProposalInput): MergeProposalPayload {
  const survivorId = requireId(input.survivorId, 'survivorId');
  const duplicateId = requireId(input.duplicateId, 'duplicateId');
  if (survivorId === duplicateId) {
    throw new Error('survivorId and duplicateId must differ');
  }

  const reason = validateReasonNote(input.reason);
  if (!reason.ok) {
    throw new Error(reason.reason);
  }

  // Re-validate each record through the review contract so a stray decision
  // (outside ACCEPT/REJECT/SKIP) is rejected already at payload build time.
  const decisions = (input.decisions ?? []).map((record) =>
    applyReviewerDecision(record.pairId, record.decision),
  );

  return {
    type: MERGE_PROPOSAL_TYPE,
    targetType: 'member',
    targetId: survivorId,
    fields: {
      survivorId,
      duplicateId,
      resourcePlan: defaultMergeResourcePlan(),
    },
    reasonNote: reason.value,
    decisions,
  };
}
