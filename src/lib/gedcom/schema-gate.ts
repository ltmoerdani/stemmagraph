/**
 * GEDCOM 7 schema gate (STG v120 phase ii).
 *
 * Per-line reject reporting layer ON TOP OF the vendor lib: accepts a list
 * of line-aware parse entries, checks structure existence and
 * cardinality using the phase-i tables (structure-lookup.ts), then
 * returns a report. Does not throw an error, does not block the import.
 *
 * PURE module: no server/, store/, or UI imports. The lookup logic is not
 * duplicated; all known/unknown/payload decisions are delegated to
 * structure-lookup.ts.
 */
import { lookupStructure, type StructureEntry } from './structure-lookup';

export interface SchemaGateEntry {
  /** Source line number (1-based) where this structure appears. */
  line: number;
  /** Parent superstructure URI; empty string ('') for the document root. */
  superstructureUri: string;
  /** Tags appearing under that parent. */
  tag: string;
}

export interface SchemaGateIssue {
  line: number;
  /** URI of the problematic structure (for unknown: its parent URI). */
  structureUri: string;
  tag: string;
  reason: 'unknown_structure' | 'cardinality_violated';
}

export interface SchemaGateReport {
  issues: SchemaGateIssue[];
  /** Entries with an underscore tag valid as an extension, only counted. */
  extensionCount: number;
  /** Legal structure entries that passed the gate. */
  checkedCount: number;
}

/** Cardinality table shaped "{min:max}"; max 'M' means unbounded. */
function maxCardinality(cardinality: string): number | null {
  const m = /^\{(\d+):(\d+|M)\}$/.exec(cardinality);
  if (!m) return null;
  if (m[2] === 'M') return null;
  return Number(m[2]);
}

/**
 * Runs the gate over parse entries. Every entry falls into exactly one bucket:
 * issue (unknown or cardinality), extension, or checked. Two
 * calls with the same input produce an identical report.
 */
export function runSchemaGate(entries: SchemaGateEntry[]): SchemaGateReport {
  const issues: SchemaGateIssue[] = [];
  let extensionCount = 0;
  let checkedCount = 0;

  // Occurrence counter per (parent, tag) pair for the cardinality rule.
  const seen = new Map<
    string,
    { first: SchemaGateEntry; def: StructureEntry; count: number; violationLine?: number }
  >();

  for (const entry of entries) {
    const def = lookupStructure(entry.superstructureUri, entry.tag);

    if (def === undefined) {
      if (entry.tag.startsWith('_')) {
        // Free-form author extensions: legal, only their count is recorded.
        extensionCount += 1;
      } else {
        issues.push({
          line: entry.line,
          structureUri: entry.superstructureUri,
          tag: entry.tag,
          reason: 'unknown_structure',
        });
      }
      continue;
    }

    const key = entry.superstructureUri + '::' + entry.tag;
    const slot = seen.get(key) ?? { first: entry, def, count: 0 };
    slot.count += 1;
    const maxNow = maxCardinality(slot.def.cardinality);
    if (maxNow !== null && slot.count === maxNow + 1) {
      slot.violationLine = entry.line;
    }
    seen.set(key, slot);
  }

  // Cardinality is evaluated after per-parent aggregation completes.
  for (const slot of seen.values()) {
    const max = maxCardinality(slot.def.cardinality);
    if (max !== null && slot.count > max) {
      // One issue per (parent, tag) pair, pointing at the occurrence
      // that exceeds the limit.
      issues.push({
        line: slot.violationLine ?? slot.first.line,
        structureUri: slot.def.uri,
        tag: slot.first.tag,
        reason: 'cardinality_violated',
      });
      // Occurrences within the limit still count as checked.
      checkedCount += max;
      continue;
    }
    checkedCount += slot.count;
  }

  return { issues, extensionCount, checkedCount };
}
