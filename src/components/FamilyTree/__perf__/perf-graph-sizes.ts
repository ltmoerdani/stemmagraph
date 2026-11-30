/**
 * Large-size perf graph fixtures v442 AC2 (test-only).
 *
 * Realistic family member builder for the 2,000 and 5,000 node benchmarks:
 * couples structure, 2-3 children per couple (deterministic, no randomness),
 * spouse and parent edges following the app derivation (spouseIds + parentIds),
 * plus one high-degree hub node for the hover scenario AC3.
 * Pure data: no state, no production file imports other than types.
 */
import type { Edge } from '@xyflow/react';
import type { FamilyMember } from '../../../types/family';
import type { FamilyMemberFlowNode } from '../nodes/FamilyMemberNode';

export interface PerfFamilyGraph {
  members: FamilyMember[];
  /** The member id with the highest edge degree (hover scenario AC3 target). */
  hubId: string;
  /** Generation depth of the graph produced by the builder. */
  generations: number;
}

/**
 * Deterministic family graph with exactly `target` members.
 * Pattern: a root couple, each couple has 3 then 2 children alternately, children
 * are paired two by two into the next generation's couples. One hub
 * (the root's first child) gets 24 children so there is a node with many edges.
 */
export const buildPerfFamily = (target: number): PerfFamilyGraph => {
  const members: FamilyMember[] = [];
  const push = (
    id: string,
    generation: number,
    parentIds: string[],
    spouseIds?: string[]
  ): FamilyMember => {
    const member: FamilyMember = {
      id,
      name: `Perf Member ${id}`,
      birthDate: '1990-01-01',
      gender: id.endsWith('1') ? 'female' : 'male',
      isAlive: true,
      generation,
      maritalStatus: spouseIds ? 'married' : 'single',
      parentIds: parentIds.length > 0 ? parentIds : undefined,
      spouseIds,
    };
    members.push(member);
    return member;
  };

  // The hub is placed first so it is guaranteed to be included for large targets.
  // Hub = the root's first child, paired, then given 24 children in gen 2.
  const HUB_ID = 'perf-hub';
  const HUB_SPOUSE = 'perf-hub-spouse';
  const HUB_CHILDREN = 24;
  const hubKids: string[] = [];
  for (let i = 0; i < HUB_CHILDREN; i += 1) {
    hubKids.push(`${HUB_ID}-c${i}`);
  }

  push('perf-root', 0, [], ['perf-root-w']);
  push('perf-root-w', 0, [], ['perf-root']);
  push(HUB_ID, 1, ['perf-root', 'perf-root-w'], [HUB_SPOUSE]);
  push(HUB_SPOUSE, 1, [], [HUB_ID]);
  for (const kid of hubKids) {
    push(kid, 2, [HUB_ID, HUB_SPOUSE]);
  }

  // Couple queue: [husband, wife] per generation.
  let couples: Array<[string, string]> = [['perf-root', 'perf-root-w']];
  let generation = 1;
  let kidIndex = 0;

  while (members.length < target && couples.length > 0 && generation < 40) {
    const nextCouples: Array<[string, string]> = [];
    const kidsThisGen: string[] = [];
    for (let c = 0; c < couples.length && members.length < target; c += 1) {
      const kidCount = c % 2 === 0 ? 3 : 2;
      for (let k = 0; k < kidCount && members.length < target; k += 1) {
        const id = `perf-g${generation}-${kidIndex}`;
        kidIndex += 1;
        push(id, generation, [couples[c][0], couples[c][1]]);
        kidsThisGen.push(id);
      }
    }
    // Pair children two by two into the next generation's couples.
    for (let k = 0; k + 1 < kidsThisGen.length; k += 2) {
      const a = kidsThisGen[k];
      const b = kidsThisGen[k + 1];
      const ma = members.find((m) => m.id === a);
      const mb = members.find((m) => m.id === b);
      if (ma) {
        ma.spouseIds = [b];
        ma.maritalStatus = 'married';
      }
      if (mb) {
        mb.spouseIds = [a];
        mb.maritalStatus = 'married';
      }
      nextCouples.push([a, b]);
    }
    couples = nextCouples;
    generation += 1;
  }

  // Remaining slots: extra children on the first couple so the count is exact
  // and the structure stays valid.
  let extra = 0;
  while (members.length < target && couples.length > 0) {
    const id = `perf-x-${extra}`;
    extra += 1;
    push(id, generation, [couples[0][0], couples[0][1]]);
  }

  return {
    members,
    hubId: HUB_ID,
    generations: generation,
  };
};

/** Flow nodes equivalent to the app derivation (for direct layout engine measurement). */
export const toFlowNodes = (members: FamilyMember[]): FamilyMemberFlowNode[] =>
  members.map((member) => ({
    id: member.id,
    type: 'familyMember' as const,
    position: { x: 0, y: member.generation * 160 },
    data: {
      member,
      onEdit: () => undefined,
      onAddChild: () => undefined,
      onAddSpouse: () => undefined,
      tier: member.generation,
    },
  }));

/**
 * Edges equivalent to the app derivation (spouse + parentChild). Only for the
 * layout engine harness; the actual edge render is still done by the component.
 */
export const toFlowEdges = (members: FamilyMember[]): Edge[] => {
  const edges: Edge[] = [];
  const seen = new Set<string>();
  for (const member of members) {
    for (const spouse of member.spouseIds ?? []) {
      const [left, right] = member.id < spouse ? [member.id, spouse] : [spouse, member.id];
      const key = `${left}|${right}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push({ id: `spouse-${key}`, source: left, target: right });
    }
    for (const parent of member.parentIds ?? []) {
      edges.push({ id: `parent-${parent}-${member.id}`, source: parent, target: member.id });
    }
  }
  return edges;
};
