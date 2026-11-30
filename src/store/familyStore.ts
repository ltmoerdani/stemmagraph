import { create } from 'zustand';
import type { FamilyMember, FamilyStats, ViewMode, TreePosition } from '../types/family';
import { getAdapter } from '@/lib/adapters';
import type { CreateMemberInput, FamilyMemberRecord, MemberRelationship } from '@/lib/adapters';
import { isNameOnlyMember } from '@/types/redacted';
import { getTree } from '@/lib/offline/idb';
import { deserializeTree } from '@/lib/offline/familyStoreAdapter';
import { deriveSpouseFields, normalizeSpouseIds } from '@/lib/genealogy/spouse-normalize';
import type { ReconnectStatus } from '@/lib/offline/reconnect';

// v111 slice 2: reconnect refresh result status for the active tree.
// 'idle' means there is no result that needs a banner yet.
export type ReconnectState = 'idle' | ReconnectStatus;

// ─── Local extension for the haul override column ───────────
//
// haulOverrideDate (v393) already exists as a DB column and is already
// collected by UnifiedMemberModal, but it is not declared in the adapter
// contract (FamilyMemberRecord/CreateMemberInput) and src/lib/adapters/** is
// owned by another worker. This local extension keeps the save path intact
// without changing that worker's contract.

/** Adapter record + haul override column. */
type MemberRecordWithHaulOverride = FamilyMemberRecord & {
  haulOverrideDate?: string | null;
};

/** createMember payload + haul override column. */
type CreateMemberWithHaulOverride = CreateMemberInput & {
  haulOverrideDate?: string | null;
};

/** updateMember payload + haul override column. */
type UpdateMemberWithHaulOverride = Partial<FamilyMemberRecord> & {
  haulOverrideDate?: string | null;
};

// ─── Adapter ⟷ Legacy Type Bridge ──────────────────────────

/**
 * Merge adapter member records + relationships into the legacy FamilyMember type
 * that the UI components still consume.
 */
export function hydrateMembers(
  records: FamilyMemberRecord[],
  relationships: MemberRelationship[],
): FamilyMember[] {
  return records.map((r) => {
    const rels = relationships.filter((rel) => rel.memberId === r.id || rel.relatedId === r.id);

    // QA put-1 Finding-3: collect ALL spouse rels, not just the first find(),
    // so a member with multiple partners does not only hold the old partner.
    // spouseId legacy is still filled with the first partner for
    // compatibility. The mock seed stores spouse rels in both directions, so
    // dedup while preserving order. GOAL v419 AC3: partner id translation goes
    // through the normalization helper (spouseIds is the source of truth,
    // legacy spouseId = first element).
    const allSpouseIds = rels
      .filter((rel) => rel.type === 'spouse')
      .map((rel) => (rel.memberId === r.id ? rel.relatedId : rel.memberId));
    const { spouseIds, spouseId } = deriveSpouseFields(allSpouseIds);

    const parentIds = rels
      .filter((rel) => rel.type === 'parent' && rel.relatedId === r.id)
      .map((rel) => rel.memberId);

    const childrenIds = rels
      .filter((rel) => rel.type === 'parent' && rel.memberId === r.id)
      .map((rel) => rel.relatedId);

    const siblingIds = rels
      .filter((rel) => rel.type === 'sibling' && rel.memberId === r.id)
      .map((rel) => rel.relatedId);

    // v261-ii phase ii: name-only payload (server redaction v261-i) is
    // hydrated into a render-safe shape without changing full payload
    // behavior. marga & haulOverrideDate are mapped too: without this, values
    // already stored in the adapter are lost again on fetchMembers (the edit
    // modal shows empty). Both are treated as identity details, so they are
    // also hidden on redacted payloads.
    const redacted = isNameOnlyMember(r);
    // FamilyMemberRecord already satisfies the NameOnlyMember shape
    // structurally, so TypeScript narrows the "not redacted" branch to never
    // and rejects full field access. The record alias (a single local cast
    // that is already used here) reads the full shape; that branch is never
    // evaluated on a name-only payload.
    const record = r as MemberRecordWithHaulOverride;
    return {
      id: record.id,
      name: record.name,
      nickname: redacted ? undefined : record.nickname,
      marga: redacted ? undefined : record.marga,
      birthDate: redacted ? '' : record.birthDate,
      deathDate: redacted ? undefined : record.deathDate,
      haulOverrideDate: redacted ? undefined : record.haulOverrideDate,
      birthPlace: redacted ? undefined : record.birthPlace,
      currentLocation: redacted ? undefined : record.currentLocation,
      profession: redacted ? undefined : record.profession,
      education: redacted ? undefined : record.education,
      gender: redacted ? 'other' : record.gender,
      photoUrl: redacted ? undefined : record.photoUrl,
      spouseId: spouseId,
      spouseIds: spouseIds,
      parentIds: parentIds.length ? parentIds : undefined,
      childrenIds: childrenIds.length ? childrenIds : undefined,
      siblingIds: siblingIds.length ? siblingIds : undefined,
      email: redacted ? undefined : record.email,
      phone: redacted ? undefined : record.phone,
      isAlive: record.isAlive,
      generation: redacted ? (record.generation ?? 0) : record.generation,
      maritalStatus: redacted ? 'single' : record.maritalStatus,
      created_at: redacted ? undefined : record.createdAt,
      updated_at: redacted ? undefined : record.updatedAt,
    };
  });
}

