/**
 * Dual-read parity for the event entity (v380, ADR 0011 dual-read phase):
 * pure module that compares the aggregate of the legacy String columns
 * against the LifeEvent aggregate for four century modules:
 * births-by-century, deaths-by-century, weddings-by-century, and
 * divorces-by-century.
 *
 * Background: the old source of truth was the String columns on FamilyMember
 * (birthDate, deathDate) and the dates in the family aggregate; the new
 * source of truth is the LifeEvent table with PartialDate. During the
 * dual-read phase both live side by side; the cutover gate (AC6 v380)
 * requires both sources to produce identical numbers.
 *
 * Contract:
 *   - Legacy side: records in exactly the input shape of the existing stats
 *   modules ({ personId, birthDate }, { personId, deathDate }, { familyId,
 *   marriageDate }, { familyId, divorceDate }).
 *   - Entity side: concise LifeEvent rows EntityEventInput (subjectId,
 *   partnerSubjectId, and the PartialDate components). An ISO date is only
 *   formed when dateKind is EXACT with a complete year-month-day; partial
 *   precision is left as null (undated), following the ADR 0011 honesty rule:
 *   stored precision is never firmer than the source.
 *   - The comparison uses the existing compute*ByCentury as is; this module
 *   does NOT change the signature of any stats module.
 *
 * Output per module: the legacy result, the entity result, the list of
 * differences, and match. Deterministic: no randomness, no system clock, no
 * I/O.
 */

import {
  computeBirthsByCentury,
  type BirthRecord,
} from './births-by-century'
import {
  computeDeathsByCentury,
  type DeathRecord,
} from './deaths-by-century'
import {
  computeWeddingsByCentury,
  type WeddingRecord,
} from './weddings-by-century'
import {
  computeDivorcesByCentury,
  type DivorceRecord,
} from './divorces-by-century'

/** Concise LifeEvent row required by the parity planner. */
export interface EntityEventInput {
  /** personId for BIRTH/DEATH; familyId for MARRIAGE/DIVORCE. */
  subjectId: string
  /** Partner for MARRIAGE/DIVORCE; null or not set for the others. */
  partnerSubjectId?: string | null
  /** dateKind from PartialDate; null means an event without a date. */
  dateKind: string | null
  yearStart: number | null
  monthStart: number | null
  dayStart: number | null
}

/** Comparison result for one century module. */
export interface CenturyParityResult {
  match: boolean
  diffs: string[]
}

/**
 * ISO YYYY-MM-DD from the PartialDate components, only when dateKind is EXACT
 * and all three components are complete. Otherwise null (counted as undated).
 */
export function isoDateFromPartial(
  dateKind: string | null,
  yearStart: number | null,
  monthStart: number | null,
  dayStart: number | null,
): string | null {
  if (dateKind !== 'EXACT') return null
  if (yearStart === null || monthStart === null || dayStart === null) return null
  const mm = String(monthStart).padStart(2, '0')
  const dd = String(dayStart).padStart(2, '0')
  return `${String(yearStart).padStart(4, '0')}-${mm}-${dd}`
}

function entityIso(event: EntityEventInput): string | null {
  return isoDateFromPartial(event.dateKind, event.yearStart, event.monthStart, event.dayStart)
}

function familyKeyOf(event: EntityEventInput): string {
  return event.partnerSubjectId
    ? `${event.subjectId}<${event.partnerSubjectId}>`
    : event.subjectId
}

/** Duplicate subjects are not deduped: every row counts, consistent with the stats module contract. */
function birthsEntityRecords(events: readonly EntityEventInput[]): BirthRecord[] {
  return events
    .filter((e) => e.subjectId !== '')
    .map((e) => ({ personId: e.subjectId, birthDate: entityIso(e) }))
}

function deathsEntityRecords(events: readonly EntityEventInput[]): DeathRecord[] {
  return events
    .filter((e) => e.subjectId !== '')
    .map((e) => ({ personId: e.subjectId, deathDate: entityIso(e) }))
}

function weddingsEntityRecords(events: readonly EntityEventInput[]): WeddingRecord[] {
  return events
    .filter((e) => e.subjectId !== '')
    .map((e) => ({ familyId: familyKeyOf(e), marriageDate: entityIso(e) }))
}

