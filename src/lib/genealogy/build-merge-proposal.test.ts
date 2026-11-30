import { describe, expect, it } from 'vitest';

import { buildMergeProposal, MERGE_PROPOSAL_TYPE, MERGE_RESOURCE_CONSTRAINT } from './build-merge-proposal';

describe('buildMergeProposal', () => {
  it('case 1: basic merge_person payload, member target, pointing at the survivor', () => {
    const payload = buildMergeProposal({ survivorId: 'p1', duplicateId: 'p2', reason: 'Duplikat hasil cek dedup.' });
    expect(payload.type).toBe(MERGE_PROPOSAL_TYPE);
    expect(payload.targetType).toBe('member');
    expect(payload.targetId).toBe('p1');
    expect(payload.fields.survivorId).toBe('p1');
    expect(payload.fields.duplicateId).toBe('p2');
    expect(payload.reasonNote).toBe('Duplikat hasil cek dedup.');
    expect(payload.decisions).toEqual([]);
  });

  it('case 2: resourcePlan locks a single birth and unique relationships, copying duplicate to survivor', () => {
    const payload = buildMergeProposal({ survivorId: 'a', duplicateId: 'b', reason: 'Skor 100.' });
    expect(payload.fields.resourcePlan.birth).toEqual({
      source: 'duplicate',
      target: 'survivor',
      constraint: MERGE_RESOURCE_CONSTRAINT.BIRTH_SINGLE,
    });
    expect(payload.fields.resourcePlan.relationship).toEqual({
      source: 'duplicate',
      target: 'survivor',
      constraint: MERGE_RESOURCE_CONSTRAINT.RELATIONSHIP_UNIQUE,
    });
  });

  it('case 3: reason is trimmed; empty and over 500 characters are rejected', () => {
    const trimmed = buildMergeProposal({ survivorId: 'a', duplicateId: 'b', reason: '  Nama dan tahun lahir sama.  ' });
    expect(trimmed.reasonNote).toBe('Nama dan tahun lahir sama.');

    expect(() => buildMergeProposal({ survivorId: 'a', duplicateId: 'b', reason: '   ' })).toThrow(/must not be empty/);
    expect(() => buildMergeProposal({ survivorId: 'a', duplicateId: 'b', reason: 'x'.repeat(501) })).toThrow(/at most 500/);
  });

  it('case 4: empty ids and identical ids are validated', () => {
    expect(() => buildMergeProposal({ survivorId: ' ', duplicateId: 'b', reason: 'alasan' })).toThrow(/survivorId/);
    expect(() => buildMergeProposal({ survivorId: 'a', duplicateId: '', reason: 'alasan' })).toThrow(/duplicateId/);
    expect(() => buildMergeProposal({ survivorId: 'a', duplicateId: 'a', reason: 'alasan' })).toThrow(/must differ/);
  })

  it('case 5: valid decisions are passed through, a decision outside ACCEPT/REJECT/SKIP is rejected', () => {
    const payload = buildMergeProposal({
      survivorId: 'a',
      duplicateId: 'b',
      reason: 'alasan',
      decisions: [
        { pairId: 'a\u0000b', decision: 'ACCEPT' },
        { pairId: 'a\u0000b', decision: 'REJECT' },
      ],
    });
    expect(payload.decisions).toEqual([
      { pairId: 'a\u0000b', decision: 'ACCEPT' },
      { pairId: 'a\u0000b', decision: 'REJECT' },
    ]);

    expect(() =>
      buildMergeProposal({
        survivorId: 'a',
        duplicateId: 'b',
        reason: 'alasan',
        decisions: [{ pairId: 'a\u0000b', decision: 'MAYBE' as never }],
      }),
    ).toThrow(/not valid/);
  });

  it('case 6: deterministic, two calls with the same input yield an identical payload', () => {
    const input = { survivorId: 'a', duplicateId: 'b', reason: 'alasan' } as const;
    expect(buildMergeProposal(input)).toEqual(buildMergeProposal(input));
  });
});
