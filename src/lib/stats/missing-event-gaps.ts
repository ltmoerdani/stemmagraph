/**
 * Missing event gaps statistics (pattern wt_statistic.php line 1114, anchor
 * getMissingEventGaps). A pure function, no I/O, no Date, no random,
 * deterministic.
 */

export interface PersonRecord {
  id: string;
  birthDate: string | null;
  birthPlace: string | null;
  deathDate: string | null;
}

export interface MissingEventGapsResult {
  rows: Array<{
    event: 'BIRT' | 'DEAT';
    kind: 'event' | 'place';
    value: number;
    total: number;
  }>;
}

const ERROR_PREFIX = 'missing-event-gaps';

function isMissingText(value: string | null): boolean {
  return value === null || value.trim() === '';
}

/**
 * Count event data gaps (birth/death, date/place). Rows are always 4 rows in
 * a fixed order: BIRT-event, BIRT-place, DEAT-event, DEAT-place. DEAT-place
 * always has value 0 because the schema has no deathPlace (contract
 * decision).
 */
export function computeMissingEventGaps(records: PersonRecord[]): MissingEventGapsResult {
  if (!Array.isArray(records)) {
    throw new Error(`${ERROR_PREFIX}: records must be an array`);
  }

  let birtEventMissing = 0;
  let birtPlaceMissing = 0;
  let deatEventMissing = 0;

  for (let i = 0; i < records.length; i++) {
    const record: unknown = records[i];
    if (typeof record !== 'object' || record === null) {
      throw new Error(`${ERROR_PREFIX}: record index ${i} is not an object`);
    }
    const entry = record as Record<string, unknown>;

    if (typeof entry.id !== 'string' || entry.id === '') {
      throw new Error(`${ERROR_PREFIX}: record index ${i} id must be a non-empty string`);
    }

    if (entry.birthDate !== null && typeof entry.birthDate !== 'string') {
      throw new Error(`${ERROR_PREFIX}: record index ${i} birthDate must be a string or null`);
    }
    if (entry.birthPlace !== null && typeof entry.birthPlace !== 'string') {
      throw new Error(`${ERROR_PREFIX}: record index ${i} birthPlace must be a string or null`);
    }
    if (entry.deathDate !== null && typeof entry.deathDate !== 'string') {
      throw new Error(`${ERROR_PREFIX}: record index ${i} deathDate must be a string or null`);
    }

    if (isMissingText(entry.birthDate)) {
      birtEventMissing++;
    }
    if (isMissingText(entry.birthPlace)) {
      birtPlaceMissing++;
    }
    if (isMissingText(entry.deathDate)) {
      deatEventMissing++;
    }
  }

  const total = records.length;

  return {
    rows: [
      { event: 'BIRT', kind: 'event', value: birtEventMissing, total },
      { event: 'BIRT', kind: 'place', value: birtPlaceMissing, total },
      { event: 'DEAT', kind: 'event', value: deatEventMissing, total },
      { event: 'DEAT', kind: 'place', value: 0, total },
    ],
  };
}
