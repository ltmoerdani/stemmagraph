// Citation plan application (v155-ii): the apply chain is extended so that
// citations are stored, add-only on top of applyImportPlan (S1F6-B).
//
// Third phase of the import chain after applyImportPlan. Input is a
// CitationPlanEntry[] from buildCitationPlanFromRecords (v155-i). Each entry
// carries a source xref (memberId/relationId) that must be mapped to a DB id
// through the map produced by the member apply (report.createdMembers). An
// xref that cannot be found is skipped with the honest reason 'unknown-xref',
// without throwing.
//
// Contract:
//   - Pure with respect to the environment: no DB, no env, no network.
//   - Never throws. Every upsertSource/upsertCitation call is wrapped in
//     try/catch; the error is recorded per entry and execution continues.
//   - Idempotent per sourcePointer within one run: upsertSource is called
//     once for the first time a pointer is seen; later entries with the same
//     pointer reuse the cached id without calling the adapter again.
//   - Mapping of eventKind to the LifeEvent shape:
//       BIRT/DEAT : LifeEvent of a single member (no partnerMemberId)
//       MARR/DIV  : LifeEvent with a partnerMemberId (FAM couple)
//   - WITHOUT citation io (undefined), returns an honest empty report:
//     zero sources, zero citations, no skips, no errors. The previous import
//     chain behaviour is unchanged.
//
// The SOUR pointer is passed through verbatim (the citationPlan.ts
// discipline): the new Source title is the pointer as-is, without
// normalization.

import type { CitationPlanEntry } from './citationPlan'

/**
 * Optional citation io; the wiring layer injects the real prisma adapter.
 * Upsert callbacks must be idempotent on the DB side (find-or-create); this
 * module guarantees a single call per pointer within one run.
 */
export interface CitationApplyIO {
  treeId: string
  /** Find or create the Source for a verbatim pointer; returns the Source id. */
  upsertSource: (treeId: string, pointer: string) => Promise<string>
  /**
   * Links a citation to a LifeEvent; the adapter decides the upsert shape
   * (create Citation, set LifeEvent.citationId, and so on).
   * Returns the Citation id when available; void is allowed.
   */
  upsertCitation: (
    treeId: string,
    spec: CitationLifeEventSpec,
  ) => Promise<string | void>
  /**
   * v381 AC2: link the citation to a LifeEvent through the LifeEventCitation
   * join table for multi-citation events. Optional: the previous wiring
   * without an implementation keeps working without joins (the single
   * citationId behaviour is preserved). Must be idempotent (find-or-create on
   * the (lifeEventId, citationId) pair).
   */
  upsertEventCitationLink?: (
    treeId: string,
    spec: EventCitationLinkSpec,
  ) => Promise<void>
}

/** LifeEvent reference resolved from a citation entry, ready for the adapter. */
export interface CitationLifeEventSpec {
  sourceId: string
  sourcePointer: string
  page: string | undefined
  quay: string | undefined
  note: string | undefined
  /** Kind of event owning the citation (domain LifeEvent.eventType). */
  eventType: 'BIRTH' | 'DEATH' | 'MARRIAGE' | 'DIVORCE'
  /** DB id of the event owner (single member, or the primary partner of a FAM). */
  memberId: string
  /** DB id of the partner, only for MARRIAGE/DIVORCE. */
  partnerMemberId: string | undefined
}

/**
 * One LifeEventCitation join row for a multi-citation event (v381 AC2, ADR
 * 0011). The adapter must be idempotent: find-or-create on the
 * (lifeEventId, citationId) pair; calling again with the same arguments must
 * not duplicate the row.
 */
export interface EventCitationLinkSpec {
  eventType: CitationLifeEventSpec['eventType']
  memberId: string
  partnerMemberId: string | undefined
  /** Citation id from upsertCitation, linked to the LifeEvent. */
  citationId: string
  /**
   * Position of this citation's SOUR among all citation entries of the same
   * event in GEDCOM file order, starting at 0. When a citation cannot be
   * linked (empty citationId), its position is skipped over: the number still
   * honestly reflects file order instead of being shifted.
   */
  order: number
}

