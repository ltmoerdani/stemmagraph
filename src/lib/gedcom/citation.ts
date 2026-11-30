// ParsedCitation type definition and capture helpers for event-level GEDCOM
// 7.0 citations (v151-i).
//
// This module's contract is pure: no DB, no env, no network, no import of
// react/zustand. The pure core rule applies: no commercial code.
// Payloads are passed through verbatim without normalization, the same
// discipline used for RESN and noAssertions in
// importIndividuals/importFamilies.

import { GEDCStruct } from './vendor/gedcstruct.js'

/** Structure of one event-level SOUR citation (BIRT/DEAT/MARR/DIV). */
export interface ParsedCitation {
  /** SOUR pointer verbatim, e.g. '@S1@', or a free string when it points to no registered record. */
  sourcePointer: string
  /** PAGE sub-structure verbatim, or undefined when absent. */
  page?: string
  /** QUAY sub-structure verbatim (stored as-is, e.g. '3' or a non-standard value), or undefined when absent. */
  quay?: string
  /** NOTE payload verbatim under that SOUR, or undefined when absent. */
  note?: string
}

/** String payload of a structure, or undefined for absent/non-string/empty. */
function payloadOf(struct: GEDCStruct | undefined): string | undefined {
  const p = struct?.payload
  return typeof p === 'string' && p !== '' ? p : undefined
}

/**
 * Pointer payload of one SOUR structure, always verbatim: a pointer to a
 * registered record yields '@<xref>@', a pointer to a missing record yields
 * '@VOID@', and a non-pointer payload is passed through as-is. No
 * normalization.
 */
function sourcePointerOf(sour: GEDCStruct): string {
  const p = sour.payload
  if (p instanceof GEDCStruct) return `@${p.xref_id ?? ''}@`
  if (p === null) return '@VOID@'
  return typeof p === 'string' ? p : ''
}

/**
 * All SOUR citations directly under one event structure (BIRT/DEAT/MARR/DIV),
 * in file order. Each SOUR keeps pointer, PAGE, QUAY, and NOTE verbatim. A SOUR
 * without sub-structures still makes the list. Pure, never throws.
 */
export function citationsOf(event: GEDCStruct | undefined): ParsedCitation[] {
  if (!event) return []
  return event.sub
    .filter((s) => s.tag === 'SOUR')
    .map((sour) => ({
      sourcePointer: sourcePointerOf(sour),
      page: payloadOf(sour.sub.find((s) => s.tag === 'PAGE')),
      quay: payloadOf(sour.sub.find((s) => s.tag === 'QUAY')),
      note: payloadOf(sour.sub.find((s) => s.tag === 'NOTE')),
    }))
}
