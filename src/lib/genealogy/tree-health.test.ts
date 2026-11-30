/**
 * Dedicated testfile GOAL v292 phase i. family-graph.test.ts pattern.
 * Case 13 anchor: Wikipedia EN Pedigree collapse (addendum 1):
 * a child of two first cousins has at most 6 distinct great-grandparents of 8
 * generation-3 slots.
 */

import { describe, expect, it } from 'vitest';

import {
  computeGenerationDepth,
  computePedigreeCompleteness,
} from './tree-health';
import {
  buildFamilyGraph,
  type IndiInput,
} from './family-graph';

describe('computeGenerationDepth', () => {
  it('t1: single node depth 0 both directions', () => {
    const graph = buildFamilyGraph([{ id: 'A' }]);
    expect(computeGenerationDepth(graph, 'A')).toEqual({
      ancestral: 0,
      descendant: 0,
    });
  });

  it('t2: tiga generasi, C ancestral 2, GF1 descendant 2', () => {
    const indis: IndiInput[] = [
      { id: 'GF1', fams: ['F1'] },
      { id: 'GM1', fams: ['F1'] },
      { id: 'GF2', fams: ['F2'] },
      { id: 'GM2', fams: ['F2'] },
      { id: 'F', fams: ['F3'], famc: [{ fam: 'F1' }, { fam: 'F2' }] },
      { id: 'M', fams: ['F3'] },
      { id: 'C', famc: [{ fam: 'F3' }] },
    ];
    const graph = buildFamilyGraph(indis);
    expect(computeGenerationDepth(graph, 'C')).toEqual({
      ancestral: 2,
      descendant: 0,
    });
    expect(computeGenerationDepth(graph, 'GF1')).toEqual({
      ancestral: 0,
      descendant: 2,
    });
  });

  it('t3: A-B-A loop finishes without hanging via the visited set', () => {
    const indis: IndiInput[] = [
      { id: 'A', fams: ['FL'], famc: [{ fam: 'FL' }] },
      { id: 'B', fams: ['FL'] },
    ];
    const graph = buildFamilyGraph(indis);
    const d = computeGenerationDepth(graph, 'A');
    // A is its own ancestor via the loop edge (ancestral 1, B); its descent
    // returns to A which is already visited, so descendant 0.
    expect(d.ancestral).toBe(1);
    expect(d.descendant).toBe(0);
  });

  it('t4: structural depth counts adopted children', () => {
    const indis: IndiInput[] = [
      { id: 'P1', fams: ['F1'] },
      { id: 'P2', fams: ['F1'] },
      { id: 'C', famc: [{ fam: 'F1', pedi: 'adopted' }] },
    ];
    const graph = buildFamilyGraph(indis);
    expect(computeGenerationDepth(graph, 'C').ancestral).toBe(1);
  });

  it('t5: descendant depth of children from two marriages', () => {
    const indis: IndiInput[] = [
      { id: 'P', fams: ['F1', 'F2'] },
      { id: 'X1', fams: ['F1'] },
      { id: 'X2', fams: ['F2'] },
      { id: 'S1', famc: [{ fam: 'F1' }] },
      { id: 'S2', famc: [{ fam: 'F2' }] },
    ];
    const graph = buildFamilyGraph(indis);
    expect(computeGenerationDepth(graph, 'P').descendant).toBe(1);
  });

  it('t6: empty graph depth 0', () => {
    const graph = buildFamilyGraph([]);
    expect(computeGenerationDepth(graph, 'X')).toEqual({
      ancestral: 0,
      descendant: 0,
    });
  });

  it('t7: null root safe, depth 0', () => {
    const graph = buildFamilyGraph([{ id: 'A' }]);
    expect(computeGenerationDepth(graph, 'NOPE')).toEqual({
      ancestral: 0,
      descendant: 0,
    });
  });
});

