/**
 * Pure search-filter engine for the family member list.
 * GOAL v150-STG-SEARCH-FILTER-ENGINE phase i.
 *
 * Deterministic free-text search and structured filters with no side effects
 * on external systems (pattern follows dedup-detect.ts).
 * Since v169-iii this module imports kinship-alias-phrase (pure) to
 * expand kinship alias lemma queries into canonical id labels.
 */

import { kinshipAliasPhrase } from './kinship-alias-phrase';
import { isSameMarga, varianEquiv } from './leksikon-bank';

export type SearchGender = 'M' | 'F' | 'X' | 'U';

/**
 * Minimum member shape required by the engine.
 * Optional text fields are treated the same as null.
 */
export interface SearchMember {
  id: string;
  name: string;
  nickname?: string | null;
  profession?: string | null;
  currentLocation?: string | null;
  marga?: string | null;
  birthPlace?: string | null;
  birthDate?: string | null;
  deathDate?: string | null;
  gender: SearchGender;
  generation: number;
}

/** Structured filter options for applySearchFilter. */
export interface SearchFilterOptions {
  /** Birthplace substring, case-insensitive. */
  birthPlace?: string;
  /** Gender that must match exactly. */
  gender?: SearchGender;
  /** Generation number that must match exactly. */
  generation?: number;
  /** true = still alive (deathDate null), false = already deceased. */
  isAlive?: boolean;
  /** Orthography-tolerant marga filter (v252-v), matched via matchesMargaTolerant. */
  marga?: string;
}

/** View mode for filterAndSort. */
export type SearchViewMode = 'showAlive' | 'showDeceased' | 'selectedGeneration';

/** Sort columns supported by filterAndSort. */
export type SearchSortBy = 'name' | 'birthDate' | 'generation' | 'profession' | 'currentLocation';

export type SearchSortDirection = 'asc' | 'desc';

/** Combined configuration for filterAndSort. */
export interface FilterSortOptions {
  viewMode: SearchViewMode;
  sortBy: SearchSortBy;
  sortDirection: SearchSortDirection;
  /** Generation number, used when viewMode is 'selectedGeneration'. */
  generation?: number;
}

/**
 * Normalize text for searching: lowercase and trim.
 * null/undefined values return an empty string so comparisons are safe.
 */
function normalizeText(value: string | null | undefined): string {
  return (value ?? '').toLowerCase().trim();
}

/**
 * Alive status derived from deathDate: null (or empty) means alive.
 */
function isMemberAlive(member: SearchMember): boolean {
  return (member.deathDate ?? null) === null;
}

/**
 * Check whether the query matches a single member text field (substring, case-insensitive).
 */
function matchesField(member: SearchMember, query: string, field: keyof SearchMember): boolean {
  return normalizeText(member[field] as string | null | undefined).includes(query);
}

/**
 * Marga normalization key for orthography-tolerant matching: lowercase,
 * runs of spaces and hyphens collapsed into a single space, then trimmed.
 * Pattern follows isSameMarga in leksikon-bank.ts so hyphenated,
 * spaced, and compact forms are treated as equivalent.
 */
function margaKey(value: string | null | undefined): string {
  return (value ?? '')
    .toLowerCase()
    .replace(/[\s-]+/g, ' ')
    .trim();
}

/**
 * Orthography-tolerant marga matching (v252-iii).
 *
 * Both sides are normalized via margaKey, then matched in both directions:
 * the query key is a substring of the recorded key OR vice versa.
 * The reverse direction covers the composite query 'Sembiring Meliala' against
 * the recorded 'Sembiring' that matchesField does not handle. The second layer
 * compares compact keys without separators so three orthographies of one
 * marga (Peranginangin, Perangin-angin, Perangin Angin) match each other.
 * Empty or null on either side returns false.
 *
 * Pure: no side effects, deterministic.
 */
export function matchesMargaTolerant(
  recorded: string | null | undefined,
  query: string | null | undefined,
): boolean {
  const keyRecorded = margaKey(recorded);
  const keyQuery = margaKey(query);
  if (keyRecorded === '' || keyQuery === '') return false;
  if (keyRecorded.includes(keyQuery) || keyQuery.includes(keyRecorded)) {
    return true;
  }
  const cRecorded = keyRecorded.replace(/ /g, '');
  const cQuery = keyQuery.replace(/ /g, '');
  return cRecorded.includes(cQuery) || cQuery.includes(cRecorded);
}

/**
 * Marga matching with a spelling-variant layer (v252-vi).
 *
 * If matchesMargaTolerant fails, check curated variant groups via
 * varianEquiv in BOTH directions: variants of the query are matched to the
 * recorded value, and variants of the recorded value are matched to the query.
 * A case that passes this layer: query 'Galingging' against recorded
 * 'Sigalingging' (one marga, two spellings). The Garingging case is untouched
 * because it is intentionally not grouped in the MARGA_VARIAN_EQUIV seed.
 *
 * Pure: no side effects, deterministic.
 */
function matchesMargaVarian(
  recorded: string | null | undefined,
  query: string | null | undefined,
): boolean {
  if (matchesMargaTolerant(recorded, query)) return true;
  if (margaKey(recorded) === '' || margaKey(query) === '') return false;
  const varianQuery = varianEquiv(query ?? undefined);
  if (varianQuery.some((v) => isSameMarga(v, recorded ?? undefined))) {
    return true;
  }
  const varianRecorded = varianEquiv(recorded ?? undefined);
  return varianRecorded.some((v) => isSameMarga(v, query ?? undefined));
}

