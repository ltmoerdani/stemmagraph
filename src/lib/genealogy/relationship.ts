/**
 * Child-to-parent relation type, a superset of GEDCOM pedi.
 * BIRTH/ADOPTED/FOSTER come directly from PEDI;
 * OTHER holds other values (sealed, case variants, etc).
 */
export type RelationshipType = 'BIRTH' | 'ADOPTED' | 'FOSTER' | 'OTHER'

/**
 * Mapping of GEDCOM PEDI values to RelationshipType.
 *
 * Rule: BIRTH/ADOPTED/FOSTER map to themselves, EVERY OTHER VALUE
 * (including 'sealed' and case variants) maps to
 * OTHER. The raw property stores the original value as-is so the round-trip
 * loses no data; case conversion is the reader's concern, not the
 * mapping's.
 *
 * @param pedi raw PEDI value from the source (GEDCOM/CSV)
 */
export function mapPediToRelationship(pedi: string): {
  type: RelationshipType
  raw: string
} {
  if (
    pedi === 'BIRTH' ||
    pedi === 'ADOPTED' ||
    pedi === 'FOSTER'
  ) {
    return { type: pedi, raw: pedi }
  }
  return { type: 'OTHER', raw: pedi }
}

/**
 * Simple partner relation between two persons.
 *
 * This structure deliberately does NOT prevent one person from appearing in many
 * relations (no monogamy assumption): there is no uniqueness check at the
 * structure level, and one person may be a partner in different relations.
 * personA and personB are string identifiers (e.g. internal ids).
 */
export interface PartnerRelation {
  partners: [string, string]
  type: 'PARTNER'
}

export function makePartnerRelation(
  personA: string,
  personB: string,
): PartnerRelation {
  return { partners: [personA, personB], type: 'PARTNER' }
}
