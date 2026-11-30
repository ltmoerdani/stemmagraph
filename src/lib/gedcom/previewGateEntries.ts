/**
 * v417 phase 1: mapping raw GEDCOM text into line-aware schema gate
 * entries.
 *
 * The vendor lib (GEDCStruct) carries no line numbers, while import-gate
 * reports rejects per line. This module replays the raw lines with a
 * simple level stack to estimate (line, parent URI, tag)
 * for each structure, then the result is ready to hand to runImportGate.
 *
 * Walking rules:
 * - A structure with an unknown parent is not reported (the parent
 *   problem is reported once, without false chained rejects).
 * - Lines that cannot be parsed (not a level+tag format) are ignored;
 *   validating document legality stays the caller's job.
 *
 * PURE module: no DB, no server, no filesystem, never throws.
 */
import type { SchemaGateEntry } from './schema-gate';
import { lookupStructure } from './structure-lookup';

interface Frame {
  level: number;
  uri: string;
  known: boolean;
}

/** LEVEL [XREF] TAG [payload]; the @..@ xref and payload are unused by the gate. */
const LINE_RE = /^\s*(\d+)\s+(?:@[^@]+@\s+)?([A-Za-z0-9_]+)/;

export function gateEntriesFromGedcom(text: string): SchemaGateEntry[] {
  const entries: SchemaGateEntry[] = [];
  const stack: Frame[] = [{ level: -1, uri: '', known: true }];

  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = LINE_RE.exec(lines[i]);
    if (m === null) continue;
    const level = Number(m[1]);
    const tag = m[2];

    while (stack.length > 1 && stack[stack.length - 1].level >= level) {
      stack.pop();
    }
    const parent = stack[stack.length - 1];
    if (parent.known) {
      entries.push({ line: i + 1, superstructureUri: parent.uri, tag });
      const def = lookupStructure(parent.uri, tag);
      stack.push({ level, uri: def?.uri ?? '', known: def !== undefined });
    } else {
      // Unknown parent: the child is not reported but is still pushed
      // so the next level is read consistently.
      stack.push({ level, uri: '', known: false });
    }
  }
  return entries;
}
