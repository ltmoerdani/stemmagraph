/**
 * Preferred spouse summary (v374 GAP #6): pure module for the preferred
 * spouse summary of multi-marriage individuals, family statistics pillar of
 * VISION-stemmagraph. Semantic anchor: webtrees Individual.php
 * getCurrentSpouse() which takes spouseFamilies()->last() then
 * family->spouse(this). The webtrees assumption: FAMS is stored in
 * chronological order, so the preferred spouse is the spouse in the LAST
 * family of the input order. An individual without FAMS has no preferred
 * spouse. Strict parser pattern references:
 * divorce-rate-by-marriage-cohort.ts and average-family-size-by-century.ts.
 * Pattern reference, not a code copy. No server/ imports, no prisma, no
 * fetch, no system Date, no I/O: a pure transformation of arrays into
 * numbers.
 *
 * Contract: computePreferredSpouseSummary(payload) accepts the object { individuals,
 * families }.
 *   individuals: array { id: string; birthDate: string | null; fams: string[]
 *   }, fams in input family order (chronological).
 *   families: array { familyId: string; marriageDate: string | null;
 *   husbandId: string | null; wifeId: string | null }.
 *
 * Semantics per individual with fams:
 *   - last family = fams[fams.length - 1].
 *   - The family is not found in families, the individual is not registered
 *   as husband/wife in that family, or the spouse slot is empty:
 *   preferredSpouseUnresolved, not an error.
 *   - The spouse slot is filled: preferredSpouseResolved, and the preferred
 *   spouse is the person in the opposite slot.
 * Invariant: resolved + unresolved = individualsWithFams.
 *
 * Output payload:
 *   - individualsTotal: number of all input individuals.
 *   - individualsWithFams: individuals with at least one fams entry.
 *   - preferredSpouseResolved / preferredSpouseUnresolved.
 *   - marriageIndexDistribution: the preferred spouse is marriage #1, #2,
 *   #3plus; keys '1', '2', '3plus'; the index = the length of the
 *   individual's fams (the last family is always the last marriage); only
 *   resolved individuals enter the distribution, so the sum of the three keys
 *   = preferredSpouseResolved. The keys are always complete.
 *   - averageAgeGapAtMarriage: mean absolute age difference between the
 *   individual and the preferred spouse at the last family's marriage date,
 *   rounded to 2 decimals (pattern v370/v371). Only couples where the
 *   individual's birthDate, the spouse's birthDate, and the marriageDate are
 *   all valid dates; age is full years per the marriage-age pattern (negative
 *   age or a marriage before birth is skipped). No valid data = null.
 *
 * Strict indexed parsing pattern v370/v373 (prefix preferred-spouse-summary):
 * payload not an object, individuals or families not an array, entry not an
 * object, id or familyId not a string or an empty string, birthDate or
 * marriageDate of the wrong type, format not YYYY-MM-DD, month outside 1 to
 * 12, a calendar-invalid date including 29 Feb in a non-leap year, fams not
 * an array, a fams element that is not a string or is empty, husbandId or
 * wifeId not a string or null, a duplicate individual id, or a duplicate
 * familyId all THROW an indexed Error instead of being silently filtered. An
 * empty input is valid and yields a zero payload with averageAgeGapAtMarriage
 * null.
 *
 * Deterministic: pure counter aggregation, stable input order, identical
 * input yields an identical result. No randomness, no system clock, no I/O on
 * the data path.
 */

export interface PreferredSpouseIndividualInput {
  id: string
  birthDate: string | null
  fams: string[]
}

export interface PreferredSpouseFamilyInput {
  familyId: string
  marriageDate: string | null
  husbandId: string | null
  wifeId: string | null
}

export interface PreferredSpouseSummaryPayload {
  individuals: PreferredSpouseIndividualInput[]
  families: PreferredSpouseFamilyInput[]
}

