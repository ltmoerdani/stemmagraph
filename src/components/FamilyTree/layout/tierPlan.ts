/**
 * v458 phase 1: pure core of the tier (TB) layout computation.
 *
 * This module does NOT import React Flow types or any component,
 * only plain data, so it can run identically on the main thread and
 * inside a Web Worker (payload passes structured clone without callbacks).
 * The constants and step order are preserved from the old tierLayout.ts
 * so the layout result is identical (non-regression refactor).
 */
import { compareNames } from '../../../utils/collator';

/** Minimal input per member, plain object, safe for postMessage. */
export interface TierPlanMemberInput {
  id: string;
  name: string;
  generation: number;
  parentIds?: string[];
  spouseId?: string;
}

export interface TierPlanPosition {
  x: number;
  y: number;
}

/** Tier plan: generations, row Y positions, and the sorted member order. */
export interface TierPlanTier {
  generation: number;
  y: number;
  members: string[];
}

/** Tier plan result, entirely plain serializable. */
export interface TierPlanResult {
  positions: Record<string, TierPlanPosition>;
  tiers: TierPlanTier[];
  /** Family group per member id, used for node data stamping on the main thread. */
  familyGroups: Record<string, string>;
}

// Constants moved as-is from the old tierLayout.ts.
const TIER_HEIGHT = 350;
const NODE_WIDTH = 280;
const HORIZONTAL_SPACING = 120;
const START_Y = 200;

/**
 * Family group id, moved as-is from the old helper in tierLayout.ts:
 * siblings are grouped via parentIds, spouses via spouseId.
 */
export const getTierFamilyGroupId = (
  member: Pick<TierPlanMemberInput, 'id' | 'parentIds' | 'spouseId'> | null
): string => {
  if (!member) return 'unknown';
  if (member.parentIds && member.parentIds.length > 0) {
    const sortedParentIds = [...member.parentIds].sort((a, b) => a.localeCompare(b));
    return sortedParentIds.join('-');
  }
  if (member.spouseId) {
    const spouseGroup = [member.id, member.spouseId].sort((a, b) => a.localeCompare(b));
    return spouseGroup.join('-spouse');
  }
  return member.id;
};

/**
 * Pure tier layout core: produces the position plan + tiers + family
 * groups from the minimal input. Deterministic: the same input produces the same
 * plan (stable sort order via collator).
 */
export const computeTierPlan = (members: TierPlanMemberInput[]): TierPlanResult => {
  // Group by generation.
  const generationMap = new Map<number, TierPlanMemberInput[]>();
  members.forEach((member) => {
    const generation = member.generation ?? 0;
    if (!generationMap.has(generation)) {
      generationMap.set(generation, []);
    }
    generationMap.get(generation)!.push(member);
  });

  const sortedGenerations = Array.from(generationMap.keys()).sort((a, b) => a - b);

  const positions: Record<string, TierPlanPosition> = {};
  const tiers: TierPlanTier[] = [];
  const familyGroups: Record<string, string> = {};

  sortedGenerations.forEach((generation, tierIndex) => {
    const membersInGeneration = generationMap.get(generation)!;
    const y = START_Y + tierIndex * TIER_HEIGHT;

    // Sort preserved from the old tierLayout.ts: family groups
    // side by side, spouses adjacent, then the name.
    const sortedMembers = [...membersInGeneration].sort((a, b) => {
      const familyGroupA = getTierFamilyGroupId(a);
      const familyGroupB = getTierFamilyGroupId(b);
      if (familyGroupA !== familyGroupB) {
        return compareNames(familyGroupA, familyGroupB);
      }
      if (a.spouseId === b.id) return -1;
      if (b.spouseId === a.id) return 1;
      return compareNames(a.name, b.name);
    });

    const totalWidth =
      sortedMembers.length * NODE_WIDTH + (sortedMembers.length - 1) * HORIZONTAL_SPACING;
    const startX = -totalWidth / 2;

    sortedMembers.forEach((member, index) => {
      const x = startX + index * (NODE_WIDTH + HORIZONTAL_SPACING);
      positions[member.id] = { x, y };
      familyGroups[member.id] = getTierFamilyGroupId(member);
    });

    tiers.push({
      generation,
      y,
      members: sortedMembers.map((m) => m.id),
    });
  });

  return { positions, tiers, familyGroups };
};
