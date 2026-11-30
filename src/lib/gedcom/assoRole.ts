// Pure ASSO/ROLE GEDCOM 7 module (v405 phase 1): the association role enum
// and the association data shape between individuals captured on import.
//
// GEDCOM 7.0.18 spec (official term pages on gedcom.io, verified 26 Oct
// 2026, evidence notes/956):
//   - ASSO {0:M} under an INDI record, payload is a pointer to a record-INDI
//     or the voidPtr @VOID@ provided a PHRASE explains it.
//   - ROLE {1:1} is REQUIRED under ASSO: an association without ROLE is an
//     invalid file. Enum of 15 values: CHIL, CLERGY, FATH, FRIEND, GODP,
//     HUSB, MOTH, MULTIPLE, NGHBR, OFFICIATOR, PARENT, SPOU, WIFE, WITN,
//     OTHER.
//   - PHRASE {0:1} under ROLE (OTHER should carry a PHRASE).
//
// Module contract (in the style of relationship-enum.ts): pure functions,
// no fs/network/db, no side effects, no dependencies. The enum is
// case-sensitive and never normalized. Never throws an error.

/** Valid ROLE values under ASSO per the GEDCOM 7.0.18 spec enumset-ROLE. */
export const ASSO_ROLE_VALUES = [
  'CHIL',
  'CLERGY',
  'FATH',
  'FRIEND',
  'GODP',
  'HUSB',
  'MOTH',
  'MULTIPLE',
  'NGHBR',
  'OFFICIATOR',
  'PARENT',
  'SPOU',
  'WIFE',
  'WITN',
  'OTHER',
] as const

export type AssoRole = (typeof ASSO_ROLE_VALUES)[number]

/** ROLE enum resolution result, following the EnumResolution pattern in relationship-enum.ts. */
export type AssoRoleResolution = {
  value: AssoRole | null
  phrase: string | null
  raw: string
  known: boolean
}

/**
 * Case-sensitive ROLE enum resolution without normalization: a known value
 * yields a filled value, anything else yields null with the raw payload
 * kept intact.
 */
export function resolveAssoRole(raw: string): AssoRoleResolution {
  const known = (ASSO_ROLE_VALUES as readonly string[]).includes(raw)
  if (known) {
    return { value: raw as AssoRole, phrase: null, raw, known: true }
  }
  return { value: null, phrase: raw, raw, known: false }
}

/** One record-level ASSO association on an INDI captured from import (verbatim). */
export interface ParsedAssociation {
  /** Target pointer without the @ signs, or null for @VOID@ (no target record). */
  xref: string | null
  /** ROLE payload exactly as-is (e.g. 'WITN', or a non-enum value). */
  role: string
  /** resolveAssoRole result for role: known when it is one of the 15 enum values. */
  roleResolved: AssoRoleResolution
  /** PHRASE payload under ROLE, or undefined when absent. */
  phrase?: string
}