interface FamilyStore {
  members: FamilyMember[];
  /** Adapter-layer member records, kept as the canonical export source. */
  records: FamilyMemberRecord[];
  /** Adapter-layer relationships, kept as the canonical export source. */
  relationships: MemberRelationship[];
  selectedMember: FamilyMember | null;
  searchQuery: string;
  viewMode: ViewMode;
  treePosition: TreePosition;
  stats: FamilyStats;
  editMode: boolean;
  hasUnsavedChanges: boolean;
  currentFamilyTreeId: string | null;
  isLoading: boolean;
  /** GOAL v109 slice 2: true when members are filled from an offline snapshot because the adapter fetch failed. */
  offlineLoaded: boolean;
  /** GOAL v111 slice 2: last reconnect refresh result for the active tree. */
  reconnectStatus: ReconnectState;
  /** GOAL v112 slice 3: number of outbox entries waiting to be sent; 0 means empty. */
  outboxPendingCount: number;
  /** GOAL v112 slice 3: outbox send confirmation dialog is open. */
  outboxConfirmOpen: boolean;
  /** GOAL v112 slice 3: last outbox send result for the banner status row. */
  outboxStatus: 'idle' | 'flushed' | 'failed';

  // Actions
  fetchMembers: (treeId: string) => Promise<void>;
  setMembers: (members: FamilyMember[]) => void;
  setSelectedMember: (member: FamilyMember | null) => void;
  setSearchQuery: (query: string) => void;
  setViewMode: (mode: Partial<ViewMode>) => void;
  setTreePosition: (position: Partial<TreePosition>) => void;
  setEditMode: (enabled: boolean) => void;
  setHasUnsavedChanges: (hasChanges: boolean) => void;
  setCurrentFamilyTreeId: (id: string | null) => void;
  updateStats: () => void;
  addMember: (member: FamilyMember) => Promise<string>;
  updateMember: (id: string, updates: Partial<FamilyMember>) => Promise<void>;
  deleteMember: (id: string) => Promise<void>;
  /** S-14 fix: return the adapter record id (not the caller's local id). */
  addMemberWithRelationship: (member: FamilyMember, relationshipType: string, targetMemberId: string) => Promise<string>;
  /**
   * BUG 1 fix: relationships drawn by hand on the canvas (onConnect) must be
   * saved to the adapter, not only live in local React Flow state.
   * memberId/relatedId follow the edge convention: parent = (parent, child),
   * spouse & sibling = partner as-is. Returns the record from the adapter.
   */
  addRelationship: (
    memberId: string,
    relatedId: string,
    type: 'parent' | 'spouse' | 'sibling',
  ) => Promise<MemberRelationship>;
  /** GOAL v111 slice 2: record the reconnect refresh result from the App wiring. */
  setReconnectStatus: (status: ReconnectState) => void;
  /** GOAL v112 slice 3: outbox state setter for the banner and dialog. */
  setOutboxPendingCount: (count: number) => void;
  setOutboxConfirmOpen: (open: boolean) => void;
  setOutboxStatus: (status: 'idle' | 'flushed' | 'failed') => void;
}

