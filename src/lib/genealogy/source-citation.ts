import type { FamilyMember } from '../../types/family'
import { isEventKind, type EventKind, type GenealogicalEvent } from './genealogical-event'

/**
 * Source and citation entities (v419 phase 2, AC2).
 *
 * The data shape follows the GEDCOM 7 SOUR/QUAY pattern: one GenealogicalSource
 * is a SOUR record (book, archive, certificate), one GenealogicalCitation is a
 * pointer to a SOUR on other data with QUAY as the confidence level.
 *
 * Connection to family members uses the sourceIds field already present on
 * FamilyMember (src/types/family.ts), without changing that type.
 */

/** Source category, mapped from the kind of data stored. */
export const SOURCE_CATEGORIES = [
  'birth',
  'death',
  'marriage',
  'census',
  'personal',
  'other',
] as const

export type SourceCategory = (typeof SOURCE_CATEGORIES)[number]

/**
 * GEDCOM 7 QUAY confidence level: 0 unreliable, 1 questionable,
 * 2 indirect/secondary evidence, 3 direct/primary evidence.
 */
export const QUAY_LEVELS = [0, 1, 2, 3] as const

export type QuayLevel = (typeof QUAY_LEVELS)[number]

/** Genealogical source record, equivalent to one GEDCOM 7 SOUR record. */
export interface GenealogicalSource {
  /** Unique source identity, required. */
  id: string
  /** Verbatim source title (e.g. certificate name or book title). */
  title: string
  /** Primary data category this source stores. */
  category: SourceCategory
  /** Pointer to the original document location: archive URL, archive number, or library shelf. */
  reference?: string
  /** Publisher or holder of the document (GEDCOM 7 SOUR.AUTH). */
  author?: string
  /** Free-form note about the source. */
  note?: string
}

/** makeSource builder input; category defaults to 'other' when empty. */
export interface MakeSourceInput {
  id: string
  title: string
  category?: SourceCategory
  reference?: string
  author?: string
  note?: string
}

export function isSourceCategory(value: unknown): value is SourceCategory {
  return (
    typeof value === 'string' &&
    (SOURCE_CATEGORIES as readonly string[]).includes(value)
  )
}

export function isQuayLevel(value: unknown): value is QuayLevel {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    (QUAY_LEVELS as readonly number[]).includes(value)
  )
}

/**
 * GenealogicalSource builder with fail-fast validation.
 *
 * @throws Error when id or title is empty/whitespace, or category is
 * outside SOURCE_CATEGORIES.
 */
export function makeSource(input: MakeSourceInput): GenealogicalSource {
  const id = input.id?.trim() ?? ''
  if (id === '') {
    throw new Error('source id is required and must not be empty.')
  }

  const title = input.title?.trim() ?? ''
  if (title === '') {
    throw new Error('source title is required (verbatim, must not be empty).')
  }

  const category = input.category ?? 'other'
  if (!isSourceCategory(category)) {
    throw new Error(
      'unknown source category: "' +
        String(input.category) +
        '". Use one of: ' +
        SOURCE_CATEGORIES.join(', ') +
        '.',
    )
  }

  return {
    id,
    title,
    category,
    reference: input.reference,
    author: input.author,
    note: input.note,
  }
}

/** Citation of one source on one member event, equivalent to a SOUR + QUAY block. */
export interface GenealogicalCitation {
  /** Unique citation identity, required. */
  id: string
  /** Referenced GenealogicalSource.id (GEDCOM 7 SOUR pattern). */
  sourceId: string
  /** FamilyMember.id that owns the cited data. */
  memberId: string
  /** GenealogicalEvent.id of the cited event. */
  eventId: string
  /** Cited GEDCOM event type: BIRT, DEAT, or MARR. */
  eventKind: EventKind
  /** GEDCOM 7 QUAY confidence level (0-3). */
  quay: QuayLevel
  /** Pointer to the page/sheet in the source (GEDCOM 7 SOUR.PAGE). */
  page?: string
  /** Free-form note about this citation. */
  note?: string
}

