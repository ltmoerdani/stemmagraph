// Maps legacy gender values to the project canonical values (ADR 0011 phase 2, S1F2-B).
//
// The FamilyMember.gender field is a free-form String in the schema; legacy data holds
// a mix of English, abbreviations, and Indonesian. Values ALREADY used by
// the project (src/types/family.ts: gender 'male' | 'female'; used by
// UnifiedMemberModal, EditableMemberCard, MiniMap, ReactFlowFamilyTree,
// CanvasControls, FamilyMemberNode) are 'male' and 'female'.
//
// Explicit mapping table (lowercase keys, leading/trailing and double spaces
// folded, case-insensitive):
//   male   : "male", "m", "man", "boy", "laki-laki", "laki laki", "laki",
//            "lelaki", "pria"
//   female : "female", "f", "woman", "girl", "perempuan", "wanita", "cewek"
//   unknown: every other value, including the empty string, whitespace only,
//            null, and undefined
//
// Unbiased rule: empty/null/unknown input MUST return 'unknown' (an explicit
// neutral value). This function NEVER falls back to 'male' or 'female';
// guessing gender is not part of data mapping.
// Pure function: no side effects, no state, no imports.

/** Canonical gender value produced by the mapping. */
export type CanonicalGender = 'male' | 'female' | 'unknown'

/** Explicit mapping table; keys are already lowercase with whitespace folded. */
const GENDER_MAP: Readonly<Record<string, CanonicalGender>> = {
  // Full English words and abbreviations.
  male: 'male',
  m: 'male',
  man: 'male',
  boy: 'male',
  female: 'female',
  f: 'female',
  woman: 'female',
  girl: 'female',
  // Indonesian; "laki laki" with a space is accepted too.
  'laki-laki': 'male',
  'laki laki': 'male',
  laki: 'male',
  lelaki: 'male',
  pria: 'male',
  perempuan: 'female',
  wanita: 'female',
  cewek: 'female',
}

/**
 * Maps a legacy gender string to 'male' | 'female' | 'unknown'.
 * Never throws and never invents an answer: a value outside the mapping table
 * comes back as 'unknown'.
 */
export function mapGender(input: string | null | undefined): CanonicalGender {
  if (input === null || input === undefined) return 'unknown'
  const key = input.trim().replace(/\s+/g, ' ').toLowerCase()
  if (key.length === 0) return 'unknown'
  return GENDER_MAP[key] ?? 'unknown'
}
