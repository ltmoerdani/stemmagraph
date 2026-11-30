/**
 * Bridge from the lexicon to member search (v245i).
 *
 * Pure function: no react, zustand, prisma, or server. Combines the
 * lexicon alias resolver (leksikon-alias) with the search engine
 * (search-filter) without changing either.
 *
 * Query expansion: [original query, lemma, ...alias] when the resolver finds one
 * entry. An AMBIGUOUS or null result only returns [original query], because
 * silently picking one candidate would mislead the search.
 */

import { getLeksikonBank, normalizeQuery } from './leksikon-bank';
import { resolveLeksikonAlias } from './leksikon-alias';
import { searchWithAliases } from './search-filter';
import type { SearchFilterOptions, SearchMember } from './search-filter';

/**
 * Expand the query through the lexicon bank. The original query is always at index 0,
 * duplicates are dropped case-insensitively, order is deterministic.
 * An empty or whitespace-only query yields an empty array.
 */
export function expandQueryWithLeksikon(query: string): string[] {
  const originalKey = normalizeQuery(query);
  if (originalKey === '') return [];

  const terms: string[] = [query];
  const seen = new Set<string>([originalKey]);

  const resolved = resolveLeksikonAlias(query, getLeksikonBank());
  if (resolved === null || 'error' in resolved) return terms;

  for (const name of [resolved.lemma, ...(resolved.alias ?? [])]) {
    const key = normalizeQuery(name);
    if (key === '' || seen.has(key)) continue;
    seen.add(key);
    terms.push(name);
  }
  return terms;
}

/**
 * Search members with every form from the lexicon expansion. Each form
 * is run through searchWithAliases, and results are merged with dedup by
 * member.id in first-seen order.
 *
 * When expansion is empty (empty query), behavior follows searchWithAliases
 * as-is so structured filters still apply.
 *
 * Pure: input is not mutated, output is a new array.
 */
export function searchMembersWithLeksikon(
  members: SearchMember[],
  query: string,
  options: SearchFilterOptions = {},
): SearchMember[] {
  const terms = expandQueryWithLeksikon(query);
  if (terms.length === 0) {
    return searchWithAliases(members, query, options);
  }

  const seen = new Set<string>();
  const result: SearchMember[] = [];
  for (const term of terms) {
    for (const member of searchWithAliases(members, term, options)) {
      if (seen.has(member.id)) continue;
      seen.add(member.id);
      result.push(member);
    }
  }
  return result;
}
