// Pure module for validating and building the ASSO association form (v468).
// Derived directly from GEDCOM 7.0.18 spec evidence wake-355/wake-361
// (Sena workspace notes): the ASSO payload points to a record-INDI, ROLE
// has mandatory {1:1} cardinality, voidPtr @VOID@ + PHRASE covers a person
// not referenced by any INDI record, and xrefs must never be shown to
// users (spec section 1.3).
//
// Official spec example mirrored by the outside-tree person mode:
//   1 ASSO @VOID@
//   2 PHRASE Mr Stockdale
//   2 ROLE OTHER
//   3 PHRASE Teacher
//
// Module contract (in the style of assoRole.ts): pure functions, no
// fs/network/db, no side effects, no React dependency. Never throws.

import type { ParsedAssociation, AssoRole } from './assoRole'
import { ASSO_ROLE_VALUES } from './assoRole'

/** Person options in the picker: only existing INDI in the active tree. */
export interface AssoPersonOption {
  id: string
  name: string
}

/** Association form state before validation. */
export interface AssoFormInput {
  /** Person selected from the picker, null in outside-tree person mode. */
  person: AssoPersonOption | null
  /** Outside-tree person mode: ASSO @VOID@ + PHRASE name. */
  outsideTree: boolean
  /** Name of the outside-tree person (required when outsideTree). */
  outsideName: string
  /** Selected ROLE, empty when not yet chosen. */
  role: AssoRole | ''
  /** Free-form role PHRASE, required when role is OTHER. */
  rolePhrase: string
}

/** Form validation result: errors holds messages ready to display in the UI. */
export interface AssoFormValidation {
  ok: boolean
  errors: string[]
}

/**
 * Association form validation (AC2): ROLE must be filled in per {1:1}
 * cardinality; without ROLE the form refuses to save with a clear message.
 * Outside-tree person mode requires a name (for PHRASE), and role OTHER
 * requires a role PHRASE.
 */
export function validateAssoForm(input: AssoFormInput): AssoFormValidation {
  const errors: string[] = []
  if (input.role === '') {
    errors.push('Role is required for an association (GEDCOM 7 ROLE {1:1}).')
  }
  if (input.role === 'OTHER' && input.rolePhrase.trim() === '') {
    errors.push('Role OTHER requires a phrase describing the role.')
  }
  if (input.outsideTree && input.outsideName.trim() === '') {
    errors.push('Name of the person outside the tree is required.')
  }
  if (!input.outsideTree && input.person === null) {
    errors.push('Select a person from the tree.')
  }
  return { ok: errors.length === 0, errors }
}

/**
 * ParsedAssociation shape from a form that already passed validation
 * (AC1+AC3). Existing person: xref is the person id (INDI pointer).
 * Outside-tree person: xref null (written as @VOID@) with phrase = name,
 * and role OTHER carrying the role phrase, mirroring the official spec
 * example.
 */
export function buildAssociation(input: AssoFormInput): ParsedAssociation {
  const role: string = input.role === '' ? '' : input.role
  if (input.outsideTree) {
    return {
      xref: null,
      role: 'OTHER',
      roleResolved: { value: 'OTHER', phrase: null, raw: 'OTHER', known: true },
      phrase: input.outsideName.trim(),
    }
  }
  const xref = input.person === null ? null : input.person.id
  if (role === 'OTHER') {
    return {
      xref,
      role: 'OTHER',
      roleResolved: { value: 'OTHER', phrase: null, raw: 'OTHER', known: true },
      phrase: input.rolePhrase.trim() === '' ? undefined : input.rolePhrase.trim(),
    }
  }
  return {
    xref,
    role,
    roleResolved: { value: role as AssoRole, phrase: null, raw: role, known: true },
  }
}

/**
 * Association label for the UI (AC4): the xref is NEVER shown, the label
 * is always a name. An existing person uses the name from the person map;
 * @VOID@ uses the stored name PHRASE; with neither, a fallback is used.
 */
export function assoLabel(
  asso: ParsedAssociation,
  personNameById: (id: string) => string | undefined,
): string {
  if (asso.xref !== null && asso.xref !== undefined) {
    const name = personNameById(asso.xref)
    if (name !== undefined) return name
    return 'Unknown person'
  }
  if (asso.phrase !== undefined && asso.phrase !== '') return asso.phrase
  return 'Person outside the tree'
}

/** Role list for the UI dropdown, in spec enum document order. */
export const ASSO_ROLE_OPTIONS: readonly AssoRole[] = ASSO_ROLE_VALUES