describe('computePedigreeCompleteness', () => {
  const fullThree = (): IndiInput[] => [
    { id: 'GG1', fams: ['FG1'] },
    { id: 'GG2', fams: ['FG1'] },
    { id: 'GG3', fams: ['FG2'] },
    { id: 'GG4', fams: ['FG2'] },
    { id: 'GG5', fams: ['FG3'] },
    { id: 'GG6', fams: ['FG3'] },
    { id: 'GG7', fams: ['FG4'] },
    { id: 'GG8', fams: ['FG4'] },
    { id: 'GF1', fams: ['F1'], famc: [{ fam: 'FG1' }] },
    { id: 'GM1', fams: ['F1'], famc: [{ fam: 'FG2' }] },
    { id: 'GF2', fams: ['F2'], famc: [{ fam: 'FG3' }] },
    { id: 'GM2', fams: ['F2'], famc: [{ fam: 'FG4' }] },
    { id: 'F', fams: ['F3'], famc: [{ fam: 'F1' }, { fam: 'F2' }] },
    { id: 'M', fams: ['F3'] },
    { id: 'C', famc: [{ fam: 'F3' }] },
  ];

  it('t8: three complete generations, fraction 1 per generation', () => {
    const graph = buildFamilyGraph(fullThree());
    const rows = computePedigreeCompleteness(graph, 'C', 3);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toEqual({ generation: 1, known: 2, total: 2, fraction: 1 });
    expect(rows[1]).toEqual({ generation: 2, known: 4, total: 4, fraction: 1 });
    expect(rows[2]).toEqual({ generation: 3, known: 8, total: 8, fraction: 1 });
  });

  it('t9: one parent side, fraction 0.5 at generation 1', () => {
    const indis: IndiInput[] = [
      { id: 'P1', fams: ['F1'] },
      { id: 'C', famc: [{ fam: 'F1' }] },
    ];
    const graph = buildFamilyGraph(indis);
    const rows = computePedigreeCompleteness(graph, 'C', 1);
    expect(rows[0]).toEqual({ generation: 1, known: 1, total: 2, fraction: 0.5 });
  });

  it('t10: adopted children do not enter the blood pedigree', () => {
    const indis: IndiInput[] = [
      { id: 'P1', fams: ['F1'] },
      { id: 'P2', fams: ['F1'] },
      { id: 'C', famc: [{ fam: 'F1', pedi: 'adopted' }] },
    ];
    const graph = buildFamilyGraph(indis);
    const rows = computePedigreeCompleteness(graph, 'C', 1);
    expect(rows[0].known).toBe(0);
    expect(rows[0].fraction).toBe(0);
  });

  it('t11: maxGenerations 0 yields an empty array', () => {
    const graph = buildFamilyGraph([{ id: 'A' }]);
    expect(computePedigreeCompleteness(graph, 'A', 0)).toEqual([]);
  });

  it('t12: empty generations fraction 0 and the known/total invariant', () => {
    const graph = buildFamilyGraph([{ id: 'A' }]);
    const rows = computePedigreeCompleteness(graph, 'A', 3);
    expect(rows[0]).toEqual({ generation: 1, known: 0, total: 2, fraction: 0 });
    expect(rows[2]).toEqual({ generation: 3, known: 0, total: 8, fraction: 0 });
    for (const row of rows) {
      expect(Number.isInteger(row.known)).toBe(true);
      expect(Number.isInteger(row.total)).toBe(true);
      expect(row.known).toBeGreaterThanOrEqual(0);
      expect(row.fraction).toBe(row.known / row.total);
    }
  });

  it('t13: pedigree collapse, child of two first cousins, generation 3 known 6 of 8', () => {
    // UDA and ADE are full siblings (parents KK1, KN1). F is UDA's child,
    // M is ADE's child, so F and M are first cousins. C's great-grandparents:
    // KK1, KN1 (used twice, counted once), KI1, KI2
    // (IBU's parents), KM1, KM2 (MTA's parents) = 6 unique of 8 slots.
    const indis: IndiInput[] = [
      { id: 'KK1', fams: ['FS'] },
      { id: 'KN1', fams: ['FS'] },
      { id: 'KI1', fams: ['FI'] },
      { id: 'KI2', fams: ['FI'] },
      { id: 'KM1', fams: ['FMM'] },
      { id: 'KM2', fams: ['FMM'] },
      { id: 'UDA', fams: ['FP'], famc: [{ fam: 'FS' }] },
      { id: 'IBU', fams: ['FP'], famc: [{ fam: 'FI' }] },
      { id: 'ADE', fams: ['FM'], famc: [{ fam: 'FS' }] },
      { id: 'MTA', fams: ['FM'], famc: [{ fam: 'FMM' }] },
      { id: 'F', fams: ['FC'], famc: [{ fam: 'FP' }] },
      { id: 'M', fams: ['FC'], famc: [{ fam: 'FM' }] },
      { id: 'C', famc: [{ fam: 'FC' }] },
    ];
    const graph = buildFamilyGraph(indis);
    const rows = computePedigreeCompleteness(graph, 'C', 3);
    expect(rows[0]).toEqual({ generation: 1, known: 2, total: 2, fraction: 1 });
    expect(rows[1]).toEqual({ generation: 2, known: 4, total: 4, fraction: 1 });
    expect(rows[2].total).toBe(8);
    expect(rows[2].known).toBe(6);
    expect(rows[2].fraction).toBe(0.75);
  });

  it('t14: without collapse the same structure gives fraction 1 at generation 3', () => {
    // Control for t13: replace ADE with their own parents, back to 8.
    const indis: IndiInput[] = [
      { id: 'KK1', fams: ['FS'] },
      { id: 'KN1', fams: ['FS'] },
      { id: 'KI1', fams: ['FI'] },
      { id: 'KI2', fams: ['FI'] },
      { id: 'KM1', fams: ['FMM'] },
      { id: 'KM2', fams: ['FMM'] },
      { id: 'KO1', fams: ['FO'] },
      { id: 'KO2', fams: ['FO'] },
      { id: 'UDA', fams: ['FP'], famc: [{ fam: 'FS' }] },
      { id: 'IBU', fams: ['FP'], famc: [{ fam: 'FI' }] },
      { id: 'ADE', fams: ['FM'], famc: [{ fam: 'FO' }] },
      { id: 'MTA', fams: ['FM'], famc: [{ fam: 'FMM' }] },
      { id: 'F', fams: ['FC'], famc: [{ fam: 'FP' }] },
      { id: 'M', fams: ['FC'], famc: [{ fam: 'FM' }] },
      { id: 'C', famc: [{ fam: 'FC' }] },
    ];
    const graph = buildFamilyGraph(indis);
    const rows = computePedigreeCompleteness(graph, 'C', 3);
    expect(rows[2].known).toBe(8);
    expect(rows[2].fraction).toBe(1);
  });
});
