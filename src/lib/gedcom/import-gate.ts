/**
 * Schema gate wiring into the import path (STG v120 phase iii).
 *
 * Thin layer between the GEDCOM parse result and the schema gate: takes
 * a list of line-aware structure entries, runs runSchemaGate, then
 * builds the per-line reject list (line, structure URI, reason).
 * This module does not change importPipeline behaviour; the gate is
 * reporting-only, so import callers may use or ignore
 * its result.
 *
 * PURE module: no server/, store/, or UI imports, no filesystem.
 */
import {
  runSchemaGate,
  type SchemaGateEntry,
  type SchemaGateReport,
} from './schema-gate';

/** One line rejected by the gate: location, URI, and reason. */
export interface ImportGateReject {
  /** Source line number (1-based) where the violation was detected. */
  line: number;
  /**
   * URI of the problematic structure. For a misplaced structure that has no
   * URI of its own in the schema, the parent URI is included instead.
   * Underscore extension tags (GEDCOM 7 spec chapter 1.5) are not included
   * in this list.
   */
  structureUri: string;
  reason: 'unknown_structure' | 'cardinality_violated';
}

/** Wiring result: summary report plus a reject list ready to display. */
export interface ImportGateResult {
  report: SchemaGateReport;
  rejects: ImportGateReject[];
}

/**
 * Runs the gate over the parse result, then maps issues to rejects per
 * line. The reject order follows the issue order from runSchemaGate:
 * per-entry issues (unknown) first in parse order, then
 * cardinality violations aggregated per parent. Pure: the same input
 * always produces identical reports and rejects.
 */
export function runImportGate(entries: SchemaGateEntry[]): ImportGateResult {
  const report: SchemaGateReport = runSchemaGate(entries);
  const rejects: ImportGateReject[] = report.issues.map((issue) => ({
    line: issue.line,
    structureUri: issue.structureUri,
    reason: issue.reason,
  }));
  return { report, rejects };
}
