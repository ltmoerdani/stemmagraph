import type { CalendarSystem } from '../genealogy/calendar-system'
import type { EventKind, GenealogicalEvent } from '../genealogy/genealogical-event'
import type {
  GenealogicalCitation,
  GenealogicalSource,
  QuayLevel,
} from '../genealogy/source-citation'
import type { FamilyMember } from '../../types/family'

/**
 * Grounding context builder (STG v420 Pillar 5, micro-1).
 *
 * Builds a source-grounded AI context from a single family member:
 * only event facts connected to a valid citation may enter the
 * context, and each fact carries its citation id and source id references
 * (the GEDCOM 7 SOUR/QUAY pattern). Facts without a valid citation are collected in the
 * unverified field so the caller knows what is not yet backed by a source.
 *
 * Anti-hallucination contract: this function is purely deterministic (same output
 * for the same input), with no randomness, no timestamps, and only uses
 * type imports from the existing genealogy modules so there is no heavy runtime
 * dependency. LLM calls and API keys live outside this module
 * (the next micro, BYO key).
 */

/** Citation reference attached to one event fact. */
export interface GroundingCitationRef {
  /** GenealogicalCitation.id of the citation supporting this fact. */
  citationId: string
  /** GenealogicalSource.id of the source the citation refers to. */
  sourceId: string
  /** GEDCOM 7 QUAY confidence level (0-3). */
  quay: QuayLevel
  /** Page/sheet pointer inside the source when the citation states one. */
  page?: string
}

/** A single event fact supported by at least one valid citation. */
export interface GroundedEventFact {
  eventId: string
  kind: EventKind
  /** Verbatim event date, without normalization. */
  date: string
  place?: string
  calendarSystem: CalendarSystem
  dualDate?: string
  /** List of supporting citations, in input citations order. */
  citations: GroundingCitationRef[]
}

/** A single event fact WITHOUT a valid citation: forbidden from entering the context. */
export interface UnverifiedEventFact {
  eventId: string
  kind: EventKind
  date: string
  place?: string
  calendarSystem: CalendarSystem
  dualDate?: string
  /** Reason the fact did not pass grounding. */
  reason: 'no-valid-citation'
}

/** Source-grounded AI context for a single member. */
export interface GroundingContext {
  /** Identifier of the member the context is about (not a factual claim). */
  memberId: string
  /** Only facts connected to valid citations, in input events order. */
  events: GroundedEventFact[]
  /** Facts without valid citations, in input events order. */
  unverified: UnverifiedEventFact[]
}

/** Grounding context builder input. */
export interface GroundingContextInput {
  member: FamilyMember
  events: readonly GenealogicalEvent[]
  sources: readonly GenealogicalSource[]
  citations: readonly GenealogicalCitation[]
}

function teksTerisi(value: string | undefined): boolean {
  return value !== undefined && value !== ''
}

/**
 * A citation is valid when: memberId matches the subject member, eventId
 * points to an event present in the input catalog, eventKind matches the
 * event's kind, and sourceId exists in the sources catalog. A citation
 * pointing to an unknown source is considered dangling and grounds
 * no fact at all.
 */
export function buildGroundingContext(
  input: GroundingContextInput,
): GroundingContext {
  const { member, events, sources, citations } = input

  const sourceIds = new Set(sources.map((source) => source.id))
  const eventById = new Map(events.map((event) => [event.id, event]))

  const validByEvent = new Map<string, GroundingCitationRef[]>()
  for (const citation of citations) {
    if (citation.memberId !== member.id) {
      continue
    }
    const event = eventById.get(citation.eventId)
    if (event === undefined) {
      continue
    }
    if (citation.eventKind !== event.kind) {
      continue
    }
    if (!sourceIds.has(citation.sourceId)) {
      continue
    }
    const ref: GroundingCitationRef = {
      citationId: citation.id,
      sourceId: citation.sourceId,
      quay: citation.quay,
      ...(teksTerisi(citation.page) ? { page: citation.page } : {}),
    }
    const existing = validByEvent.get(citation.eventId)
    if (existing === undefined) {
      validByEvent.set(citation.eventId, [ref])
    } else {
      existing.push(ref)
    }
  }

  const grounded: GroundedEventFact[] = []
  const unverified: UnverifiedEventFact[] = []
  for (const event of events) {
    const base = {
      eventId: event.id,
      kind: event.kind,
      date: event.date,
      ...(teksTerisi(event.place) ? { place: event.place } : {}),
      calendarSystem: event.calendarSystem,
      ...(teksTerisi(event.dualDate) ? { dualDate: event.dualDate } : {}),
    }
    const refs = validByEvent.get(event.id)
    if (refs !== undefined && refs.length > 0) {
      grounded.push({ ...base, citations: [...refs] })
    } else {
      unverified.push({ ...base, reason: 'no-valid-citation' })
    }
  }

  return { memberId: member.id, events: grounded, unverified }
}
