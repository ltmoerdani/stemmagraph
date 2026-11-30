// Citation plan builder (v155-i): turns raw GEDCOM 7 records (GEDCStruct from
// the vendor parser) into a list of event-level citation plan entries, ready
// for the import plan builder without touching the
// ImportedIndividual/ImportedFamily summary.
//
// Design background: the ImportedIndividual summary merges BIRT and DEAT
// citations into a single array with no event marker (importIndividuals.ts
// line 130: [...citationsOf(birt), ...citationsOf(deat)]), so consuming that
// summary would mix birth and death citations. This builder works directly at
// the GEDCStruct record level and reads the BIRT/DEAT/MARR/DIV events
// separately, so every citation is bound to the correct event.
//
// Pure module contract: no prisma, no IO, no env, never throws. The
// sourcePointer/page/quay/note payloads are passed through verbatim, the same
// discipline as citation.ts.

import { GEDCStruct } from './vendor/gedcstruct.js'
import { citationsOf } from './citation'

/** One citation plan entry, explicitly bound to an event. */
export interface CitationPlanEntry {
  /** xref of the INDI record owning the event, undefined when the entry comes from a FAM. */
  memberId: string | undefined
  /** xref of the FAM record owning the event, undefined when the entry comes from an INDI. */
  relationId: string | undefined
  /** Kind of event owning the citation. */
  eventKind: 'BIRT' | 'DEAT' | 'MARR' | 'DIV'
  /** SOUR pointer verbatim, e.g. '@S1@'; non-pointer payloads pass through as-is. */
  sourcePointer: string
  /** PAGE sub-structure verbatim, undefined when absent. */
  page?: string
  /** QUAY sub-structure verbatim, undefined when absent. */
  quay?: string
  /** NOTE payload verbatim under SOUR, undefined when absent. */
  note?: string
}

/** BIRT/DEAT citations from one INDI record, together with its memberId. */
function entriesFromIndi(
  record: GEDCStruct,
  memberId: string | undefined,
): CitationPlanEntry[] {
  const out: CitationPlanEntry[] = []
  for (const eventKind of ['BIRT', 'DEAT'] as const) {
    const event = record.sub.find((s) => s.tag === eventKind)
    for (const c of citationsOf(event)) {
      out.push({
        memberId,
        relationId: undefined,
        eventKind,
        sourcePointer: c.sourcePointer,
        page: c.page,
        quay: c.quay,
        note: c.note,
      })
    }
  }
  return out
}

/** MARR/DIV citations from one FAM record, together with its relationId. */
function entriesFromFam(
  record: GEDCStruct,
  relationId: string | undefined,
): CitationPlanEntry[] {
  const out: CitationPlanEntry[] = []
  for (const eventKind of ['MARR', 'DIV'] as const) {
    const event = record.sub.find((s) => s.tag === eventKind)
    for (const c of citationsOf(event)) {
      out.push({
        memberId: undefined,
        relationId,
        eventKind,
        sourcePointer: c.sourcePointer,
        page: c.page,
        quay: c.quay,
        note: c.note,
      })
    }
  }
  return out
}

/**
 * Builds the citation plan from raw vendor-parsed records: each BIRT/DEAT
 * event on an INDI record and each MARR/DIV event on a FAM record yields one
 * entry per SOUR citation, in file order. Events without SOUR are skipped
 * automatically because citationsOf returns an empty list. Pure, never throws.
 */
export function buildCitationPlanFromRecords(
  indiRecords: GEDCStruct[],
  famRecords: GEDCStruct[],
): CitationPlanEntry[] {
  const out: CitationPlanEntry[] = []
  try {
    for (const record of indiRecords) {
      if (record?.tag !== 'INDI') continue
      out.push(...entriesFromIndi(record, record.xref_id))
    }
    for (const record of famRecords) {
      if (record?.tag !== 'FAM') continue
      out.push(...entriesFromFam(record, record.xref_id))
    }
  } catch {
    return out
  }
  return out
}
