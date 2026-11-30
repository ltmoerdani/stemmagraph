import type {
  CalendarSystem,
  GenealogicalEvent,
} from '../lib/genealogy/genealogical-event';

/**
 * Family member shape consumed by the UI (legacy shape, the result of adapter
 * hydration by familyStore.hydrateMembers).
 *
 * Gender contract note: FamilyMemberRecord (src/lib/adapters/types.ts) and
 * CreateMemberInput use the application domain union
 * 'male' | 'female' | 'other'. Those are the values actually written by the UI
 * (UnifiedMemberModal, seed template) and by mapGender on GEDCOM import. The
 * verbatim GEDCOM 7 SEX payload (M/F/X/U) carries its raw value through
 * sexGed, not through gender, so the gender union here follows the adapter.
 * Birth and death dates are ISO strings (used with `new Date(...)` in cards and
 * the stats parser); full event entities live in birthEvent / deathEvent /
 * marriageEvent.
 */
export interface FamilyMember {
  id: string;
  name: string;
  nickname?: string;
  marga?: string;
  /** Birth date as ISO (YYYY-MM-DD) from FamilyMemberRecord.birthDate. */
  birthDate?: string;
  /** Death date as ISO (YYYY-MM-DD) from FamilyMemberRecord.deathDate. */
  deathDate?: string;
  /** v393: family haul (annual death commemoration) date override; NULL or empty = fall back to deathDate. */
  haulOverrideDate?: string | null;
  /** Birth place verbatim (FamilyMemberRecord.birthPlace). */
  birthPlace?: string;
  /** Current residence verbatim (FamilyMemberRecord.currentLocation). */
  currentLocation?: string;
  profession?: string;
  education?: string;
  /** Application domain gender: 'male' | 'female' | 'other' (adapter contract). */
  gender: 'male' | 'female' | 'other';
  /** GEDCOM 7 SEX payload verbatim (M/F/X/U or a non-enum value from the source). */
  sexGed?: string;
  photoUrl?: string;
  spouseId?: string;
  /** QA put-1 Finding-3: all partners from the adapter spouse rels; legacy spouseId = first element. */
  spouseIds?: string[];
  parentIds?: string[];
  childrenIds?: string[];
  siblingIds?: string[];
  email?: string;
  phone?: string;
  isAlive: boolean;
  generation: number;
  maritalStatus: 'single' | 'married' | 'divorced' | 'widowed';
  /** Gap 0.6: source references for this member (for citations, sourcing). */
  sourceIds?: string[];
  /** Gap 0.6: calendar event entities for birth/death/marriage events. */
  birthEvent?: GenealogicalEvent;
  deathEvent?: GenealogicalEvent;
  marriageEvent?: GenealogicalEvent;
  /** Gap 0.6: place entity references. */
  placeIds?: string[];
  /** Gap 0.6: calendar system for the family (optional, non-breaking). */
  calendarSystem?: CalendarSystem;
  /** Gap 0.6: privacy status inheritance from events. */
  privacyStatus?: 'shared' | 'private';
  /** v468: GEDCOM 7 ASSO associations captured at import (ParsedAssociation verbatim, associations Json? column). */
  associations?: unknown[];
  /**
   * v390 guided merge: primary member id when this row has been merged.
   * The DB column exists, but hydrateMembers does not map it yet because
   * FamilyMemberRecord (adapter contract) does not expose it; the Un-merge UI
   * will read the value once it becomes available.
   */
  mergedIntoId?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface FamilyStats {
  totalMembers: number;
  totalGenerations: number;
  maleCount: number;
  femaleCount: number;
  ageDistribution: {
    '0-18': number;
    '19-35': number;
    '36-60': number;
    '60+': number;
  };
  locationDistribution: Record<string, number>;
}

export interface ViewMode {
  type: 'tree' | 'card' | 'list';
  zoom: number;
  showDeceased: boolean;
  showAlive: boolean;
  selectedGeneration: number | null;
}

export interface TreePosition {
  x: number;
  y: number;
  scale: number;
}

/**
 * Utility types for better TypeScript compatibility
 */
export type SortDirection = 'asc' | 'desc';

export type RelationshipType = 
  | 'parent' 
  | 'child' 
  | 'spouse' 
  | 'sibling' 
  | 'grandparent' 
  | 'grandchild';

export interface SortConfig<T = string> {
  field: T;
  direction: SortDirection;
}

export interface Position {
  x: number;
  y: number;
}

export interface FamilyTreeConnectionPoint extends Position {
  type: 'parent' | 'child' | 'spouse' | 'sibling';
  memberId: string;
}
