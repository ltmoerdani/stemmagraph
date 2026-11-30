/**
 * Glue between the pure genealogical types and Prisma rows (v116-iii-b).
 *
 * Data direction conventions:
 *   event/link (domain) -> row (for db.genealogyEvent.create /
 *   db.familyLink.create), and the reverse row -> event/link.
 *
 * All functions are pure: no query execution, no imports from
 * server/. dateGed serialization uses the GenealogicalDate JSON
 * (genealogical-date.ts); reading accepts that JSON and, for old
 * non-JSON text values, falls back to parseGenealogicalDate.
 */

import type { GenealogicalDate } from './genealogical-date'
import { parseGenealogicalDate } from './genealogical-date'
import { isEventType, type GenealogicalEvent } from './event-model'
import { mapPediToRelationship, type RelationshipType } from './relationship'

/** List of RelationshipType values; local duplicate so this file is self-contained. */
const RELATIONSHIP_TYPES = ['BIRTH', 'ADOPTED', 'FOSTER', 'OTHER'] as const

/** Insert-ready row shape for the GenealogyEvent model. */
export interface GenealogyEventRow {
  memberId: string
  type: string
  dateGed: string | null
  place: string | null
}

/**
 * Build an object ready for db.genealogyEvent.create from a domain event.
 * Executes nothing; the caller performs the create.
 */
export function eventToRow(
  event: GenealogicalEvent,
  memberId: string,
): GenealogyEventRow {
  return {
    memberId,
    type: event.type,
    dateGed: event.date === null ? null : JSON.stringify(event.date),
    place: event.place,
  }
}

/**
 * Read dateGed: a GenealogicalDate JSON if it parses as an object with a
 * modifier; otherwise the date text (ABT 1900, 1900, free phrase) goes
 * through parseGenealogicalDate. If both fail to produce a meaningful date,
 * return null.
 */
function readDateGed(raw: string): GenealogicalDate | null {
  try {
    const parsed = JSON.parse(raw) as unknown
    if (
      parsed !== null &&
      typeof parsed === 'object' &&
      'modifier' in parsed &&
      typeof (parsed as { modifier: unknown }).modifier === 'string'
    ) {
      return parsed as GenealogicalDate
    }
  } catch {
    // not JSON: fall through to the text parser below
  }
  return parseGenealogicalDate(raw)
}

/**
 * Rebuild a GenealogicalEvent from a database row.
 * A type outside the list (not BIRT/DEAT/MARR) yields null;
 * a null dateGed is still valid (an event without a date).
 */
export function rowToEvent(row: {
  type: string
  dateGed: string | null
  place: string | null
}): GenealogicalEvent | null {
  if (!isEventType(row.type)) return null
  const date: GenealogicalDate | null =
    row.dateGed === null ? null : readDateGed(row.dateGed)
  return { type: row.type, date, place: row.place }
}

/** Child-to-parent link in domain form, before becoming a row. */
export interface GenealogicalLink {
  childId: string
  parentId: string
  /** Raw PEDI value from the source (GEDCOM/CSV), as-is. */
  pedi: string
}

/** Insert-ready row shape for the FamilyLink model. */
export interface FamilyLinkRow {
  childId: string
  parentId: string
  type: RelationshipType
}

/**
 * Build an object ready for db.familyLink.create from a domain link.
 * type is computed via mapPediToRelationship: values outside
 * BIRTH/ADOPTED/FOSTER (including sealed and case variants) become OTHER.
 */
export function linkToRow(link: GenealogicalLink): FamilyLinkRow {
  return {
    childId: link.childId,
    parentId: link.parentId,
    type: mapPediToRelationship(link.pedi).type,
  }
}

/**
 * Rebuild a link from a database row.
 * A type outside the RelationshipType list yields null.
 */
export function rowToLink(row: {
  childId: string
  parentId: string
  type: string
}): { childId: string; parentId: string; type: RelationshipType } | null {
  if (!(RELATIONSHIP_TYPES as readonly string[]).includes(row.type)) {
    return null
  }
  return {
    childId: row.childId,
    parentId: row.parentId,
    type: row.type as RelationshipType,
  }
}
