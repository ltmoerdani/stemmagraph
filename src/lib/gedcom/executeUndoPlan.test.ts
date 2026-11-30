/**
 * @vitest-environment node
 *
 * executeUndoPlan unit test (v377): executor for the import undo plan.
 * io is stubbed per case; call-order assertions are used to
 * prove the relation phase runs before the member phase. All cases
 * follow the v377 contract: phase order, dedupe, invalid input without throwing,
 * honest per-entry reporting, unrelated relations untouched, empty plan.
 */
import { describe, it, expect, vi } from 'vitest';
import { executeUndoPlan, type UndoExecuteIO } from './executeUndoPlan';

interface Rel {
  id: string;
  memberId: string;
  relatedId: string;
}

interface Call {
  kind: 'relation' | 'member';
  id: string;
}

/** Stub io that records the delete call order across phases. */
function stubIo(
  relations: Rel[],
  opts?: {
    failDeleteRelationship?: (id: string) => boolean;
    failDeleteMember?: (id: string) => boolean;
    failList?: boolean;
  },
): { io: UndoExecuteIO; calls: Call[] } {
  const calls: Call[] = [];
  const io: UndoExecuteIO = {
    listRelationships: vi.fn(async (_treeId: string) => {
      if (opts?.failList) throw new Error('list down');
      return relations;
    }),
    deleteRelationship: vi.fn(async (id: string) => {
      if (opts?.failDeleteRelationship?.(id)) throw new Error(`del rel ${id} failed`);
      calls.push({ kind: 'relation', id });
    }),
    deleteMember: vi.fn(async (id: string) => {
      if (opts?.failDeleteMember?.(id)) throw new Error(`del member ${id} failed`);
      calls.push({ kind: 'member', id });
    }),
  };
  return { io, calls };
}

const RELS: Rel[] = [
  { id: 'r1', memberId: 'm1', relatedId: 'm2' },
  { id: 'r2', memberId: 'old', relatedId: 'm2' },
  { id: 'r3', memberId: 'keep1', relatedId: 'keep2' },
  { id: 'r4', memberId: 'm3', relatedId: 'keep3' },
];

