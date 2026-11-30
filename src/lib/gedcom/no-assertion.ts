/**
 * NO (negative assertion) for GEDCOM 7 parsing (v137-i).
 *
 * GEDCOM 7 introduces the NO structure as a non-event assertion:
 * a statement that an event did NOT happen (e.g. NO MARR
 * means never married). See notes/306: the NO term,
 * enumset-EVEN with 31 values, NON_EVENT_STRUCTURE, spec 7.0.18.
 *
 * This module's contract is pure: it does not read the DB, does not touch
 * the import/export pipeline, it only normalizes and validates
 * NO lines from GEDCOM text.
 *
 * Accepted source shapes:
 * - `1 NO MARR` opens the MARR event assertion.
 * - `2 DATE TO 1900` or `2 DATE FROM 1900 TO 1950` (DatePeriod).
 * - `3 PHRASE text` / `2 SNOTE text` / `2 NOTE text`.
 * - Valid event payload: one of the 31 EVEN enum values OR
 *   an extTag prefixed with an underscore (e.g. _MYEVENT).
 */

/**
 * GEDCOM 7 enumset-EVEN: exactly 31 event values valid as an
 * payload NO (notes/306 temuan enum).
 */
export const NO_EVENT_ENUM: ReadonlySet<string> = new Set([
  'CENS', 'ADOP', 'BAPM', 'BARM', 'BASM', 'BIRT', 'BLES', 'BURI',
  'CHR', 'CHRA', 'CONF', 'CREM', 'DEAT', 'EMIG', 'FCOM', 'GRAD',
  'IMMI', 'NATU', 'ORDN', 'PROB', 'RETI', 'WILL', 'ANUL', 'DIV',
  'DIVF', 'ENGA', 'MARB', 'MARC', 'MARL', 'MARR', 'MARS',
])

/** One NO assertion that parsed successfully. */
export interface ParsedNoAssertion {
  /** Event tag: EVEN enum or an underscore extTag (verbatim). */
  event: string
  /** Raw DATE value when present (not yet normalized). */
  date?: string
  /** PHRASE value when present. */
  phrase?: string
  /** NOTE or SNOTE value when present (SNOTE is preferred). */
  note?: string
}

/** Structured warning for an invalid NO payload. */
export interface NoAssertionWarning {
  /** Input line number (1-based). */
  line: number
  message: string
}

/** Parse result of a set of NO lines. */
export interface ParsedNoResult {
  assertions: ParsedNoAssertion[]
  warnings: NoAssertionWarning[]
}

/**
 * Checks whether an event tag is valid as a NO payload:
 * an enumset-EVEN member OR an extTag prefixed with an underscore.
 */
export function isNoAssertionEvent(tag: string): boolean {
  return NO_EVENT_ENUM.has(tag) || tag.startsWith('_')
}

/**
 * Parses a NO-DATE DatePeriod: the form `TO <date>` or
 * `FROM <date> TO <date>`. Returns null when raw is not a known
 * pattern (not an error, just not a DatePeriod).
 */
export function parseNoDatePeriod(
  raw: string,
): { kind: 'TO' | 'FROM-TO'; from?: string; to: string } | null {
  const trimmed = raw.trim()

  const toOnly = /^TO\s+(.+)$/.exec(trimmed)
  if (toOnly) {
    return { kind: 'TO', to: toOnly[1].trim() }
  }

  const fromTo = /^FROM\s+(.+?)\s+TO\s+(.+)$/.exec(trimmed)
  if (fromTo) {
    return { kind: 'FROM-TO', from: fromTo[1].trim(), to: fromTo[2].trim() }
  }

  return null
}

/**
 * Parses GEDCOM lines that contain NO structures.
 *
 * Multi-event state machine: every `n NO <payload>` line
 * opens a new assertion; DATE/PHRASE/SNOTE/NOTE lines at a
 * deeper level are attached to the open assertion. Other lines
 * close the open assertion.
 *
 * An invalid payload (neither EVEN enum nor extTag) produces a structured
 * warning, NOT a throw: the parse layer does not judge, following the
 * existing pure module pattern.
 */
export function parseNoLines(lines: readonly string[]): ParsedNoResult {
  const assertions: ParsedNoAssertion[] = []
  const warnings: NoAssertionWarning[] = []

  let current: ParsedNoAssertion | null = null
  let currentDepth = 0

  const close = (): void => {
    current = null
    currentDepth = 0
  }

  lines.forEach((rawLine, index) => {
    const lineNumber = index + 1
    const match = /^(\d+)\s+(.+)$/.exec(rawLine.trim())
    if (!match) {
      close()
      return
    }

    const depth = Number(match[1])
    const rest = match[2]
    const spaceIndex = rest.indexOf(' ')
    const tag = spaceIndex === -1 ? rest : rest.slice(0, spaceIndex)
    const value = spaceIndex === -1 ? '' : rest.slice(spaceIndex + 1).trim()

    if (tag === 'NO') {
      close()
      if (!isNoAssertionEvent(value)) {
        warnings.push({
          line: lineNumber,
          message: `invalid NO payload: ${value || '(empty)'}`,
        })
        current = null
        return
      }
      current = { event: value }
      currentDepth = depth
      assertions.push(current)
      return
    }

    if (current !== null && depth > currentDepth) {
      if (tag === 'DATE') {
        current.date = value
        return
      }
      if (tag === 'PHRASE') {
        current.phrase = value
        return
      }
      if (tag === 'SNOTE' || tag === 'NOTE') {
        current.note = value
        return
      }
    }

    close()
  })

  return { assertions, warnings }
}
