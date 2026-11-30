/**
 * Event-level RESN for GEDCOM 7 parsing (v133-i).
 *
 * GEDCOM 7 allows RESN at the event level (MARR, DEAT, and so on) in
 * addition to the INDI/FAM record level (see notes/298 and 299,
 * webtrees Fact.php treats RESN as an event fact).
 *
 * This module's contract is pure: it does not read the DB, does not run
 * exports, it only builds and normalizes RESN values.
 *
 * Accepted source shapes:
 * - An event object with a `resn` field (string or string array),
 *   the shape produced by the application structure mapping.
 * - A GEDCOM payload object with RESN-tagged sub-structures
 *   (field `sub`), the raw shape emitted by the gedcstruct vendor parser.
 *
 * The RESN value on a single line may hold multiple comma-separated values
 * (enumset, e.g. the maximal70 fixture: "CONFIDENTIAL, LOCKED").
 */

export type ResnLevel = 'CONFIDENTIAL' | 'PRIVACY' | 'LOCKED'

export const RESN_LEVELS: readonly ResnLevel[] = [
  'CONFIDENTIAL',
  'PRIVACY',
  'LOCKED',
]

/** Minimal GEDCOM sub-structure relevant to RESN. */
export interface ResnSubStructure {
  tag?: string
  value?: string
}

/**
 * Event input shape: a direct `resn` field, or a GEDCOM payload with
 * sub-structures (the `resn` value is ignored when both exist, the `resn`
 * field wins because it is already in application form).
 */
export interface EventResnInput {
  resn?: string | readonly string[] | null
  sub?: readonly ResnSubStructure[]
}

/** Record input shape (INDI/FAM) for determining the effective RESN. */
export type RecordResnInput = EventResnInput

/**
 * Normalizes a single RESN value token.
 *
 * - CONFIDENTIAL, PRIVACY, LOCKED are accepted case-insensitive
 *   and returned in canonical uppercase form.
 * - Unknown values are kept raw (whitespace-trimmed only); the parse layer
 *   does not judge values it does not know yet;
 *   the mapping to privacyStatus still lives in src/lib/privacy/resn.ts.
 * - An empty string after trimming returns null.
 */
export function normalizeResnToken(raw: string): string | null {
  const token = raw.trim()
  if (token === '') return null
  const upper = token.toUpperCase()
  if (upper === 'CONFIDENTIAL' || upper === 'PRIVACY' || upper === 'LOCKED') {
    return upper
  }
  return token
}

/**
 * Normalizes one RESN value line that may hold multiple values.
 * The GEDCOM 7 enumset is comma-separated, e.g. "CONFIDENTIAL, LOCKED".
 * Empty tokens caused by extra commas are dropped.
 */
export function normalizeResnLine(raw: string): string[] {
  return raw
    .split(',')
    .map((token) => normalizeResnToken(token))
    .filter((token): token is string => token !== null)
}

/**
 * Extracts the RESN value from an event-level structure.
 *
 * - A string `resn` field is normalized (case-insensitive, multi-value
 *   commas). An array `resn` field is normalized per element.
 * - When the `resn` field is absent, sub-structures tagged RESN are searched
 *   on the GEDCOM payload (`sub`), including lowercase tag shifts from
 *   several parsers.
 * - Returns null when the event carries no RESN at all; the empty-value
 *   contract is consistently null, not an empty array.
 */
export function extractEventResn(
  event: EventResnInput | null | undefined,
): string[] | null {
  if (event == null) return null

  const resn = event.resn
  if (typeof resn === 'string') {
    const dinormalkan = normalizeResnLine(resn)
    return dinormalkan.length > 0 ? dinormalkan : null
  }
  if (Array.isArray(resn)) {
    const dinormalkan = resn.flatMap((nilai) => normalizeResnLine(String(nilai)))
    return dinormalkan.length > 0 ? dinormalkan : null
  }

  const sub = event.sub
  if (Array.isArray(sub)) {
    const baris = sub.filter(
      (child) => typeof child?.tag === 'string' && child.tag.toUpperCase() === 'RESN',
    )
    const dinormalkan = baris.flatMap((child) =>
      typeof child.value === 'string' ? normalizeResnLine(child.value) : [],
    )
    return dinormalkan.length > 0 ? dinormalkan : null
  }

  return null
}

/**
 * Effective RESN for an event: event-level RESN takes precedence over
 * record-level RESN, following the webtrees Fact.php pattern (notes/298).
 *
 * - An event carrying RESN, whatever its content, wins over the record.
 * - Event empty, the record RESN is used.
 * - Both absent returns null (consistent null contract).
 */
export function effectiveResn(
  event: EventResnInput | null | undefined,
  record: RecordResnInput | null | undefined,
): string[] | null {
  const levelEvent = extractEventResn(event)
  if (levelEvent !== null) return levelEvent
  return extractEventResn(record)
}
