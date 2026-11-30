/**
 * Mean age at death per sex per birth-century cohort (v322 phase i): pure
 * module over an array of LifespanEntry, pillar 2 of VISION-stemmagraph.
 * Anchor: wt_statistic.php line 473 getAverageLifespanBySexAndCentury() with
 * a minimum sample guard of 10.
 *
 * No server/ imports, no prisma, no fetch, no network: a pure transformation
 * of the array into an aggregate payload.
 *
 * Two layers of checking are kept strictly separate (pattern v308 through
 * v321):
 *   1. The strict parser parseLifespanEntries THROWS an Error with the field
 *   name and element index for a malformed payload (not an array, element not
 *   an object, sex outside the enum, year not a number/null). There is no
 *   silent filter at the parser level.
 *   2. Valid-shape but invalid data is counted in counters, not thrown: null
 *   year, birthYear <= 0 (BCE guard), deathYear < birthYear. Age 0 (deathYear
 *   == birthYear) stays valid.
 *
 * Cohort filter: sex 'U' or null is skipped from the cells and counted in
 * excludedUnknown. Age = deathYear - birthYear (plain integer years, no
 * anniversary correction). Cohort century from the birth year:
 * floor(birthYear / 100) * 100, label "<start>-<start+99>".
 *
 * Guard: a century x sex cell with fewer than MIN_SAMPLES samples returns
 * null instead of a mean. An empty input, or all records invalid, still
 * returns the full payload without throwing. Deterministic: centuries in
 * ascending order, input order does not change the output.
 */

export const MIN_SAMPLES = 10;

export type Sex = 'M' | 'F' | 'U';

export interface LifespanEntry {
  sex: Sex | null;
  birthYear: number | null;
  deathYear: number | null;
}

export interface CenturyBucket {
  start: number;
  label: string;
}

export interface AvgLifespanPayload {
  sexes: ['F', 'M'];
  centuries: CenturyBucket[];
  matrix: (number | null)[][];
  sampleSizes: number[][];
  validLifespans: number;
  invalidLifespans: number;
  excludedUnknown: number;
}

interface SexSamples {
  f: number[];
  m: number[];
}

function isSex(value: unknown): value is Sex {
  return value === 'M' || value === 'F' || value === 'U';
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Strict parser: a malformed payload throws an Error with the field name and
 * element index in the message. Data whose shape is valid is accepted as is;
 * numeric acceptability (BCE, negative age) is judged in the compute layer as
 * invalid counters, not here.
 */
export function parseLifespanEntries(payload: unknown): LifespanEntry[] {
  if (!Array.isArray(payload)) {
    throw new Error(
      'parseLifespanEntries: payload must be an array, received ' + typeof payload,
    );
  }
  return payload.map((item, index) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(
        'parseLifespanEntries: element[' + index + '] must be an object, received ' +
        (item === null ? 'null' : typeof item),
      );
    }
    const raw = item as Record<string, unknown>;
    if (!isSex(raw.sex) && raw.sex !== null) {
      throw new Error(
        'parseLifespanEntries: element[' + index + '].sex must be "M", "F", "U", or null, received ' +
        JSON.stringify(raw.sex),
      );
    }
    if (raw.birthYear !== null && typeof raw.birthYear !== 'number') {
      throw new Error(
        'parseLifespanEntries: element[' + index + '].birthYear must be a number or null, received ' +
        typeof raw.birthYear,
      );
    }
    if (raw.deathYear !== null && typeof raw.deathYear !== 'number') {
      throw new Error(
        'parseLifespanEntries: element[' + index + '].deathYear must be a number or null, received ' +
        typeof raw.deathYear,
      );
    }
    return {
      sex: raw.sex as Sex | null,
      birthYear: raw.birthYear as number | null,
      deathYear: raw.deathYear as number | null,
    };
  });
}

function cellValue(samples: number[]): number | null {
  if (samples.length < MIN_SAMPLES) {
    return null;
  }
  const total = samples.reduce((acc, age) => acc + age, 0);
  return round1(total / samples.length);
}

/**
 * Compute the mean-age payload per sex per birth century. Accepts unknown so
 * the strict parser path is also exercised through the main entry point.
 */
export function computeAvgLifespanBySexCentury(payload: unknown): AvgLifespanPayload {
  const entries = parseLifespanEntries(payload);

  const cells = new Map<number, SexSamples>();
  let validLifespans = 0;
  let invalidLifespans = 0;
  let excludedUnknown = 0;

  for (const entry of entries) {
    if (entry.sex === 'U' || entry.sex === null) {
      excludedUnknown += 1;
      continue;
    }
    if (entry.birthYear === null || entry.deathYear === null) {
      invalidLifespans += 1;
      continue;
    }
    if (entry.birthYear <= 0) {
      invalidLifespans += 1;
      continue;
    }
    if (entry.deathYear < entry.birthYear) {
      invalidLifespans += 1;
      continue;
    }

    validLifespans += 1;
    const age = entry.deathYear - entry.birthYear;
    const start = Math.floor(entry.birthYear / 100) * 100;
    const cell = cells.get(start) ?? { f: [], m: [] };
    if (entry.sex === 'F') {
      cell.f.push(age);
    } else {
      cell.m.push(age);
    }
    cells.set(start, cell);
  }

  const starts = Array.from(cells.keys()).sort((a, b) => a - b);

  return {
    sexes: ['F', 'M'],
    centuries: starts.map((start) => ({
      start,
      label: start + '-' + (start + 99),
    })),
    matrix: starts.map((start) => {
      const cell = cells.get(start) as SexSamples;
      return [cellValue(cell.f), cellValue(cell.m)];
    }),
    sampleSizes: starts.map((start) => {
      const cell = cells.get(start) as SexSamples;
      return [cell.f.length, cell.m.length];
    }),
    validLifespans,
    invalidLifespans,
    excludedUnknown,
  };
}
