/**
 * v417 phase 1: turns GEDCOM text into a list of IncomingRecord for
 * buildMergePlan on the preview dry-run path.
 *
 * The text is split per level 0 record with a sub-line stack per record;
 * the durable identity (UID, EXID+TYPE, REFN) is extracted through
 * extractDurableIdentity so preview match candidates use
 * the same matching as apply v418 later.
 *
 * PURE module: no DB, no server, no filesystem, never throws.
 */
import type { IncomingRecord } from './importMergePlan';
import { extractDurableIdentity } from './importMergePlan';

interface RawRecord {
  source: 'INDI' | 'FAM';
  xref: string;
  /** Level >= 1 lines belonging to this record, verbatim (used for durable identity). */
  lines: string[];
}

/** LEVEL [XREF] TAG [payload]; takes level, xref, tag, and the remaining payload. */
const LINE_RE = /^\s*(\d+)\s+(?:@([^@]+)@\s+)?([A-Za-z0-9_]+)\s*(.*)$/;

function toIncoming(raw: RawRecord): IncomingRecord {
  const identity = extractDurableIdentity(raw.lines);
  const record: IncomingRecord = {
    source: raw.source,
    xref: raw.xref,
    uid: identity.uid,
    refn: identity.refn,
    exids: identity.exids,
  };
  return record;
}

/**
 * Splits GEDCOM text per level 0 INDI/FAM record. Other records (HEAD,
 * TRLR, NOTE, etc.) are ignored. Unparsable lines are silently ignored;
 * reporting problem lines stays the import-gate job.
 */
export function incomingRecordsFromGedcom(text: string): IncomingRecord[] {
  const raws: RawRecord[] = [];
  let current: RawRecord | null = null;
  for (const line of text.split('\n')) {
    const m = LINE_RE.exec(line);
    if (m === null) continue;
    const level = Number(m[1]);
    if (level === 0) {
      const tag = m[3];
      const xref = m[2];
      if ((tag === 'INDI' || tag === 'FAM') && typeof xref === 'string' && xref !== '') {
        current = { source: tag, xref, lines: [] };
        raws.push(current);
      } else {
        current = null;
      }
      continue;
    }
    if (current !== null) {
      current.lines.push(line);
    }
  }
  // Mapping happens after all lines are collected so the
  // durable identity reads the full lines, not an empty slice at the start of the record.
  return raws.map(toIncoming);
}
