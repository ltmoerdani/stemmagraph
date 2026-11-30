import { describe, expect, it } from 'vitest';
import { buildFamilyGraph, type IndiInput } from './family-graph';

describe('buildFamilyGraph', () => {
  it('returns an empty graph for empty input', () => {
    const graph = buildFamilyGraph([]);
    expect(graph.personIds).toEqual([]);
    expect(graph.unions).toEqual([]);
    expect(graph.parentEdges).toEqual([]);
  });

  it('remarriage: 2 FAMS on one INDI yields 2 marriage nodes without data loss', () => {
    const indis: IndiInput[] = [
      { id: '@I1@', fams: ['@F1@', '@F2@'] },
      { id: '@I2@', fams: ['@F1@'] },
      { id: '@I3@', fams: ['@F2@'] },
    ];
    const graph = buildFamilyGraph(indis);
    expect(graph.unions).toHaveLength(2);
    const f1 = graph.unions.find((u) => u.fam === '@F1@');
    const f2 = graph.unions.find((u) => u.fam === '@F2@');
    expect(f1).toBeDefined();
    expect(f2).toBeDefined();
    expect(f1?.spouses).toEqual(['@I1@', '@I2@']);
    expect(f2?.spouses).toEqual(['@I1@', '@I3@']);
  });

  it('MARR on one FAM does not overwrite another marriage node', () => {
    const indis: IndiInput[] = [
      {
        id: '@I1@',
        fams: [
          { fam: '@F1@', marr: '1830-05-01' },
          { fam: '@F2@' },
        ],
      },
    ];
    const graph = buildFamilyGraph(indis);
    expect(graph.unions).toHaveLength(2);
    const f1 = graph.unions.find((u) => u.fam === '@F1@');
    const f2 = graph.unions.find((u) => u.fam === '@F2@');
    expect(f1?.marr).toBe('1830-05-01');
    expect(f2?.marr).toBeUndefined();
  });

  it('2 FAMC on one INDI yields 2 separate parent edges without overwrite', () => {
    const indis: IndiInput[] = [
      { id: '@I1@', famc: [{ fam: '@F1@' }, { fam: '@F2@' }] },
      { id: '@I2@', fams: ['@F1@'] },
      { id: '@I3@', fams: ['@F2@'] },
    ];
    const graph = buildFamilyGraph(indis);
    expect(graph.parentEdges).toHaveLength(2);
    const e1 = graph.parentEdges.find((e) => e.fam === '@F1@');
    const e2 = graph.parentEdges.find((e) => e.fam === '@F2@');
    expect(e1?.child).toBe('@I1@');
    expect(e1?.parents).toEqual(['@I2@']);
    expect(e2?.child).toBe('@I1@');
    expect(e2?.parents).toEqual(['@I3@']);
  });

  it('PEDI adopted is carried verbatim into the edge metadata', () => {
    const indis: IndiInput[] = [
      { id: '@I1@', famc: [{ fam: '@F1@', pedi: 'adopted' }] },
      { id: '@I2@', fams: ['@F1@'] },
    ];
    const graph = buildFamilyGraph(indis);
    expect(graph.parentEdges).toHaveLength(1);
    expect(graph.parentEdges[0]?.pedi).toBe('adopted');
  });

  it('FAMC-STAT challenged, disproven, proven are carried verbatim', () => {
    const indis: IndiInput[] = [
      {
        id: '@I1@',
        famc: [
          { fam: '@F1@', famcStat: 'CHALLENGED' },
          { fam: '@F2@', famcStat: 'DISPROVEN' },
          { fam: '@F3@', famcStat: 'PROVEN' },
        ],
      },
    ];
    const graph = buildFamilyGraph(indis);
    expect(graph.parentEdges).toHaveLength(3);
    expect(graph.parentEdges[0]?.famcStat).toBe('CHALLENGED');
    expect(graph.parentEdges[1]?.famcStat).toBe('DISPROVEN');
    expect(graph.parentEdges[2]?.famcStat).toBe('PROVEN');
  });

  it('a FAM without legal parents still becomes a marriage node with no parent edge', () => {
    const indis: IndiInput[] = [
      { id: '@I1@', fams: ['@F1@'] },
      { id: '@I2@', fams: ['@F1@'] },
      { id: '@I3@', famc: [{ fam: '@F1@' }] },
    ];
    const graph = buildFamilyGraph(indis);
    expect(graph.unions).toHaveLength(1);
    expect(graph.unions[0]?.fam).toBe('@F1@');
    expect(graph.unions[0]?.spouses).toEqual(['@I1@', '@I2@']);
    expect(graph.parentEdges).toHaveLength(1);
    expect(graph.parentEdges[0]?.pedi).toBeUndefined();
    expect(graph.parentEdges[0]?.famcStat).toBeUndefined();
  });

  it('combination: remarriage plus a child from the first marriage', () => {
    const indis: IndiInput[] = [
      {
        id: '@I1@',
        fams: [
          { fam: '@F1@', marr: '1900' },
          { fam: '@F2@', marr: '1910' },
        ],
        famc: [],
      },
      { id: '@I2@', fams: ['@F1@'] },
      { id: '@I3@', fams: ['@F2@'] },
      { id: '@I4@', famc: [{ fam: '@F1@', pedi: 'birth', famcStat: 'PROVEN' }] },
      { id: '@I5@', famc: [{ fam: '@F2@', pedi: 'adopted' }] },
    ];
    const graph = buildFamilyGraph(indis);
    expect(graph.unions).toHaveLength(2);
    expect(graph.parentEdges).toHaveLength(2);
    const e1 = graph.parentEdges.find((e) => e.fam === '@F1@');
    const e2 = graph.parentEdges.find((e) => e.fam === '@F2@');
    expect(e1?.parents).toEqual(['@I1@', '@I2@']);
    expect(e1?.pedi).toBe('birth');
    expect(e1?.famcStat).toBe('PROVEN');
    expect(e2?.parents).toEqual(['@I1@', '@I3@']);
    expect(e2?.pedi).toBe('adopted');
  });

  it('deterministic: repeated calls with the same input yield the same output', () => {
    const indis: IndiInput[] = [
      { id: '@I1@', fams: ['@F2@', '@F1@'], famc: [{ fam: '@F3@' }] },
      { id: '@I2@', fams: ['@F1@', '@F2@'] },
    ];
    const a = buildFamilyGraph(indis);
    const b = buildFamilyGraph(indis);
    expect(a).toEqual(b);
    expect(a.unions.map((u) => u.fam)).toEqual(['@F2@', '@F1@', '@F3@']);
  });

  it('collects spouses from both directions of the FAMS relation', () => {
    const indis: IndiInput[] = [
      { id: '@I1@', fams: ['@F1@'] },
      { id: '@I2@', fams: ['@F1@'] },
      { id: '@I3@', fams: ['@F1@'] },
    ];
    const graph = buildFamilyGraph(indis);
    expect(graph.unions).toHaveLength(1);
    expect(graph.unions[0]?.spouses).toEqual(['@I1@', '@I2@', '@I3@']);
  });

  it('an identical repeated FAMS pointer does not duplicate the marriage node', () => {
    const indis: IndiInput[] = [
      { id: '@I1@', fams: ['@F1@', '@F1@'] },
      { id: '@I2@', fams: ['@F1@'] },
    ];
    const graph = buildFamilyGraph(indis);
    expect(graph.unions).toHaveLength(1);
    expect(graph.unions[0]?.spouses).toEqual(['@I1@', '@I2@']);
  });

  it('an identical repeated FAMC pointer does not duplicate the parent edge', () => {
    const indis: IndiInput[] = [
      {
        id: '@I1@',
        famc: [
          { fam: '@F1@', pedi: 'birth' },
          { fam: '@F1@', pedi: 'birth' },
        ],
      },
    ];
    const graph = buildFamilyGraph(indis);
    expect(graph.parentEdges).toHaveLength(1);
  });

  it('FAMC with different metadata on the same FAM still yields separate edges', () => {
    const indis: IndiInput[] = [
      {
        id: '@I1@',
        famc: [
          { fam: '@F1@', pedi: 'birth' },
          { fam: '@F1@', pedi: 'adopted', famcStat: 'CHALLENGED' },
        ],
      },
    ];
    const graph = buildFamilyGraph(indis);
    expect(graph.parentEdges).toHaveLength(2);
    expect(graph.parentEdges[0]?.pedi).toBe('birth');
    expect(graph.parentEdges[1]?.pedi).toBe('adopted');
    expect(graph.parentEdges[1]?.famcStat).toBe('CHALLENGED');
  });

  it('the parent edge is still created even when the parent is unknown', () => {
    const indis: IndiInput[] = [{ id: '@I1@', famc: [{ fam: '@F1@', pedi: 'birth' }] }];
    const graph = buildFamilyGraph(indis);
    expect(graph.parentEdges).toHaveLength(1);
    expect(graph.parentEdges[0]?.parents).toEqual([]);
    expect(graph.unions).toHaveLength(1);
    expect(graph.unions[0]?.spouses).toEqual([]);
  });

  it('personIds is filled in occurrence order without duplicates', () => {
    const indis: IndiInput[] = [
      { id: '@I1@', fams: ['@F1@'] },
      { id: '@I2@', fams: ['@F1@'] },
      { id: '@I1@' },
    ];
    const graph = buildFamilyGraph(indis);
    expect(graph.personIds).toEqual(['@I1@', '@I2@']);
  });
});