/** makeCitation builder input; quay defaults to 3 when empty. */
export interface MakeCitationInput {
  id: string
  sourceId: string
  memberId: string
  eventId: string
  eventKind: string
  quay?: QuayLevel
  page?: string
  note?: string
}

/**
 * GenealogicalCitation builder with fail-fast validation.
 *
 * @throws Error when id, sourceId, memberId, or eventId is empty,
 * eventKind is outside EVENT_KINDS, or quay is not an integer 0-3.
 */
export function makeCitation(input: MakeCitationInput): GenealogicalCitation {
  const id = input.id?.trim() ?? ''
  if (id === '') {
    throw new Error('citation id is required and must not be empty.')
  }

  const sourceId = input.sourceId?.trim() ?? ''
  if (sourceId === '') {
    throw new Error('citation sourceId is required and must not be empty.')
  }

  const memberId = input.memberId?.trim() ?? ''
  if (memberId === '') {
    throw new Error('citation memberId is required and must not be empty.')
  }

  const eventId = input.eventId?.trim() ?? ''
  if (eventId === '') {
    throw new Error('citation eventId is required and must not be empty.')
  }

  const eventKind = input.eventKind?.trim() ?? ''
  if (!isEventKind(eventKind)) {
    throw new Error(
      'unknown citation eventKind: "' +
        String(input.eventKind) +
        '". Use one of: BIRT, DEAT, MARR.',
    )
  }

  const quay = input.quay ?? 3
  if (!isQuayLevel(quay)) {
    throw new Error('citation quay must be an integer from 0 to 3 (GEDCOM 7 QUAY).')
  }

  return {
    id,
    sourceId,
    memberId,
    eventId,
    eventKind,
    quay,
    page: input.page,
    note: input.note,
  }
}

/** Bulk citation builder options; quay is applied to every result. */
export interface BuildCitationsOptions {
  quay?: QuayLevel
}

/**
 * Map the events owned by one member into a list of citations following the
 * GEDCOM 7 SOUR/QUAY pattern.
 *
 * Generated combinations: every event (BIRT/DEAT/MARR) times every sourceId
 * owned by the member that is found in the sources catalog. A sourceId that is
 * not in the catalog is skipped so no citation dangles without a SOUR record.
 * Result ids are deterministic: cit-<member>-<kind>-<source>.
 */
export function buildCitationsForMember(
  member: Pick<FamilyMember, 'id' | 'sourceIds'>,
  events: readonly GenealogicalEvent[],
  sources: readonly GenealogicalSource[],
  options: BuildCitationsOptions = {},
): GenealogicalCitation[] {
  const quay = options.quay ?? 3
  const sourceById = new Map(sources.map((source) => [source.id, source]))
  const sourceIds = member.sourceIds ?? []
  const citations: GenealogicalCitation[] = []

  for (const event of events) {
    if (!isEventKind(event.kind)) {
      continue
    }
    for (const sourceId of sourceIds) {
      if (!sourceById.has(sourceId)) {
        continue
      }
      citations.push(
        makeCitation({
          id: 'cit-' + member.id + '-' + event.kind.toLowerCase() + '-' + sourceId,
          sourceId,
          memberId: member.id,
          eventId: event.id,
          eventKind: event.kind,
          quay,
        }),
      )
    }
  }

  return citations
}

/**
 * Render a citation into SOUR/QUAY GEDCOM 7 pattern lines.
 * PAGE is also emitted when citation.page is set.
 */
export function sourQuayLines(citation: GenealogicalCitation): string[] {
  const lines = [
    '1 SOUR @' + citation.sourceId + '@',
    '2 QUAY ' + String(citation.quay),
  ]
  if (citation.page !== undefined && citation.page !== '') {
    lines.push('2 PAGE ' + citation.page)
  }
  return lines
}
