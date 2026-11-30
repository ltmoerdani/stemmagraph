/**
 * Unit tests for the pure mergeJournal module (v391): snapshot builder and planUnmerge.
 * Same pattern as src/lib/dedup/mergeMembers.test.ts: plain data, no I/O.
 */
import { describe, it, expect } from 'vitest';
import {
  buildMergeJournal,
  planUnmerge,
  type MergeJournal,
  type JournalRelRow,
} from './mergeJournal';

const RELS: JournalRelRow[] = [
  { id: 'r-w', treeId: 'tree-1', memberId: 'w-1', relatedId: 'pri-1', type: 'spouse' },
  { id: 'r-d', treeId: 'tree-1', memberId: 'pri-1', relatedId: 'dup-1', type: 'parent' },
];

function jurnalContoh(): MergeJournal {
  return buildMergeJournal({
    duplicateId: 'dup-1',
    primary: { id: 'pri-1', name: 'Andi' },
    mergedAt: new Date('2026-10-25T00:00:00.000Z'),
    rewire: [{ rel: RELS[0]!, side: 'relatedId' }],
    deleted: [RELS[1]!],
    movedGenealogyEventIds: ['e-1'],
    movedLifeEventIds: ['le-1'],
  });
}

describe('buildMergeJournal (v391)', () => {
  it('produces a complete snapshot: rewire per origin side, full deleted rows, events, primary, timestamp', () => {
    const j = jurnalContoh();
    expect(j.version).toBe(1);
    expect(j.duplicateId).toBe('dup-1');
    expect(j.primary).toEqual({ id: 'pri-1', name: 'Andi' });
    expect(j.mergedAt).toBe('2026-10-25T00:00:00.000Z');
    expect(j.rewire).toEqual([
      { relationId: 'r-w', side: 'relatedId', memberId: 'w-1', relatedId: 'pri-1', type: 'spouse' },
    ]);
    expect(j.deleted).toEqual([
      { id: 'r-d', treeId: 'tree-1', memberId: 'pri-1', relatedId: 'dup-1', type: 'parent' },
    ]);
    expect(j.movedGenealogyEventIds).toEqual(['e-1']);
    expect(j.movedLifeEventIds).toEqual(['le-1']);
  });

  it('does not share array references with the input (defensive copy)', () => {
    const ids = ['e-1'];
    const j = buildMergeJournal({
      duplicateId: 'dup-1',
      primary: { id: 'pri-1', name: 'Andi' },
      mergedAt: new Date(0),
      rewire: [],
      deleted: [],
      movedGenealogyEventIds: ids,
      movedLifeEventIds: [],
    });
    ids.push('e-2');
    expect(j.movedGenealogyEventIds).toEqual(['e-1']);
  });
});

describe('planUnmerge (v391)', () => {
  const BASE = {
    duplicateId: 'dup-1',
    currentPrimaryId: 'pri-1',
    rels: [{ id: 'r-w', memberId: 'w-1', relatedId: 'pri-1', type: 'spouse' }],
    currentGenealogyEventIds: ['e-1'],
    currentLifeEventIds: ['le-1'],
  };

  it('journal matches: complete reverse ops in a deterministic order', () => {
    const plan = planUnmerge({ journal: jurnalContoh(), ...BASE });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.ops).toEqual([
      { kind: 'rewireBack', relationId: 'r-w', side: 'relatedId', duplicateId: 'dup-1' },
      { kind: 'deleteRecreated', relationId: 'r-d' },
      { kind: 'moveBackGenealogyEvent', eventId: 'e-1', duplicateId: 'dup-1' },
      { kind: 'moveBackLifeEvent', eventId: 'le-1', duplicateId: 'dup-1' },
      { kind: 'clearMerge', duplicateId: 'dup-1' },
    ]);
  });

  it('rewired relationship missing: JOURNAL_MISMATCH', () => {
    const plan = planUnmerge({ journal: jurnalContoh(), ...BASE, rels: [] });
    expect(plan).toEqual({ ok: false, code: 'JOURNAL_MISMATCH' });
  });

  it('rewired relationship content changed since the merge: JOURNAL_MISMATCH', () => {
    const plan = planUnmerge({
      journal: jurnalContoh(),
      ...BASE,
      rels: [{ id: 'r-w', memberId: 'w-1', relatedId: 'ORANG-LAIN', type: 'spouse' }],
    });
    expect(plan).toEqual({ ok: false, code: 'JOURNAL_MISMATCH' });
  });

  it('deleted relationship unexpectedly alive again: JOURNAL_MISMATCH', () => {
    const plan = planUnmerge({
      journal: jurnalContoh(),
      ...BASE,
      rels: [
        { id: 'r-w', memberId: 'w-1', relatedId: 'pri-1', type: 'spouse' },
        { id: 'r-d', memberId: 'pri-1', relatedId: 'dup-1', type: 'parent' },
      ],
    });
    expect(plan).toEqual({ ok: false, code: 'JOURNAL_MISMATCH' });
  });

  it('moved event no longer on the primary: JOURNAL_MISMATCH', () => {
    const plan = planUnmerge({ journal: jurnalContoh(), ...BASE, currentGenealogyEventIds: [] });
    expect(plan).toEqual({ ok: false, code: 'JOURNAL_MISMATCH' });
  });

  it('primary id in the journal differs from state: JOURNAL_MISMATCH', () => {
    const j = { ...jurnalContoh(), primary: { id: 'pri-9', name: 'Andi' } };
    const plan = planUnmerge({ journal: j, ...BASE });
    expect(plan).toEqual({ ok: false, code: 'JOURNAL_MISMATCH' });
  });

  it('corrupt journal (not an object / wrong version): JOURNAL_MISMATCH', () => {
    const rusak = { version: 99, duplicateId: 'dup-1' } as unknown as MergeJournal;
    expect(planUnmerge({ journal: rusak, ...BASE })).toEqual({ ok: false, code: 'JOURNAL_MISMATCH' });
    expect(planUnmerge({ journal: null as unknown as MergeJournal, ...BASE })).toEqual({
      ok: false,
      code: 'JOURNAL_MISMATCH',
    });
  });

  it('no rewire and no deleted rows: still valid, only moveback and clearMerge', () => {
    const j = buildMergeJournal({
      duplicateId: 'dup-1',
      primary: { id: 'pri-1', name: 'Andi' },
      mergedAt: new Date(0),
      rewire: [],
      deleted: [],
      movedGenealogyEventIds: [],
      movedLifeEventIds: [],
    });
    const plan = planUnmerge({ journal: j, ...BASE, currentGenealogyEventIds: [], currentLifeEventIds: [] });
    expect(plan.ok).toBe(true);
    if (plan.ok) expect(plan.ops).toEqual([{ kind: 'clearMerge', duplicateId: 'dup-1' }]);
  });
});