function divorcesEntityRecords(events: readonly EntityEventInput[]): DivorceRecord[] {
  return events
    .filter((e) => e.subjectId !== '')
    .map((e) => ({ familyId: familyKeyOf(e), divorceDate: entityIso(e) }))
}

type CenturyRow = { century: string; count: number }

function diffCenturies(label: string, legacyRows: CenturyRow[], entityRows: CenturyRow[]): string[] {
  const diffs: string[] = []
  const max = Math.max(legacyRows.length, entityRows.length)
  for (let i = 0; i < max; i += 1) {
    const l = legacyRows[i]
    const e = entityRows[i]
    if (!l || !e || l.century !== e.century || l.count !== e.count) {
      diffs.push(`${label} century index ${i}: legacy ${JSON.stringify(l ?? null)} vs entity ${JSON.stringify(e ?? null)}`)
    }
  }
  return diffs
}

function finish(label: string, diffs: string[]): CenturyParityResult {
  return { match: diffs.length === 0, diffs: diffs.map((d) => `${label}: ${d}`) }
}

/** Birth parity per century: legacy String columns vs LifeEvent BIRTH. */
export function compareBirthsCenturyParity(
  legacyRecords: readonly BirthRecord[],
  entityEvents: readonly EntityEventInput[],
): CenturyParityResult {
  const legacy = computeBirthsByCentury(legacyRecords)
  const entity = computeBirthsByCentury(birthsEntityRecords(entityEvents))
  const diffs = diffCenturies('births', legacy.centuries, entity.centuries)
  if (legacy.total !== entity.total) diffs.push(`births total legacy ${legacy.total} vs entity ${entity.total}`)
  if (legacy.undated !== entity.undated) diffs.push(`births undated legacy ${legacy.undated} vs entity ${entity.undated}`)
  return finish('births-by-century', diffs)
}

/** Death parity per century: legacy String columns vs LifeEvent DEATH. */
export function compareDeathsCenturyParity(
  legacyRecords: readonly DeathRecord[],
  entityEvents: readonly EntityEventInput[],
): CenturyParityResult {
  const legacy = computeDeathsByCentury(legacyRecords)
  const entity = computeDeathsByCentury(deathsEntityRecords(entityEvents))
  const diffs = diffCenturies('deaths', legacy.centuries, entity.centuries)
  if (legacy.total !== entity.total) diffs.push(`deaths total legacy ${legacy.total} vs entity ${entity.total}`)
  if (legacy.undated !== entity.undated) diffs.push(`deaths undated legacy ${legacy.undated} vs entity ${entity.undated}`)
  return finish('deaths-by-century', diffs)
}

/** Marriage parity per century: legacy family aggregate vs LifeEvent MARRIAGE. */
export function compareWeddingsCenturyParity(
  legacyRecords: readonly WeddingRecord[],
  entityEvents: readonly EntityEventInput[],
): CenturyParityResult {
  const legacy = computeWeddingsByCentury(legacyRecords)
  const entity = computeWeddingsByCentury(weddingsEntityRecords(entityEvents))
  const diffs = diffCenturies('weddings', legacy.centuries, entity.centuries)
  if (legacy.total !== entity.total) diffs.push(`weddings total legacy ${legacy.total} vs entity ${entity.total}`)
  if (legacy.undated !== entity.undated) diffs.push(`weddings undated legacy ${legacy.undated} vs entity ${entity.undated}`)
  return finish('weddings-by-century', diffs)
}

/** Divorce parity per century: legacy family aggregate vs LifeEvent DIVORCE. */
export function compareDivorcesCenturyParity(
  legacyRecords: readonly DivorceRecord[],
  entityEvents: readonly EntityEventInput[],
): CenturyParityResult {
  const legacy = computeDivorcesByCentury(legacyRecords)
  const entity = computeDivorcesByCentury(divorcesEntityRecords(entityEvents))
  const diffs = diffCenturies('divorces', legacy.centuries, entity.centuries)
  if (legacy.total !== entity.total) diffs.push(`divorces total legacy ${legacy.total} vs entity ${entity.total}`)
  if (legacy.undated !== entity.undated) diffs.push(`divorces undated legacy ${legacy.undated} vs entity ${entity.undated}`)
  return finish('divorces-by-century', diffs)
}