function mapRelationshipType(uiType: string): MemberRelationship['type'] | null {
  switch (uiType) {
    case 'husband':
    case 'wife':
    case 'partner':
      return 'spouse';
    case 'father':
    case 'mother':
    case 'grandfather':
    case 'grandmother':
    case 'both_parents':
      return 'parent';
    case 'biological_child':
    case 'step_child':
    case 'adopted_child':
    case 'grandchild':
    case 'great_grandchild':
      return 'child';
    case 'brother':
    case 'sister':
    case 'sibling':
      return 'sibling';
    default:
      return null;
  }
}

export const useFamilyStore = create<FamilyStore>((set, get) => ({
  members: [],
  records: [],
  relationships: [],
  selectedMember: null,
  searchQuery: '',
  viewMode: {
    type: 'tree',
    zoom: 75,
    showDeceased: true,
    showAlive: true,
    selectedGeneration: null,
  },
  treePosition: {
    x: 0,
    y: 0,
    scale: 1,
  },
  editMode: false,
  hasUnsavedChanges: false,
  currentFamilyTreeId: null,
  isLoading: false,
  offlineLoaded: false,
  reconnectStatus: 'idle',
  outboxPendingCount: 0,
  outboxConfirmOpen: false,
  outboxStatus: 'idle',
  stats: {
    totalMembers: 0,
    totalGenerations: 0,
    maleCount: 0,
    femaleCount: 0,
    ageDistribution: {
      '0-18': 0,
      '19-35': 0,
      '36-60': 0,
      '60+': 0,
    },
    locationDistribution: {},
  },

  fetchMembers: async (treeId: string) => {
    set({ isLoading: true, currentFamilyTreeId: treeId });
    try {
      const adapter = getAdapter();
      const [records, relationships] = await Promise.all([
        adapter.listMembers(treeId),
        adapter.listRelationships(treeId),
      ]);
      const members = hydrateMembers(records, relationships);
      // records/relationships are kept unmerged so exports read the
      // canonical adapter layer instead of the legacy UI shape.
      // v111 slice 2: fresh server data means the v109 offline fallback is no
      // longer relevant; the offline banner goes down and the reconnect status
      // returns to neutral.
      set({ members, records, relationships, isLoading: false, offlineLoaded: false, reconnectStatus: 'idle' });
      get().updateStats();
    } catch {
      // GOAL v109 slice 2: adapter fetch failed (e.g. connection lost), try to
      // load the last snapshot from IndexedDB as an offline fallback. A missing
      // or invalid snapshot is ignored silently; the fetchMembers success path
      // is untouched.
      try {
        const raw = await getTree(treeId);
        if (raw !== null) {
          const tree = deserializeTree(raw);
          // GOAL v419 AC3: an old offline snapshot (pre spouseIds) still
          // reads; on-read normalization builds spouseIds from the legacy
          // spouseId without changing the stored snapshot.
          const members = (tree.members as unknown as FamilyMember[]).map(normalizeSpouseIds);
          set({ members, offlineLoaded: true });
        }
      } catch {
        // silent no-op: offline fallback not available
      }
      set({ isLoading: false });
    }
  },

  setMembers: (members) => {
    set({ members });
    get().updateStats();
  },

  setSelectedMember: (member) => set({ selectedMember: member }),

  setSearchQuery: (query) => set({ searchQuery: query }),

  setViewMode: (mode) => set((state) => ({
    viewMode: { ...state.viewMode, ...mode },
  })),

  setTreePosition: (position) => set((state) => ({
    treePosition: { ...state.treePosition, ...position },
  })),

  setEditMode: (enabled) => set({ editMode: enabled }),

  setHasUnsavedChanges: (hasChanges) => set({ hasUnsavedChanges: hasChanges }),

  setCurrentFamilyTreeId: (id: string | null) => set({ currentFamilyTreeId: id }),

  updateStats: () => {
    const { members } = get();
    const currentYear = new Date().getFullYear();

    const stats: FamilyStats = {
      totalMembers: members.length,
      totalGenerations: Math.max(...members.map((m: FamilyMember) => m.generation), 0),
      maleCount: members.filter((m: FamilyMember) => m.gender === 'male').length,
      femaleCount: members.filter((m: FamilyMember) => m.gender === 'female').length,
      ageDistribution: {
        '0-18': 0,
        '19-35': 0,
        '36-60': 0,
        '60+': 0,
      },
      locationDistribution: {},
    };

    members.forEach((member: FamilyMember) => {
      const calculateAge = (m: FamilyMember): number => {
        const birthYear = new Date(m.birthDate ?? '').getFullYear();
        if (m.isAlive) return currentYear - birthYear;
        return m.deathDate ? new Date(m.deathDate).getFullYear() - birthYear : 0;
      };

      const age = calculateAge(member);

      if (age <= 18) stats.ageDistribution['0-18']++;
      else if (age <= 35) stats.ageDistribution['19-35']++;
      else if (age <= 60) stats.ageDistribution['36-60']++;
      else stats.ageDistribution['60+']++;

      if (member.currentLocation) {
        stats.locationDistribution[member.currentLocation] =
          (stats.locationDistribution[member.currentLocation] || 0) + 1;
      }
    });

    set({ stats });
  },

  addMember: async (newMember: FamilyMember) => {
    const adapter = getAdapter();
    const treeId = get().currentFamilyTreeId;
    // S-14 U4: no active tree is a real save error, never a silent drop.
    if (!treeId) throw new Error('No active family tree. Please open or create a family tree first, then add the member again.');

    // S-14 fix (QA put-1 T1): the canonical id is only the one created by the
    // adapter. Return it so the caller (reveal modal) uses the same id as the
    // store. marga & haulOverrideDate are required here: both are collected by
    // the modal, and the explicit field list below is the only way their values
    // reach the adapter. birthDate is required in CreateMemberInput; an empty
    // string is equivalent to undefined because the server drops empty values
    // (dropEmptyBirthDate -> DB default).
    const createPayload: CreateMemberWithHaulOverride = {
      name: newMember.name,
      nickname: newMember.nickname,
      marga: newMember.marga,
      gender: newMember.gender,
      birthDate: newMember.birthDate ?? '',
      birthPlace: newMember.birthPlace,
      isAlive: newMember.isAlive ?? true,
      deathDate: newMember.deathDate,
      haulOverrideDate: newMember.haulOverrideDate ?? undefined,
      generation: newMember.generation || 1,
      maritalStatus: newMember.maritalStatus || 'single',
    };
    const record = await adapter.createMember(treeId, createPayload);

    // Re-fetch to get hydrated members with relationships
    await get().fetchMembers(treeId);
    return record.id;
  },

  updateMember: async (id: string, updates: Partial<FamilyMember>) => {
    const adapter = getAdapter();
    // marga & haulOverrideDate are forwarded too. haulOverrideDate uses
    // presence/absence semantics: the modal always writes this key (undefined
    // when the member is alive or the date is cleared), so undefined from a
    // caller that includes the key means "remove override" and is sent as null
    // (server v393 treats null/'' as removal). A caller that does not mention
    // the key at all does not touch the column.
    const updatePayload: UpdateMemberWithHaulOverride = {
      name: updates.name,
      nickname: updates.nickname,
      marga: updates.marga,
      birthDate: updates.birthDate,
      deathDate: updates.deathDate,
      birthPlace: updates.birthPlace,
      currentLocation: updates.currentLocation,
      profession: updates.profession,
      education: updates.education,
      gender: updates.gender,
      photoUrl: updates.photoUrl,
      email: updates.email,
      phone: updates.phone,
      isAlive: updates.isAlive,
      generation: updates.generation,
      maritalStatus: updates.maritalStatus,
      haulOverrideDate: 'haulOverrideDate' in updates ? updates.haulOverrideDate ?? null : undefined,
    };
    await adapter.updateMember(id, updatePayload);

    // Optimistic update + re-fetch
    const treeId = get().currentFamilyTreeId;
    if (treeId) await get().fetchMembers(treeId);
    set({ hasUnsavedChanges: true });
  },

  deleteMember: async (id: string) => {
    const adapter = getAdapter();
    await adapter.deleteMember(id);

    const treeId = get().currentFamilyTreeId;
    if (treeId) await get().fetchMembers(treeId);
    set({ hasUnsavedChanges: true });
  },

  addMemberWithRelationship: async (member, relationshipType, targetMemberId) => {
    const adapter = getAdapter();
    const treeId = get().currentFamilyTreeId;
    // S-14 U4: no active tree is a real save error, never a silent drop.
    if (!treeId) throw new Error('No active family tree. Please open or create a family tree first, then add the member again.');

    const { members } = get();
    const targetMember = members.find((m) => m.id === targetMemberId);
    // QA put-1 Finding-4: a missing target is a real error, not a silent one.
    // Name the target name and id so it is easy to trace from the UI or logs.
    if (!targetMember) {
      throw new Error(
        `Target member for the relationship was not found (id: ${targetMemberId}). Refresh the family tree and try again.`,
      );
    }

    // Calculate generation based on relationship type
    let newGeneration = targetMember.generation;
    switch (relationshipType) {
      case 'father':
      case 'mother':
      case 'grandfather':
      case 'grandmother':
      case 'both_parents':
        newGeneration = targetMember.generation - 1;
        break;
      case 'biological_child':
      case 'step_child':
      case 'adopted_child':
        newGeneration = targetMember.generation + 1;
        break;
      case 'grandchild':
        newGeneration = targetMember.generation + 2;
        break;
      case 'great_grandchild':
        newGeneration = targetMember.generation + 3;
        break;
    }

    // Create member via adapter.
    // The related-modal path uses this action instead of addMember, so marga &
    // haulOverrideDate must be forwarded here too.
    const createPayload: CreateMemberWithHaulOverride = {
      name: member.name,
      nickname: member.nickname,
      marga: member.marga,
      gender: member.gender,
      birthDate: member.birthDate ?? '',
      birthPlace: member.birthPlace,
      isAlive: member.isAlive ?? true,
      deathDate: member.deathDate,
      haulOverrideDate: member.haulOverrideDate ?? undefined,
      generation: newGeneration,
      maritalStatus: member.maritalStatus || 'single',
    };
    const record = await adapter.createMember(treeId, createPayload);

    // Create relationship via adapter
    const relType = mapRelationshipType(relationshipType);
    if (relType === 'child') {
      // QA put-1 Finding-2 (OPTION-1): the child relationship direction is
      // stored as a parent edge (memberId = parent, relatedId = child),
      // consistent with the mock.adapter seed convention and the
      // hydrateMembers reader that only understands type 'parent' with
      // relatedId === member. Without this, the parentChild edge is never
      // formed after a re-hydration.
      await adapter.createRelationship(treeId, targetMemberId, record.id, 'parent');
    } else if (relType) {
      await adapter.createRelationship(treeId, record.id, targetMemberId, relType);
    }

    // Re-fetch to get consistent state
    await get().fetchMembers(treeId);
    // S-14 fix (QA put-1 T1): return the adapter record id, not the local id
    // of the member payload. The reveal modal chain depends on this value.
    return record.id;
  },

  addRelationship: async (memberId, relatedId, type) => {
    const adapter = getAdapter();
    const treeId = get().currentFamilyTreeId;
    // Same guard as addMember/addMemberWithRelationship: without an active
    // tree this is a real error, not a silent write that then disappears.
    if (!treeId) throw new Error('No active family tree. Please open or create a family tree first, then connect these members again.');

    const relationship = await adapter.createRelationship(treeId, memberId, relatedId, type);

    // Re-fetch so the canonical edges (createFamilyEdgeSpecs on the canvas) are
    // built from server relationships, not from local state.
    await get().fetchMembers(treeId);
    return relationship;
  },

  setReconnectStatus: (status) => set({ reconnectStatus: status }),
  setOutboxPendingCount: (count) => set({ outboxPendingCount: count }),
  setOutboxConfirmOpen: (open) => set({ outboxConfirmOpen: open }),
  setOutboxStatus: (status) => set({ outboxStatus: status }),
}));