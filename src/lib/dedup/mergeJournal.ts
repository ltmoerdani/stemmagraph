/**
 * Merge journal and member un-merge plan, pure decision logic
 * (v391 Un-Merge via Merge Journal, phase 1).
 *
 * This module does NOT touch the database. Two core functions:
 * - buildMergeJournal: assembles the reverse snapshot written ATOMICALLY
 *   together with the merge operation (same transaction, server/index.ts),
 * - planUnmerge: verifies the journal against the current state and then
 *   produces the list of reverse operations or a 422 guard code.
 *
 * GOAL v391 contract: the journal carries the rewired-relationship list with
 * the origin side, deleted relationships with their full data, the ids of
 * moved genealogyEvent and lifeEvent rows, the primary id and name, and a
 * timestamp. Un-merge reverses exactly from the journal; the duplicate row is
 * never deleted (only its mergedIntoId/mergedAt/mergeJournal markers are
 * cleared). Deterministic, no I/O, no dependencies.
 */

/** Side of the relationship row updated by the merge (the rewire origin side). */
export type RewireSide = 'memberId' | 'relatedId';

/** One rewire entry: snapshot of the relationship row AFTER the update. */
export interface JournalRewireEntry {
  relationId: string;
  /** Side that was redirected from the duplicate to the primary during the merge. */
  side: RewireSide;
  /** Values of the three columns after the rewire (state check during unmerge). */
  memberId: string;
  relatedId: string;
  type: string;
}

/** One relationship deleted by the merge, full data for recreation. */
export interface JournalDeletedEntry {
  id: string;
  treeId: string;
  memberId: string;
  relatedId: string;
  type: string;
}

/** Reverse merge snapshot, stored in FamilyMember.mergeJournal (Json). */
export interface MergeJournal {
  version: 1;
  mergedAt: string;
  duplicateId: string;
  primary: { id: string; name: string };
  rewire: JournalRewireEntry[];
  deleted: JournalDeletedEntry[];
  movedGenealogyEventIds: string[];
  movedLifeEventIds: string[];
}

/** Full relationship row shape required by the journal builder. */
export interface JournalRelRow {
  id: string;
  treeId: string;
  memberId: string;
  relatedId: string;
  type: string;
}

export interface BuildMergeJournalInput {
  duplicateId: string;
  primary: { id: string; name: string };
  mergedAt: Date;
  /** Rewire entries: { relationship, origin side } after the update. */
  rewire: Array<{ rel: JournalRelRow; side: RewireSide }>;
  /** Relationships deleted by the merge, full data before deletion. */
  deleted: JournalRelRow[];
  movedGenealogyEventIds: string[];
  movedLifeEventIds: string[];
}

/**
 * Assemble the journal snapshot from the merge decision. Called in the merge
 * route BEFORE the transaction; the resulting object is written inside the
 * same mark-as-merged operation so the merge and the journal are atomic.
 */
export function buildMergeJournal(input: BuildMergeJournalInput): MergeJournal {
  return {
    version: 1,
    mergedAt: input.mergedAt.toISOString(),
    duplicateId: input.duplicateId,
    primary: { id: input.primary.id, name: input.primary.name },
    rewire: input.rewire.map((r) => ({
      relationId: r.rel.id,
      side: r.side,
      memberId: r.rel.memberId,
      relatedId: r.rel.relatedId,
      type: r.rel.type,
    })),
    deleted: input.deleted.map((d) => ({
      id: d.id,
      treeId: d.treeId,
      memberId: d.memberId,
      relatedId: d.relatedId,
      type: d.type,
    })),
    movedGenealogyEventIds: [...input.movedGenealogyEventIds],
    movedLifeEventIds: [...input.movedLifeEventIds],
  };
}

/** Reverse operations produced by planUnmerge; transactional execution lives on the server. */
export type UnmergeOp =
  | { kind: 'rewireBack'; relationId: string; side: RewireSide; duplicateId: string }
  | { kind: 'deleteRecreated'; relationId: string }
  | { kind: 'moveBackGenealogyEvent'; eventId: string; duplicateId: string }
  | { kind: 'moveBackLifeEvent'; eventId: string; duplicateId: string }
  | { kind: 'clearMerge'; duplicateId: string };

