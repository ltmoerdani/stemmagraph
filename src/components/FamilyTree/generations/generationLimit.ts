import type { FamilyMember } from '../../../types/family';

/**
 * Default generation limit (S-09 AC2): the tree opens with only generations 1-5
 * from the oldest root rendered in full. The number 5 is final-via-acceptance-test.
 */
export const DEFAULT_GENERATION_LIMIT = 5;

/** Generation limit state; pure data, held by the component. */
export interface GenerationLimitState {
  /** Number of generations (from the oldest root) rendered in full. */
  maxGenerations: number;
  /** Branches (node id) expanded beyond the limit. */
  expandedBranches: ReadonlySet<string>;
  /** Full expansion of the whole tree via an explicit control. */
  fullExpand: boolean;
}

export const DEFAULT_GENERATION_LIMIT_STATE: GenerationLimitState = {
  maxGenerations: DEFAULT_GENERATION_LIMIT,
  expandedBranches: new Set<string>(),
  fullExpand: false,
};

export interface GenerationLimitResult {
  /** Members that may be rendered. */
  visibleMembers: FamilyMember[];
  /** The oldest root generation as the counting baseline. */
  rootGeneration: number;
  /** Visible member ids that have hidden descendants -> their count. */
  hiddenDescendantCounts: Map<string, number>;
  /** Highest generation limit rendered in full (exclusive), from rootGeneration. */
  renderCutoffGeneration: number;
}

/**
 * Child index per parent, from parentIds (authoritative).
 * Pure: does not touch the store.
 */
export const buildChildMap = (members: FamilyMember[]): Map<string, string[]> => {
  const childMap = new Map<string, string[]>();
  for (const member of members) {
    if (!member.parentIds || member.parentIds.length === 0) continue;
    for (const parentId of member.parentIds) {
      const bucket = childMap.get(parentId);
      if (bucket) {
        bucket.push(member.id);
      } else {
        childMap.set(parentId, [member.id]);
      }
    }
  }
  return childMap;
};

/** The oldest root generation (minimum generation value in the dataset). */
export const findRootGeneration = (members: FamilyMember[]): number => {
  if (members.length === 0) return 0;
  let root = Number.POSITIVE_INFINITY;
  for (const member of members) {
    const generation = member.generation ?? 0;
    if (generation < root) root = generation;
  }
  return Number.isFinite(root) ? root : 0;
};

/** Total generation span of the tree (max - min + 1), for the size label. */
export const countGenerationSpan = (members: FamilyMember[]): number => {
  if (members.length === 0) return 0;
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const member of members) {
    const generation = member.generation ?? 0;
    if (generation < min) min = generation;
    if (generation > max) max = generation;
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return 0;
  return max - min + 1;
};

/** Whether the member has an ancestor currently being expanded (open branch). */
const hasExpandedAncestor = (
  member: FamilyMember,
  byId: Map<string, FamilyMember>,
  expandedBranches: ReadonlySet<string>
): boolean => {
  let frontier: string[] | undefined = member.parentIds;
  const seen = new Set<string>([member.id]);
  while (frontier && frontier.length > 0) {
    const next: string[] = [];
    for (const parentId of frontier) {
      if (expandedBranches.has(parentId)) return true;
      if (seen.has(parentId)) continue;
      seen.add(parentId);
      const parent = byId.get(parentId);
      if (parent?.parentIds) next.push(...parent.parentIds);
    }
    frontier = next;
  }
  return false;
};

/**
 * Apply the generation limit (S-09 AC2), pure function.
 *
 * Visibility rule: a member is visible when its generation falls in the window
 * [rootGeneration, rootGeneration + maxGenerations) OR an ancestor
 * is expanded (expand per branch lowers every descendant of that
 * branch). fullExpand shows everything.
 */
export const applyGenerationLimit = (
  members: FamilyMember[],
  state: GenerationLimitState = DEFAULT_GENERATION_LIMIT_STATE
): GenerationLimitResult => {
  const rootGeneration = findRootGeneration(members);
  const cutoff = rootGeneration + Math.max(1, state.maxGenerations);

  if (state.fullExpand) {
    return {
      visibleMembers: members,
      rootGeneration,
      hiddenDescendantCounts: new Map<string, number>(),
      renderCutoffGeneration: Number.POSITIVE_INFINITY,
    };
  }

  const byId = new Map(members.map((member) => [member.id, member]));
  const visible = new Map<string, FamilyMember>();
  for (const member of members) {
    const generation = member.generation ?? 0;
    const withinWindow = generation < cutoff && generation >= rootGeneration;
    if (withinWindow || hasExpandedAncestor(member, byId, state.expandedBranches)) {
      visible.set(member.id, member);
    }
  }

  // Count hidden descendants per visible member (for the +N indicator).
  const childMap = buildChildMap(members);
  const subtreeSize = new Map<string, number>();
  const countSubtree = (id: string): number => {
    const cached = subtreeSize.get(id);
    if (cached !== undefined) return cached;
    let total = 1; // the member itself
    for (const childId of childMap.get(id) ?? []) {
      total += countSubtree(childId);
    }
    subtreeSize.set(id, total);
    return total;
  };
  const hiddenDescendantCounts = new Map<string, number>();
  const countHidden = (id: string): number => {
    let hidden = 0;
    for (const childId of childMap.get(id) ?? []) {
      if (!visible.has(childId)) {
        hidden += countSubtree(childId);
      } else {
        hidden += countHidden(childId);
      }
    }
    return hidden;
  };
  for (const id of visible.keys()) {
    const hidden = countHidden(id);
    if (hidden > 0) hiddenDescendantCounts.set(id, hidden);
  }

  return {
    visibleMembers: Array.from(visible.values()),
    rootGeneration,
    hiddenDescendantCounts,
    renderCutoffGeneration: cutoff,
  };
};

/** Open one branch: adds the node id to expandedBranches (immutable). */
export const expandBranch = (
  state: GenerationLimitState,
  branchNodeId: string
): GenerationLimitState => ({
  ...state,
  fullExpand: false,
  expandedBranches: new Set(state.expandedBranches).add(branchNodeId),
});

/**
 * Close all branches + turn off full expansion: the limit returns to default
 * (S-09 AC2: collapse restores the limit).
 */
export const collapseToDefaultLimit = (
  state: GenerationLimitState,
  maxGenerations: number = state.maxGenerations
): GenerationLimitState => ({
  maxGenerations,
  expandedBranches: new Set<string>(),
  fullExpand: false,
});

/** Full expansion of the whole tree (explicit control, UI must confirm). */
export const expandAllGenerations = (state: GenerationLimitState): GenerationLimitState => ({
  ...state,
  fullExpand: true,
});