describe('executeUndoPlan v377', () => {
  it('case 1 happy path: related relations deleted first, then members, call order proven', async () => {
    const { io, calls } = stubIo(RELS);
    const report = await executeUndoPlan(
      { memberIdsToDelete: ['m1', 'm2', 'm3'], relationCountToReverse: 3, safe: true, conflicts: [] },
      'tree-1',
      io,
    );
    expect(report.invalidInput).toBe(false);
    expect(report.removedRelationIds).toEqual(['r1', 'r2', 'r4']);
    expect(report.deletedMemberIds).toEqual(['m1', 'm2', 'm3']);
    expect(report.failedRelations).toEqual([]);
    expect(report.failedMembers).toEqual([]);
    // Order: all relations (r1 r2 r4) before the first member (m1).
    expect(calls.map((c) => `${c.kind}:${c.id}`)).toEqual([
      'relation:r1',
      'relation:r2',
      'relation:r4',
      'member:m1',
      'member:m2',
      'member:m3',
    ]);
  });

  it('case 2 dedupe: duplicate ids in memberIdsToDelete are deleted once in order of appearance', async () => {
    const { io } = stubIo([]);
    const report = await executeUndoPlan(
      { memberIdsToDelete: ['m2', 'm1', 'm2', 'm1'], relationCountToReverse: 0, safe: true, conflicts: [] },
      'tree-1',
      io,
    );
    expect(report.deletedMemberIds).toEqual(['m2', 'm1']);
    expect(io.deleteMember).toHaveBeenCalledTimes(2);
  });

  it('case 3 malformed plan: invalidInput true, no throw, io untouched', async () => {
    const { io } = stubIo(RELS);
    const bads: unknown[] = [
      null,
      42,
      'plan',
      [],
      {},
      { memberIdsToDelete: 'bukan-array' },
    ];
    for (const plan of bads) {
      const report = await executeUndoPlan(plan, 'tree-1', io);
      expect(report.invalidInput).toBe(true);
      expect(report.deletedMemberIds).toEqual([]);
      expect(report.removedRelationIds).toEqual([]);
    }
    expect(io.listRelationships).not.toHaveBeenCalled();
    expect(io.deleteMember).not.toHaveBeenCalled();
  });

  it('case 4 malformed io and empty treeId: invalidInput true, no throw', async () => {
    const reportA = await executeUndoPlan(
      { memberIdsToDelete: ['m1'] },
      'tree-1',
      { listRelationships: 'bukan-fungsi', deleteRelationship: () => {}, deleteMember: () => {} },
    );
    expect(reportA.invalidInput).toBe(true);
    const reportB = await executeUndoPlan({ memberIdsToDelete: ['m1'] }, '', stubIo([]).io);
    expect(reportB.invalidInput).toBe(true);
    const reportC = await executeUndoPlan({ memberIdsToDelete: ['m1'] }, 'tree-1', null);
    expect(reportC.invalidInput).toBe(true);
  });

  it('case 5 one member fails: recorded in failedMembers, the next member continues', async () => {
    const { io } = stubIo([], { failDeleteMember: (id) => id === 'm2' });
    const report = await executeUndoPlan(
      { memberIdsToDelete: ['m1', 'm2', 'm3'], relationCountToReverse: 0, safe: true, conflicts: [] },
      'tree-1',
      io,
    );
    expect(report.invalidInput).toBe(false);
    expect(report.failedMembers).toEqual([{ id: 'm2', error: 'del member m2 failed' }]);
    expect(report.deletedMemberIds).toEqual(['m1', 'm3']);
    expect(io.deleteMember).toHaveBeenCalledTimes(3);
  });

  it('case 6 one relation fails: recorded in failedRelations, the next relation continues', async () => {
    const { io } = stubIo(RELS, { failDeleteRelationship: (id) => id === 'r2' });
    const report = await executeUndoPlan(
      { memberIdsToDelete: ['m1', 'm2'], relationCountToReverse: 2, safe: true, conflicts: [] },
      'tree-1',
      io,
    );
    expect(report.invalidInput).toBe(false);
    expect(report.failedRelations).toEqual([{ id: 'r2', error: 'del rel r2 failed' }]);
    expect(report.removedRelationIds).toEqual(['r1']);
    // The member is still deleted even when its relation delete failed (honest per entry).
    expect(report.deletedMemberIds).toEqual(['m1', 'm2']);
  });

  it('case 7 unrelated relations untouched: only relations touching the set are deleted', async () => {
    const { io } = stubIo(RELS);
    const report = await executeUndoPlan(
      { memberIdsToDelete: ['m1'], relationCountToReverse: 1, safe: true, conflicts: [] },
      'tree-1',
      io,
    );
    // r2 touches old-keep... r3 sits between keeps and does not touch m1: untouched.
    expect(report.removedRelationIds).toEqual(['r1']);
    expect(io.deleteRelationship).toHaveBeenCalledTimes(1);
    expect(io.deleteRelationship).toHaveBeenCalledWith('r1');
    expect(report.deletedMemberIds).toEqual(['m1']);
  });

  it('case 8 empty plan: no delete io calls, clean report', async () => {
    const { io } = stubIo(RELS);
    const report = await executeUndoPlan(
      { memberIdsToDelete: [], relationCountToReverse: 0, safe: true, conflicts: [] },
      'tree-1',
      io,
    );
    expect(report.invalidInput).toBe(false);
    expect(report.deletedMemberIds).toEqual([]);
    expect(report.removedRelationIds).toEqual([]);
    expect(io.listRelationships).toHaveBeenCalledTimes(1);
    expect(io.deleteRelationship).not.toHaveBeenCalled();
    expect(io.deleteMember).not.toHaveBeenCalled();
  });

  it('case 9 listRelationships fails: invalidInput true, members not deleted, error recorded', async () => {
    const { io } = stubIo(RELS, { failList: true });
    const report = await executeUndoPlan(
      { memberIdsToDelete: ['m1'], relationCountToReverse: 1, safe: true, conflicts: [] },
      'tree-1',
      io,
    );
    expect(report.invalidInput).toBe(true);
    expect(report.deletedMemberIds).toEqual([]);
    expect(report.failedRelations).toHaveLength(1);
    expect(report.failedRelations[0].error).toContain('list down');
    expect(io.deleteRelationship).not.toHaveBeenCalled();
    expect(io.deleteMember).not.toHaveBeenCalled();
  });

  it('case 10 non-string entries and empty ids in memberIdsToDelete are skipped without throwing', async () => {
    const { io } = stubIo([]);
    const report = await executeUndoPlan(
      { memberIdsToDelete: ['', 42, null, 'm1'], relationCountToReverse: 0, safe: true, conflicts: [] },
      'tree-1',
      io,
    );
    expect(report.invalidInput).toBe(false);
    expect(report.deletedMemberIds).toEqual(['m1']);
    expect(io.deleteMember).toHaveBeenCalledTimes(1);
  });
});