export type UnmergePlan = { ok: true; ops: UnmergeOp[] } | { ok: false; code: 'JOURNAL_MISMATCH' };

export interface PlanUnmergeInput {
  journal: MergeJournal;
  /** Id of the member being un-merged (must match the journal). */
  duplicateId: string;
  /** Current live primary id (from the duplicate row's mergedIntoId). */
  currentPrimaryId: string;
  /** All current tree relationships (id, memberId, relatedId, type). */
  rels: Array<Pick<JournalRelRow, 'id' | 'memberId' | 'relatedId' | 'type'>>;
  /** Ids of genealogyEvent rows CURRENTLY attached to the primary. */
  currentGenealogyEventIds: string[];
  /** Ids of lifeEvent rows CURRENTLY attached to the primary. */
  currentLifeEventIds: string[];
}

/**
 * Verify the journal against the current state and assemble the reverse
 * operations. Edge-case guards (not merged, no journal, primary merged into
 * another party) come from the duplicate/primary rows on the server; this plan
 * focuses on structural journal mismatches (422 JOURNAL_MISMATCH).
 */
export function planUnmerge(input: PlanUnmergeInput): UnmergePlan {
  const j = input.journal;
  if (
    j === null ||
    typeof j !== 'object' ||
    j.version !== 1 ||
    j.duplicateId !== input.duplicateId ||
    j.primary?.id !== input.currentPrimaryId ||
    !Array.isArray(j.rewire) ||
    !Array.isArray(j.deleted) ||
    !Array.isArray(j.movedGenealogyEventIds) ||
    !Array.isArray(j.movedLifeEventIds)
  ) {
    return { ok: false, code: 'JOURNAL_MISMATCH' };
  }
  const relById = new Map(input.rels.map((r) => [r.id, r]));
  const ops: UnmergeOp[] = [];

  // rewire back: the row must exist with the contents EXACTLY matching the
  // post-merge snapshot, then the origin side is redirected back to the duplicate.
  for (const entry of j.rewire) {
    const rel = relById.get(entry.relationId);
    if (!rel) return { ok: false, code: 'JOURNAL_MISMATCH' };
    if (
      rel.memberId !== entry.memberId ||
      rel.relatedId !== entry.relatedId ||
      rel.type !== entry.type ||
      (entry.side !== 'memberId' && entry.side !== 'relatedId') ||
      rel[entry.side] !== input.currentPrimaryId
    ) {
      return { ok: false, code: 'JOURNAL_MISMATCH' };
    }
    ops.push({ kind: 'rewireBack', relationId: entry.relationId, side: entry.side, duplicateId: input.duplicateId });
  }

  // a previously deleted relationship must NOT exist anymore; recreate its full data.
  for (const d of j.deleted) {
    if (relById.has(d.id)) return { ok: false, code: 'JOURNAL_MISMATCH' };
    ops.push({ kind: 'deleteRecreated', relationId: d.id });
  }

  // moved events must still be attached to the primary.
  const geneSet = new Set(input.currentGenealogyEventIds);
  for (const id of j.movedGenealogyEventIds) {
    if (!geneSet.has(id)) return { ok: false, code: 'JOURNAL_MISMATCH' };
    ops.push({ kind: 'moveBackGenealogyEvent', eventId: id, duplicateId: input.duplicateId });
  }
  const lifeSet = new Set(input.currentLifeEventIds);
  for (const id of j.movedLifeEventIds) {
    if (!lifeSet.has(id)) return { ok: false, code: 'JOURNAL_MISMATCH' };
    ops.push({ kind: 'moveBackLifeEvent', eventId: id, duplicateId: input.duplicateId });
  }

  ops.push({ kind: 'clearMerge', duplicateId: input.duplicateId });
  return { ok: true, ops };
}
