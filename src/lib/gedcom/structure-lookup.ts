/**
 * GEDCOM 7 structure validation lookup table (STG v120-i phase i-b).
 *
 * Data source: the output of scripts/generate-gedcom-schema-tables.mjs
 * (src/lib/gedcom/schema/gedcom7-structures.json, read once via a static import).
 *
 * PURE module: no server/ imports, no runtime filesystem access other than
 * reading that JSON. The document root key uses the empty string ('').
 */
import tableJson from './schema/gedcom7-structures.json';

export interface StructureEntry {
  uri: string;
  cardinality: string;
  payload: string | null;
}

interface StructureTable {
  meta: { counts: Record<string, number> };
  payloads: Record<string, string | null>;
  substructures: Record<string, Record<string, StructureEntry>>;
}

const table = tableJson as unknown as StructureTable;

const substructures: Readonly<Record<string, Record<string, StructureEntry>>> =
  table.substructures;
const payloads: Readonly<Record<string, string | null>> = table.payloads;

/**
 * Finds the <tag> substructure entry under the <superUri> superstructure.
 * For the document root, use superUri = '' (empty string).
 * Returns undefined when the combination is unknown.
 */
export function lookupStructure(
  superUri: string,
  tag: string,
): StructureEntry | undefined {
  return substructures[superUri]?.[tag];
}

/**
 * The payload type for a structure URI (e.g. 'https://gedcom.io/terms/v7/DATE'
 * returns the type-Date URI). Null when the structure has no payload or the
 * URI is not in the table.
 */
export function payloadType(structureUri: string): string | null {
  return payloads[structureUri] ?? null;
}

function isKnownTag(tag: string): boolean {
  for (const entries of Object.values(substructures)) {
    if (tag in entries) return true;
  }
  return false;
}

/**
 * GEDCOM extension marker: a tag prefixed with an underscore, or a tag/URI
 * combination unknown to the table. An extension is NOT rejected, only
 * recorded as an extension by the caller.
 */
export function isExtension(tagOrUri: string): boolean {
  if (tagOrUri.startsWith('_')) return true;
  if (tagOrUri.includes('://')) {
    return !(tagOrUri in payloads) && !(tagOrUri in substructures);
  }
  return !isKnownTag(tagOrUri);
}