/**
 * Apply free-text search and structured filters to the member list.
 *
 * The query is normalized (lowercase, trim) then matched as a case-insensitive
 * substring against name, profession, currentLocation, and nickname.
 * An empty query (after trim) passes every member that also passes the optional filters.
 *
 * Pure: input is not mutated, output is a new array, deterministic result.
 */
export function applySearchFilter(
  members: SearchMember[],
  query: string,
  options: SearchFilterOptions = {},
): SearchMember[] {
  const normalizedQuery = normalizeText(query);
  const normalizedBirthPlace = normalizeText(options.birthPlace);

  return members.filter((member) => {
    if (normalizedQuery !== '') {
      const textMatch =
        matchesField(member, normalizedQuery, 'name') ||
        matchesField(member, normalizedQuery, 'profession') ||
        matchesField(member, normalizedQuery, 'currentLocation') ||
        matchesField(member, normalizedQuery, 'nickname') ||
        matchesMargaTolerant(member.marga, normalizedQuery) ||
        matchesMargaVarian(member.marga, normalizedQuery);
      if (!textMatch) {
        return false;
      }
    }

    if (normalizedBirthPlace !== '') {
      if (!normalizeText(member.birthPlace).includes(normalizedBirthPlace)) {
        return false;
      }
    }

    if (options.gender !== undefined && member.gender !== options.gender) {
      return false;
    }

    if (options.generation !== undefined && member.generation !== options.generation) {
      return false;
    }

    if (options.isAlive !== undefined && isMemberAlive(member) !== options.isAlive) {
      return false;
    }

    if (options.marga !== undefined && normalizeText(options.marga) !== '') {
      if (!matchesMargaVarian(member.marga, options.marga)) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Kinship alias query expansion (v169-iii).
 *
 * If the query (after internal resolveAlias normalization) matches exactly one
 * KINSHIP_ALIASES lemma, the result is [original query, canonical id label]. The
 * [original, label] order is stable and deterministic. If the label equals the
 * original query (e.g. lemma 'anak' labeled 'anak'), the label is not duplicated.
 * An empty or unrecognized query returns [query] so the caller behaves
 * identically to a search without expansion.
 *
 * Pure: input is not mutated, output is a new array.
 */
export function expandAliasQuery(query: string): string[] {
  if (normalizeText(query) === '') {
    return [query];
  }
  const label = kinshipAliasPhrase(query, 'id');
  if (label === null || label === query) {
    return [query];
  }
  return [query, label];
}

/**
 * Alias-aware search (v169-iii): run applySearchFilter for each candidate from
 * expandAliasQuery then merge the results with dedup by id in first-seen order
 * (the [original, label] candidates are processed in order).
 * A non-alias query behaves identically to applySearchFilter.
 *
 * Pure: input is not mutated, output is a new array, deterministic.
 */
export function searchWithAliases(
  members: SearchMember[],
  query: string,
  options: SearchFilterOptions = {},
): SearchMember[] {
  const seen = new Set<string>();
  const result: SearchMember[] = [];
  for (const candidate of expandAliasQuery(query)) {
    for (const member of applySearchFilter(members, candidate, options)) {
      if (seen.has(member.id)) continue;
      seen.add(member.id);
      result.push(member);
    }
  }
  return result;
}

/**
 * Compare two strings lexically and deterministically (lowercase, trim).
 */
function compareString(a: string | null | undefined, b: string | null | undefined): number {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (na < nb) return -1;
  if (na > nb) return 1;
  return 0;
}

/**
 * Compare two date strings (ISO) deterministically.
 * Null values are placed at the end in asc order.
 */
function compareDate(a: string | null | undefined, b: string | null | undefined): number {
  const na = a ?? null;
  const nb = b ?? null;
  if (na === null && nb === null) return 0;
  if (na === null) return 1;
  if (nb === null) return -1;
  if (na < nb) return -1;
  if (na > nb) return 1;
  return 0;
}

/**
 * Filter by viewMode then sort in a single call.
 *
 * viewMode:
 * - 'showAlive': only members with deathDate null.
 * - 'showDeceased': only members with a deathDate set.
 * - 'selectedGeneration': only members whose generation equals
 *   options.generation (without options.generation the result is empty).
 *
 * Deterministic sort: the result is ordered by sortBy in sortDirection,
 * with a tie-break by id so identical input always yields the same
 * output order.
 *
 * Pure: input is not mutated, output is a new array.
 */
export function filterAndSort(
  members: SearchMember[],
  options: FilterSortOptions,
): SearchMember[] {
  let filtered: SearchMember[];

  switch (options.viewMode) {
    case 'showAlive':
      filtered = members.filter((member) => isMemberAlive(member));
      break;
    case 'showDeceased':
      filtered = members.filter((member) => !isMemberAlive(member));
      break;
    case 'selectedGeneration':
      filtered = members.filter(
        (member) => member.generation === options.generation,
      );
      break;
  }

  const directionFactor = options.sortDirection === 'desc' ? -1 : 1;

  return [...filtered].sort((a, b) => {
    let result = 0;
    switch (options.sortBy) {
      case 'name':
        result = compareString(a.name, b.name);
        break;
      case 'profession':
        result = compareString(a.profession, b.profession);
        break;
      case 'currentLocation':
        result = compareString(a.currentLocation, b.currentLocation);
        break;
      case 'birthDate':
        result = compareDate(a.birthDate, b.birthDate);
        break;
      case 'generation':
        result = a.generation - b.generation;
        break;
    }
    if (result !== 0) {
      return result * directionFactor;
    }
    // Deterministic tie-break by id.
    return compareString(a.id, b.id);
  });
}
