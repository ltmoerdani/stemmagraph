import { parseGenealogicalDate, toGedcomDateValue, roundTrip, type GenealogicalDate } from './genealogical-date'
import { normalizeGender, toGedcomSex, type Gender } from './gender'

/**
 * PURE GEDCOM bridge for genealogy: no import from server/, no prisma.
 */

/**
 * Convert a date string payload into GenealogicalDate JSON via parseGenealogicalDate.
 * Return null for an invalid payload, without throwing.
 */
export function datePayloadFromGed(payload: string | null | undefined): GenealogicalDate | null {
  if (payload === null || payload === undefined) return null
  const text = String(payload).trim()
  if (text === '') return null
  try {
    return parseGenealogicalDate(text)
  } catch {
    return null
  }
}

/**
 * Gender to a GEDCOM 7 SEX string via normalizeGender then toGedcomSex.
 */
export function sexFromGender(g: Gender | string | null | undefined): string {
  return toGedcomSex(normalizeGender(g))
}

/**
 * Exact round-trip identity: parse -> toGedcomDateValue must come back
 * identical to the input string for exact dates, FROM-TO, BET-AND,
 * ABT/CAL/EST, and whole phrases. Meaning is verified via roundTrip
 * (parsing the serialized result must still succeed). Return null when
 * invalid or when the result is not identical.
 */
export function roundTripFromGed(payload: string | null | undefined): string | null {
  if (payload === null || payload === undefined) return null
  const text = String(payload).trim()
  if (text === '') return null

  const parsed = parseGenealogicalDate(text)
  if (parsed === null) return null

  const reparsed = roundTrip(text)
  if (reparsed === null) return null

  // Whole phrase: the original text is stored as-is, identity = the text itself.
  if (parsed.phrase !== undefined) {
    return parsed.phrase === text ? text : null
  }

  const value = toGedcomDateValue(parsed)
  return value === text ? value : null
}
