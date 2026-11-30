/**
 * Event entity reads (v381 AC1, GOAL Wiring Pembaca Event): pure module that
 * cuts the reads of births-by-century and deaths-by-century over from the
 * legacy String columns to the LifeEvent table.
 *
 * Background: v380 built the ADR 0011 foundation (LifeEvent,
 * LifeEventCitation, the dual-read parity modules). v381 moves to the
 * cut-reads phase: the source of truth for century aggregation starts flowing
 * from EntityEventInput (concise LifeEvent rows) instead of the String
 * columns.
 *
 * Contract:
 *   - entityBirthRecords(events): EntityEventInput[] into BirthRecord[] ({ personId,
 *   birthDate }) ready for computeBirthsByCentury. An ISO date is only formed
 *   when dateKind is EXACT with a complete year-month-day
 *   (isoDateFromPartial); partial precision becomes null so it counts as
 *   undated, following the ADR 0011 honesty rule.
 *   - entityDeathRecords(events): the same, producing DeathRecord[] for
 *   computeDeathsByCentury.
 *   - computeBirthsByCenturyFromEvents(events): mapping plus aggregation in
 *   one call.
 *   - computeDeathsByCenturyFromEvents(events): the same for deaths.
 *
 * Without changing the signature of the existing stats modules, without
 * dropping the legacy columns (the dual-read phase keeps both alive), without
 * I/O, without randomness, without a system clock: a pure array
 * transformation. An empty subjectId is filtered per the v380 parity module
 * pattern (a row without a subject is not worth counting).
 */

import {
  computeBirthsByCentury,
  type BirthRecord,
  type BirthsByCenturyResult,
} from './births-by-century'
import {
  computeDeathsByCentury,
  type DeathRecord,
  type DeathsByCenturyResult,
} from './deaths-by-century'
import {
  computeWeddingsByCentury,
  type WeddingRecord,
  type WeddingsByCenturyResult,
} from './weddings-by-century'
import {
  computeDivorcesByCentury,
  type DivorceRecord,
  type DivorcesByCenturyResult,
} from './divorces-by-century'
import { isoDateFromPartial, type EntityEventInput } from './event-entity-parity'

function entityIso(event: EntityEventInput): string | null {
  return isoDateFromPartial(event.dateKind, event.yearStart, event.monthStart, event.dayStart)
}

/** familyId in the v380 parity pattern: subjectId alone when there is no partner. */
function familyKeyOf(event: EntityEventInput): string {
  return event.partnerSubjectId
    ? `${event.subjectId}<${event.partnerSubjectId}>`
    : event.subjectId
}

/** EntityEventInput[] into BirthRecord[] (LifeEvent BIRTH source). */
export function entityBirthRecords(events: readonly EntityEventInput[]): BirthRecord[] {
  return events
    .filter((e) => e.subjectId !== '')
    .map((e) => ({ personId: e.subjectId, birthDate: entityIso(e) }))
}

/** EntityEventInput[] into DeathRecord[] (LifeEvent DEATH source). */
export function entityDeathRecords(events: readonly EntityEventInput[]): DeathRecord[] {
  return events
    .filter((e) => e.subjectId !== '')
    .map((e) => ({ personId: e.subjectId, deathDate: entityIso(e) }))
}

/** EntityEventInput[] into WeddingRecord[] (LifeEvent MARRIAGE source). */
export function entityWeddingRecords(events: readonly EntityEventInput[]): WeddingRecord[] {
  return events
    .filter((e) => e.subjectId !== '')
    .map((e) => ({ familyId: familyKeyOf(e), marriageDate: entityIso(e) }))
}

/** EntityEventInput[] into DivorceRecord[] (LifeEvent DIVORCE source). */
export function entityDivorceRecords(events: readonly EntityEventInput[]): DivorceRecord[] {
  return events
    .filter((e) => e.subjectId !== '')
    .map((e) => ({ familyId: familyKeyOf(e), divorceDate: entityIso(e) }))
}

/** Birth aggregation per century directly from concise LifeEvent rows. */
export function computeBirthsByCenturyFromEvents(
  events: readonly EntityEventInput[],
): BirthsByCenturyResult {
  return computeBirthsByCentury(entityBirthRecords(events))
}

/** Marriage aggregation per century directly from concise LifeEvent rows. */
export function computeWeddingsByCenturyFromEvents(
  events: readonly EntityEventInput[],
): WeddingsByCenturyResult {
  return computeWeddingsByCentury(entityWeddingRecords(events))
}

/** Divorce aggregation per century directly from concise LifeEvent rows. */
export function computeDivorcesByCenturyFromEvents(
  events: readonly EntityEventInput[],
): DivorcesByCenturyResult {
  return computeDivorcesByCentury(entityDivorceRecords(events))
}

/** Death aggregation per century directly from concise LifeEvent rows. */
export function computeDeathsByCenturyFromEvents(
  events: readonly EntityEventInput[],
): DeathsByCenturyResult {
  return computeDeathsByCentury(entityDeathRecords(events))
}
