/**
 * GEDCOM import line reader with a continuation joiner
 * (STG v464 unit 1b).
 *
 * The two continuation tags extend the payload of their parent structure: CONT
 * inserts U+000A between chunks, CONC (5.x legacy, still
 * valid in GEDCOM 7) joins directly with no separator. Lines are read
 * tolerating mixed CRLF/LF/CR; CRLF counts as one separator
 * so no phantom empty lines appear.
 *
 * Usage order together with unit 1a: run runCharsetGate first,
 * then hand the clean text (no BOM) to resolveLineContinuations.
 * The resolveAfterCharsetGate helper chains both at once and
 * passes gate rejects through unchanged, so the fail-closed property is
 * kept all the way to continuation resolution.
 *
 * A CONT/CONC without a level-1 parent above it is left as a plain
 * line (documented fail-soft); validating document legality stays
 * the import-gate job. The physical line number of each entry is recorded from the
 * first line of its group, ready for per-line reject reporting.
 *
 * Splitting LEVEL [XREF] TAG payload follows the same pattern as
 * similar preview modules (previewIncoming), so payload whitespace
 * splitting behaviour is consistent across the whole import path.
 *
 * PURE module: no server/, store/, or UI imports, no filesystem.
 */
import { runCharsetGate, type CharsetGateError } from './charsetGate';

/** One logical GEDCOM line with continuation payload joined. */
export interface GedcomSourceLine {
  /** Numeric level from the first line of the group. */
  level: number;
  /** Xref without the @ delimiters, when the group first line carries one. */
  xref: string | undefined;
  /** Tag of the group first line; joined CONT/CONC does not appear here. */
  tag: string;
  /** Full payload: CONT chunks joined with U+000A, CONC with no separator. */
  payload: string;
  /** Physical line number (1-based) of the group's first line. */
  line: number;
}

/** LEVEL [XREF] TAG [payload]; identical pattern to previewIncoming. */
const LINE_RE = /^\s*(\d+)\s+(?:@([^@]+)@\s+)?([A-Za-z0-9_]+)\s*(.*)$/;

/**
 * Splits text into physical lines with mixed EOL: CRLF counts as one
 * separator, a lone LF and a lone CR each as one. A file end without
 * EOL still yields its last line.
 */
export function splitGedcomLines(text: string): string[] {
  const lines: string[] = [];
  let start = 0;
  let i = 0;
  const n = text.length;
  while (i < n) {
    const ch = text[i];
    if (ch === '\r') {
      lines.push(text.slice(start, i));
      i += text[i + 1] === '\n' ? 2 : 1;
      start = i;
    } else if (ch === '\n') {
      lines.push(text.slice(start, i));
      i += 1;
      start = i;
    } else {
      i += 1;
    }
  }
  lines.push(text.slice(start));
  return lines;
}

/**
 * Reads GEDCOM text into logical lines with CONT/CONC joined into
 * the level-1 parent payload above it. Unparsable lines are ignored;
 * orphan CONT/CONC are left as plain lines (fail-soft).
 */
export function resolveLineContinuations(text: string): GedcomSourceLine[] {
  const result: GedcomSourceLine[] = [];
  const lastAtLevel: (GedcomSourceLine | undefined)[] = [];
  const rawLines = splitGedcomLines(text);
  for (let i = 0; i < rawLines.length; i++) {
    const m = LINE_RE.exec(rawLines[i]);
    if (m === null) continue;
    const level = Number(m[1]);
    const tag = m[3];
    const payload = m[4];
    const isContinuation = (tag === 'CONT' || tag === 'CONC') && level >= 1;
    if (isContinuation) {
      const parent = lastAtLevel[level - 1];
      if (parent !== undefined) {
        parent.payload =
          tag === 'CONT' ? parent.payload + '\n' + payload : parent.payload + payload;
        continue;
      }
      // Orphan: falls through to the plain-line path below so it stays
      // visible to downstream checkers instead of vanishing silently.
    }
    for (let lv = lastAtLevel.length - 1; lv >= level; lv--) {
      lastAtLevel[lv] = undefined;
    }
    const entry: GedcomSourceLine = { level, xref: m[2], tag, payload, line: i + 1 };
    lastAtLevel[level] = entry;
    result.push(entry);
  }
  return result;
}

/** Full unit 1a + 1b path: gate passes, continuation lines are joined. */
export interface ContinuationPipelineOk {
  ok: true;
  lines: GedcomSourceLine[];
}

/** Gate rejects: the byte offset error list is passed through without resolution. */
export interface ContinuationPipelineReject {
  ok: false;
  errors: CharsetGateError[];
}

export type ContinuationPipelineResult =
  | ContinuationPipelineOk
  | ContinuationPipelineReject;

/**
 * Chains runCharsetGate (unit 1a) with continuation resolution: the BOM
 * is stripped at the gate, the clean payload enters the line reader. Gate
 * rejects are passed through unchanged, fail-closed.
 */
export function resolveAfterCharsetGate(payload: string): ContinuationPipelineResult {
  const gate = runCharsetGate(payload);
  if (!gate.ok) {
    return { ok: false, errors: gate.errors };
  }
  return { ok: true, lines: resolveLineContinuations(gate.text) };
}
