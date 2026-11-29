import type {
  CalendarSystem,
  GenealogicalEvent,
} from '../lib/genealogy/genealogical-event';

/**
 * Bentuk anggota keluarga yang dikonsumsi UI (legacy shape, hasil hidrasi
 * adapter oleh familyStore.hydrateMembers).
 *
 * Catatan kontrak gender: FamilyMemberRecord (src/lib/adapters/types.ts)
 * dan CreateMemberInput memakai union domain aplikasi
 * 'male' | 'female' | 'other'. Itu nilai yang benar-benar ditulis UI
 * (UnifiedMemberModal, seed template) dan hasil mapGender impor GEDCOM.
 * Payload SEX GEDCOM 7 verbatim (M/F/X/U) membawa nilai aslinya lewat
 * sexGed, bukan lewat gender, jadi union gender di sini mengikuti adapter.
 * Tanggal lahir/mati adalah string ISO (dipakai `new Date(...)` di kartu
 * dan parser statistik); entitas event lengkap ada di birthEvent /
 * deathEvent / marriageEvent.
 */
export interface FamilyMember {
  id: string;
  name: string;
  nickname?: string;
  marga?: string;
  /** Tanggal lahir ISO (YYYY-MM-DD) dari FamilyMemberRecord.birthDate. */
  birthDate?: string;
  /** Tanggal wafat ISO (YYYY-MM-DD) dari FamilyMemberRecord.deathDate. */
  deathDate?: string;
  /** v393: tanggal haul keluarga (override), NULL atau kosong = fallback deathDate. */
  haulOverrideDate?: string | null;
  /** Tempat lahir verbatim (FamilyMemberRecord.birthPlace). */
  birthPlace?: string;
  /** Domisili saat ini verbatim (FamilyMemberRecord.currentLocation). */
  currentLocation?: string;
  profession?: string;
  education?: string;
  /** Gender domain aplikasi: 'male' | 'female' | 'other' (kontrak adapter). */
  gender: 'male' | 'female' | 'other';
  /** GEDCOM 7 SEX payload verbatim (M/F/X/U atau nilai non-enum dari sumber). */
  sexGed?: string;
  photoUrl?: string;
  spouseId?: string;
  /** QA put-1 Temuan-3: semua pasangan dari rel spouse adapter; spouseId legacy = elemen pertama. */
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
  /** v468: asosiasi ASSO GEDCOM 7 hasil capture import (ParsedAssociation verbatim, kolom associations Json?). */
  associations?: unknown[];
  /**
   * v390 merge terpandu: id anggota primary bila baris ini sudah di-merge.
   * Kolom DB ada, tetapi belum dipetakan hydrateMembers karena
   * FamilyMemberRecord (kontrak adapter) belum mengeksposnya; UI Un-merge
   * membaca nilainya saat nanti tersedia.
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