/** Honest report of the citation phase; throwing never happens. */
export interface CitationApplyReport {
  createdSources: { pointer: string; id: string }[]
  createdCitations: {
    /** xref of the entry source (INDI or FAM). */
    xref: string | undefined
    eventKind: CitationPlanEntry['eventKind']
    sourcePointer: string
    /** Citation id when the adapter returned a string, '' when void. */
    citationId: string
  }[]
  /** Citations skipped with a reason ('unknown-xref', 'no-xref'). */
  skippedCitations: {
    xref: string | undefined
    eventKind: CitationPlanEntry['eventKind']
    sourcePointer: string
    reason: string
  }[]
  failedSources: { pointer: string; error: string }[]
  failedCitations: {
    sourcePointer: string
    eventType: CitationLifeEventSpec['eventType']
    memberId: string
    error: string
  }[]
  /**
   * v381 AC2: number of LifeEventCitation join rows successfully linked (one
   * event can have many citations, so this number may exceed the number of
   * citations created). The apply plan has written this field from the start,
   * but it had been missing from the interface declaration.
   */
  linkedEventCitations: number
  /** Join links that failed, one entry per failed event. */
  failedEventCitationLinks: {
    eventType: CitationLifeEventSpec['eventType']
    memberId: string
    error: string
  }[]
}

/** Error text of any shape (Error, non-Error) without losing information. */
function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Mapping of GEDCOM eventKind to the LifeEvent domain eventType. */
const EVENT_TYPE: Record<
  CitationPlanEntry['eventKind'],
  CitationLifeEventSpec['eventType']
> = {
  BIRT: 'BIRTH',
  DEAT: 'DEATH',
  MARR: 'MARRIAGE',
  DIV: 'DIVORCE',
}

/** BIRT/DEAT belong to a single member; MARR/DIV use the FAM couple. */
function isPartnerEvent(kind: CitationPlanEntry['eventKind']): boolean {
  return kind === 'MARR' || kind === 'DIV'
}

/** Event identity key for multi-citation join aggregation (v381). */
function eventKeyOf(
  eventType: CitationLifeEventSpec['eventType'],
  memberId: string,
  partnerMemberId: string | undefined,
): string {
  return partnerMemberId === undefined
    ? `${eventType}:${memberId}`
    : `${eventType}:${memberId}<${partnerMemberId}>`
}

/**
 * Citation phase of the import chain. Receives plan entries, two xref
 * resolvers (built by the wiring layer from the member and relation apply
 * results), and optional citation io. Never throws; adapter errors are
 * collected in the report. Per entry, upsertSource always precedes
 * upsertCitation.
 */
export async function applyCitationPlan(
  entries: readonly CitationPlanEntry[] | undefined,
  resolveMember: (xref: string) => string | undefined,
  resolveRelation: (xref: string) => [string, string] | undefined,
  io: CitationApplyIO | undefined,
): Promise<CitationApplyReport> {
  const safeEntries: readonly CitationPlanEntry[] = Array.isArray(entries)
    ? entries
    : []
  const report: CitationApplyReport = {
    createdSources: [],
    createdCitations: [],
    skippedCitations: [],
    failedSources: [],
    failedCitations: [],
    linkedEventCitations: 0,
    failedEventCitationLinks: [],
  }
  if (io === undefined) return report
  if (safeEntries.length === 0) return report

  const sourceIds = new Map<string, string>()

  // v381 AC2: accumulate citationId per event (event identity key) for the
  // LifeEventCitation join link when an event has more than one citation.
  // order follows the order in which entries appear in the file.
  const eventCitations = new Map<
    string,
    {
      eventType: CitationLifeEventSpec['eventType']
      memberId: string
      partnerMemberId: string | undefined
      citations: { citationId: string; order: number }[]
    }
  >()
  const entryOrder = new Map<CitationPlanEntry, number>()

  for (const entry of safeEntries) {
    const xref = entry.memberId ?? entry.relationId
    const kind = entry.eventKind
    const pointer = entry.sourcePointer

    // No xref at all: there is nowhere for the citation to attach.
    if (xref === undefined) {
      report.skippedCitations.push({
        xref: undefined,
        eventKind: kind,
        sourcePointer: pointer,
        reason: 'no-xref',
      })
      continue
    }

    if (isPartnerEvent(kind)) {
      // MARR/DIV: the relation xref points to a FAM; the resolver returns
      // both partner ids [primary, partner] when the FAM resolves fully.
      const pair = resolveRelation(xref)
      if (pair === undefined) {
        report.skippedCitations.push({
          xref,
          eventKind: kind,
          sourcePointer: pointer,
          reason: 'unknown-xref',
        })
        continue
      }
      await applyOne(
        report, io, sourceIds, entry, xref, pair[0], pair[1],
        eventCitations, entryOrder,
      )
    } else {
      const memberId = resolveMember(xref)
      if (memberId === undefined) {
        report.skippedCitations.push({
          xref,
          eventKind: kind,
          sourcePointer: pointer,
          reason: 'unknown-xref',
        })
        continue
      }
      await applyOne(
        report, io, sourceIds, entry, xref, memberId, undefined,
        eventCitations, entryOrder,
      )
    }
  }

  // v381 AC2: join links for multi-citation events. An event with a single
  // citation keeps using the single citationId column (existing behaviour).
  if (io.upsertEventCitationLink !== undefined) {
    for (const agg of eventCitations.values()) {
      if (agg.citations.length <= 1) continue
      for (const link of agg.citations) {
        try {
          await io.upsertEventCitationLink(io.treeId, {
            eventType: agg.eventType,
            memberId: agg.memberId,
            partnerMemberId: agg.partnerMemberId,
            citationId: link.citationId,
            order: link.order,
          })
          report.linkedEventCitations += 1
        } catch (error) {
          report.failedEventCitationLinks.push({
            eventType: agg.eventType,
            memberId: agg.memberId,
            error: errorText(error),
          })
        }
      }
    }
  }

  return report
}