export interface PreferredSpouseSummaryResult {
  individualsTotal: number
  individualsWithFams: number
  preferredSpouseResolved: number
  preferredSpouseUnresolved: number
  marriageIndexDistribution: {
    '1': number
    '2': number
    '3plus': number
  }
  averageAgeGapAtMarriage: number | null
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const ERROR_PREFIX = 'preferred-spouse-summary'

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

function daysInMonth(year: number, month: number): number {
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (month === 2 && isLeapYear(year)) return 29
  return lengths[month - 1]
}

interface Ymd {
  y: number
  m: number
  d: number
}

/** Strict ISO date into a calendar tuple; the input is already validated. */
function toYmd(iso: string): Ymd {
  return {
    y: Number(iso.slice(0, 4)),
    m: Number(iso.slice(5, 7)),
    d: Number(iso.slice(8, 10)),
  }
}

/** Full year age from birth to the reference point (marriage-age pattern v280). */
function fullYears(from: Ymd, to: Ymd): number {
  let age = to.y - from.y
  if (to.m < from.m || (to.m === from.m && to.d < from.d)) age -= 1
  return age
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

/**
 * Strict ISO date pattern v370: a calendar-valid YYYY-MM-DD string or null.
 * Anything else throws an Error carrying the path.
 */
function parseStrictIsoDate(raw: unknown, path: string): string | null {
  if (raw === null) return null
  if (typeof raw !== 'string') {
    throw new Error(`${ERROR_PREFIX}: ${path} must be a string or null`)
  }
  if (!DATE_PATTERN.test(raw)) {
    throw new Error(`${ERROR_PREFIX}: ${path} format is not YYYY-MM-DD`)
  }
  const year = Number(raw.slice(0, 4))
  const month = Number(raw.slice(5, 7))
  const day = Number(raw.slice(8, 10))
  if (month < 1 || month > 12) {
    throw new Error(`${ERROR_PREFIX}: ${path} month outside 1 to 12`)
  }
  if (day < 1 || day > daysInMonth(year, month)) {
    throw new Error(`${ERROR_PREFIX}: ${path} is not a valid calendar date`)
  }
  return raw
}

/** The spouse slot is a valid string or null; empty and wrong-typed values are rejected. */
function parseSpouseSlot(raw: unknown, path: string): string | null {
  if (raw === null) return null
  if (typeof raw !== 'string') {
    throw new Error(`${ERROR_PREFIX}: ${path} must be a string or null`)
  }
  if (raw.length === 0) {
    throw new Error(`${ERROR_PREFIX}: ${path} must not be an empty string`)
  }
  return raw
}

export function computePreferredSpouseSummary(
  payload: unknown,
): PreferredSpouseSummaryResult {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    throw new Error(`${ERROR_PREFIX}: payload must be an object`)
  }
  const envelope = payload as Record<string, unknown>
  if (!Array.isArray(envelope.individuals)) {
    throw new Error(`${ERROR_PREFIX}: individuals must be an array`)
  }
  if (!Array.isArray(envelope.families)) {
    throw new Error(`${ERROR_PREFIX}: families must be an array`)
  }

  const families = new Map<string, PreferredSpouseFamilyInput>()
  envelope.families.forEach((entry, index) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      throw new Error(`${ERROR_PREFIX}: families index ${index} is not an object`)
    }
    const record = entry as Record<string, unknown>
    if (typeof record.familyId !== 'string') {
      throw new Error(`${ERROR_PREFIX}: families index ${index} familyId must be a string`)
    }
    if (record.familyId.length === 0) {
      throw new Error(`${ERROR_PREFIX}: families index ${index} familyId must not be an empty string`)
    }
    if (families.has(record.familyId)) {
      throw new Error(`${ERROR_PREFIX}: families index ${index} familyId duplikat`)
    }
    const family: PreferredSpouseFamilyInput = {
      familyId: record.familyId,
      marriageDate: parseStrictIsoDate(
        record.marriageDate,
        `families index ${index} marriageDate`,
      ),
      husbandId: parseSpouseSlot(
        record.husbandId,
        `families index ${index} husbandId`,
      ),
      wifeId: parseSpouseSlot(record.wifeId, `families index ${index} wifeId`),
    }
    families.set(family.familyId, family)
  })

  const individuals: PreferredSpouseIndividualInput[] = []
  const birthByIndividual = new Map<string, string | null>()
  envelope.individuals.forEach((entry, index) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      throw new Error(`${ERROR_PREFIX}: individuals index ${index} is not an object`)
    }
    const record = entry as Record<string, unknown>
    if (typeof record.id !== 'string') {
      throw new Error(`${ERROR_PREFIX}: individuals index ${index} id must be a string`)
    }
    if (record.id.length === 0) {
      throw new Error(`${ERROR_PREFIX}: individuals index ${index} id must not be an empty string`)
    }
    if (birthByIndividual.has(record.id)) {
      throw new Error(`${ERROR_PREFIX}: individuals index ${index} id duplikat`)
    }
    if (!Array.isArray(record.fams)) {
      throw new Error(`${ERROR_PREFIX}: individuals index ${index} fams must be an array`)
    }
    const fams: string[] = []
    record.fams.forEach((famId, famIndex) => {
      if (typeof famId !== 'string') {
        throw new Error(
          `${ERROR_PREFIX}: individuals index ${index} fams position ${famIndex} must be a string`,
        )
      }
      if (famId.length === 0) {
        throw new Error(
          `${ERROR_PREFIX}: individuals index ${index} fams position ${famIndex} must not be an empty string`,
        )
      }
      fams.push(famId)
    })
    const birthDate = parseStrictIsoDate(
      record.birthDate,
      `individuals index ${index} birthDate`,
    )
    individuals.push({ id: record.id, birthDate, fams })
    birthByIndividual.set(record.id, birthDate)
  })

  const individualsTotal = individuals.length
  let individualsWithFams = 0
  let preferredSpouseResolved = 0
  let preferredSpouseUnresolved = 0
  const marriageIndexDistribution = {
    '1': 0,
    '2': 0,
    '3plus': 0,
  }
  const ageGaps: number[] = []

  individuals.forEach((individual) => {
    if (individual.fams.length === 0) return
    individualsWithFams += 1

    const lastFamId = individual.fams[individual.fams.length - 1]
    const family = families.get(lastFamId)
    if (family === undefined) {
      preferredSpouseUnresolved += 1
      return
    }

    let spouseId: string | null = null
    if (family.husbandId === individual.id && family.wifeId !== null) {
      spouseId = family.wifeId
    } else if (family.wifeId === individual.id && family.husbandId !== null) {
      spouseId = family.husbandId
    }
    if (spouseId === null || spouseId === individual.id) {
      preferredSpouseUnresolved += 1
      return
    }

    preferredSpouseResolved += 1
    const ordinal = individual.fams.length
    if (ordinal === 1) {
      marriageIndexDistribution['1'] += 1
    } else if (ordinal === 2) {
      marriageIndexDistribution['2'] += 1
    } else {
      marriageIndexDistribution['3plus'] += 1
    }

    const marriageIso = family.marriageDate
    const individualIso = individual.birthDate
    const spouseIso = birthByIndividual.get(spouseId)
    if (spouseIso === undefined) {
      // Spouse is not registered as an individual: no birthDate.
      return
    }
    if (marriageIso === null || individualIso === null || spouseIso === null) {
      return
    }
    const marriage = toYmd(marriageIso)
    const ageIndividual = fullYears(toYmd(individualIso), marriage)
    const ageSpouse = fullYears(toYmd(spouseIso), marriage)
    if (ageIndividual < 0 || ageSpouse < 0) {
      // A marriage before birth on either side is skipped,
      return
    }
    ageGaps.push(Math.abs(ageIndividual - ageSpouse))
  })

  let averageAgeGapAtMarriage: number | null = null
  if (ageGaps.length > 0) {
    const sum = ageGaps.reduce((total, gap) => total + gap, 0)
    averageAgeGapAtMarriage = round2(sum / ageGaps.length)
  }

  return {
    individualsTotal,
    individualsWithFams,
    preferredSpouseResolved,
    preferredSpouseUnresolved,
    marriageIndexDistribution,
    averageAgeGapAtMarriage,
  }
}
