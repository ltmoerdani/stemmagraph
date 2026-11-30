/**
 * Line-level GEDCOM parser for tag lines with an optional payload
 * (STG v465 unit B).
 *
 * Contract: a tag line WITHOUT a payload (e.g. "1 SOUR") is valid with an
 * empty payload; the GEDCOM 7 grammar makes the payload optional after the delimiter
 * tag. Trailing spaces after the tag (e.g. "1 SOUR  ") are treated as a
 * delimiter plus empty payload, not a payload containing spaces. Double spaces
 * between level and tag are accepted leniently and coalesced as one
 * delimiter, with no error.
 *
 * Consistent with the earlier merged modules: lineValueUnescape (unescaping
 * @@ in the payload on import) and placePayload (an empty payload returning
 * undefined, excess whitespace collapsed). Whitespace coalescing in
 * this module only touches the delimiter position between tokens; spaces inside
 * the payload are kept as-is.
 *
 * A line that cannot be parsed (empty, no level, no tag) returns null
 * without throwing an error; validating document validity stays the job of
 * import-gate (documented fail-soft, same pattern as
 * lineContinuation).
 *
 * PURE module: no server/, store/, or UI imports, no filesystem.
 */

/** Parse result of one GEDCOM tag line. */
export interface ParsedTagLine {
  /** Numeric level at the start of the line. */
  level: number;
  /** Xref without the @ delimiters, when the line carries one. */
  xref: string | undefined;
  /** Line tag. */
  tag: string;
  /** Line payload; undefined means empty (no payload). */
  payload: string | undefined;
}

/** GEDCOM tag: letters, digits, underscore (the TAG lemma in spec 7.0). */
const TAG_RE = /^[A-Za-z0-9_]+/;

/** Xref shaped @id@ with no @ inside. */
const XREF_RE = /^@([^@]+)@/;

/**
 * Parses one GEDCOM tag line into a token structure.
 *
 * Returns null when the line is empty after trimming, does not start with a
 * numeric level, or is a level only without a tag (the grammar requires a tag).
 * Whitespace at the start and end of the line is ignored; runs of spaces at the
 * delimiter position between tokens count as one delimiter (lenient).
 */
export function parseTagLine(raw: string): ParsedTagLine | null {
  const s = raw.replace(/^\s+/, '').replace(/\s+$/, '');
  if (s === '') return null;

  const levelMatch = /^(\d+)/.exec(s);
  if (levelMatch === null) return null;
  const level = Number.parseInt(levelMatch[1], 10);
  let rest = s.slice(levelMatch[1].length);

  // Delimiter runs after the level coalesce into one (lenient).
  rest = rest.replace(/^\s+/, '');

  let xref: string | undefined;
  const xrefMatch = XREF_RE.exec(rest);
  if (xrefMatch !== null) {
    xref = xrefMatch[1];
    rest = rest.slice(xrefMatch[0].length).replace(/^\s+/, '');
  }

  const tagMatch = TAG_RE.exec(rest);
  if (tagMatch === null) return null;
  const tag = tagMatch[0];
  rest = rest.slice(tagMatch[0].length);

  // Remainder after the tag: runs of spaces at the delimiter position coalesce into
  // one; an empty payload (including trailing whitespace only) returns undefined.
  let payload: string | undefined;
  if (/^\s/.test(rest)) {
    const trimmed = rest.replace(/^\s+/, '');
    payload = trimmed === '' ? undefined : trimmed;
  }

  return { level, xref, tag, payload };
}

/**
 * Formats one GEDCOM tag line from the token structure.
 *
 * An empty payload (undefined) yields a line without a trailing delimiter,
 * so a tag line without a payload exports back with no leftover spaces and
 * the structure is unchanged on round trip.
 */
export function formatTagLine(parsed: ParsedTagLine): string {
  const xrefPart = parsed.xref === undefined ? '' : `@${parsed.xref}@ `;
  const payloadPart = parsed.payload === undefined ? '' : ` ${parsed.payload}`;
  return `${parsed.level} ${xrefPart}${parsed.tag}${payloadPart}`;
}

/**
 * Parses a small GEDCOM document: splits lines (LF/CRLF/CR), parses each
 * non-empty line. Unparseable lines are skipped fail-soft; for a valid
 * document round trip the result is identical to the canonical input.
 */
export function parseGedcomDocument(text: string): ParsedTagLine[] {
  const out: ParsedTagLine[] = [];
  for (const line of text.split(/\r\n|\r|\n/)) {
    if (line.trim() === '') continue;
    const parsed = parseTagLine(line);
    if (parsed !== null) out.push(parsed);
  }
  return out;
}