/** Applies one entry whose xref is already resolved; never throws. */
async function applyOne(
  report: CitationApplyReport,
  io: CitationApplyIO,
  sourceIds: Map<string, string>,
  entry: CitationPlanEntry,
  xref: string,
  memberId: string,
  partnerMemberId: string | undefined,
  eventCitations: Map<
    string,
    {
      eventType: CitationLifeEventSpec['eventType']
      memberId: string
      partnerMemberId: string | undefined
      citations: { citationId: string; order: number }[]
    }
  >,
  entryOrder: Map<CitationPlanEntry, number>,
): Promise<void> {
  const pointer = entry.sourcePointer

  // Source ids are idempotent per pointer within one run: one adapter call
  // for the first occurrence, the rest reuse the cached id. An upsert failure
  // stops this entry (a citation cannot exist without a source) but does not
  // stop the next entry.
  let sourceId = sourceIds.get(pointer)
  if (sourceId === undefined) {
    try {
      sourceId = await io.upsertSource(io.treeId, pointer)
    } catch (error) {
      report.failedSources.push({ pointer, error: errorText(error) })
      return
    }
    sourceIds.set(pointer, sourceId)
    report.createdSources.push({ pointer, id: sourceId })
  }

  try {
    const citationId = await io.upsertCitation(io.treeId, {
      sourceId,
      sourcePointer: pointer,
      page: entry.page,
      quay: entry.quay,
      note: entry.note,
      eventType: EVENT_TYPE[entry.eventKind],
      memberId,
      partnerMemberId,
    })
    const resolvedId = typeof citationId === 'string' ? citationId : ''
    report.createdCitations.push({
      xref,
      eventKind: entry.eventKind,
      sourcePointer: pointer,
      citationId: resolvedId,
    })
    // v381 AC2: record the citationId per event for the join link when the
    // event turns out to be multi-citation. Entries without an id (void
    // adapter) are not linked (there is nothing to link).
    if (resolvedId !== '') {
      const key = eventKeyOf(EVENT_TYPE[entry.eventKind], memberId, partnerMemberId)
      let agg = eventCitations.get(key)
      if (agg === undefined) {
        agg = {
          eventType: EVENT_TYPE[entry.eventKind],
          memberId,
          partnerMemberId,
          citations: [],
        }
        eventCitations.set(key, agg)
      }
      const order = entryOrder.size
      entryOrder.set(entry, order)
      agg.citations.push({ citationId: resolvedId, order })
    }
  } catch (error) {
    report.failedCitations.push({
      sourcePointer: pointer,
      eventType: EVENT_TYPE[entry.eventKind],
      memberId,
      error: errorText(error),
    })
  }
}
