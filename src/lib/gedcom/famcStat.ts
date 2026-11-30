// Pure FAMC-STAT passthrough module for GEDCOM 7 (STG v125 phase i, T0d round-trip
// fidelity).
//
// GEDCOM 7 defines STAT as a level +2 substructure under FAMC
// (https://gedcom.io/terms/v7/FAMC-STAT) with an Enum payload of exactly 3 values:
//   CHALLENGED : the child-parent relationship is disputed
//   DISPROVEN  : the relationship is proven wrong
//   PROVEN     : the relationship is proven valid
// FAMC.STAT cardinality is {0:1} (at most one per FAMC).
//
// Behaviour contract (parseEventDate/mapGender style):
//   - Pure functions: no fs/network/db, no side effects, no state.
//     The only import is the vendor gedcstruct struct, the same data
//     layer used by importIndividuals/exportGedcom70.
//   - Payload values outside the three enums, including the empty string, are
//     IGNORED: they come back as nil plus an 'invalid-stat' warning. Invalid
//     values are never mapped to another relationship status (no sharpening).
//   - More than one STAT on a single FAMC: the FIRST value is used,
//     the rest produce a 'duplicate-stat' warning.
//   - A FAMC without STAT comes back as nil, without a warning.
//   - Never throws an error.

import { GEDCStruct } from './vendor/gedcstruct.js'

/** FAMC.STAT enum values per the GEDCOM 7 specification. */
export type FamcStatValue = 'CHALLENGED' | 'DISPROVEN' | 'PROVEN'

/** Structured warning produced while parsing FAMC.STAT. */
export interface FamcStatWarning {
  /** Substructure tag that triggered the warning ('STAT'). */
  tag: 'STAT'
  /** Warning code: 'invalid-stat' or 'duplicate-stat'. */
  warning: 'invalid-stat' | 'duplicate-stat'
  /** Raw payload that triggered the warning, unchanged (except trimming). */
  raw: string
}

/** FAMC.STAT parse result: the enum value or nil, plus warnings. */
export interface FamcStatResult {
  /** Valid enum value, or undefined when nil or invalid. */
  value: FamcStatValue | undefined
  /** Parse warnings, in document line order. */
  warnings: FamcStatWarning[]
}

/** Explicit enum table; the payload must match exactly after trimming. */
const FAMC_STAT_ENUM: Readonly<Record<string, FamcStatValue>> = {
  CHALLENGED: 'CHALLENGED',
  DISPROVEN: 'DISPROVEN',
  PROVEN: 'PROVEN',
}

/**
 * Parse the STAT substructure at level +2 under one FAMC struct.
 * Only sub-structures directly under FAMC are inspected (exactly +2 deep
 * from INDI, +1 level from FAMC). Values outside the enum are ignored and
 * reported as warnings; they are never mapped to another relationship status.
 */
export function parseFamcStat(famc: GEDCStruct | undefined): FamcStatResult {
  const warnings: FamcStatWarning[] = []
  if (famc === undefined) return { value: undefined, warnings }

  let value: FamcStatValue | undefined = undefined
  for (const sub of famc.sub) {
    if (sub.tag !== 'STAT') continue
    const raw = typeof sub.payload === 'string' ? sub.payload.trim() : ''
    const mapped = FAMC_STAT_ENUM[raw]
    if (mapped !== undefined) {
      if (value === undefined) {
        value = mapped
      } else {
        warnings.push({ tag: 'STAT', warning: 'duplicate-stat', raw })
        break
      }
    } else {
      warnings.push({ tag: 'STAT', warning: 'invalid-stat', raw })
    }
  }

  return { value, warnings }
}

/**
 * Produces a GEDCOM STAT line from one enum value.
 * When value is undefined it returns undefined so the caller never writes a
 * STAT line; file output without STAT stays byte-identical.
 */
export function serializeFamcStat(
  value: FamcStatValue | undefined,
): string | undefined {
  if (value === undefined) return undefined
  if (FAMC_STAT_ENUM[value] === undefined) return undefined
  return `STAT ${value}`
}

/**
 * Struct counterpart on the export side: when value is present, produce one
 * STAT struct with the enum payload under sup; when nil, return undefined so
 * the caller adds no sub-structure at all (no STAT, no other sub). Pure
 * function, with no side effects beyond the vendor struct parent-child
 * relationship of its target.
 */
export function serializeFamcStatStruct(
  value: FamcStatValue | undefined,
  sup: GEDCStruct,
): GEDCStruct | undefined {
  if (value === undefined) return undefined
  if (FAMC_STAT_ENUM[value] === undefined) return undefined
  return new GEDCStruct('STAT', sup, undefined, value)
}
