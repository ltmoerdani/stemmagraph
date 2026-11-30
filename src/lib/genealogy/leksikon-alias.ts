/**
 * Leksikon alias resolver: look up a bank entry via alternative names.
 *
 * Pure function: no react, zustand, prisma, or server. Only
 * consumes types and normalizeQuery from leksikon-bank.
 *
 * Two matching tiers, stopping at the first tier that yields a hit:
 * 1. Exact name after pre-1947 oe/u spelling normalization (Loemoet = Lumut).
 * 2. Name after a leading generic hydronym variant is stripped (Aek, Batang, Air,
 *    Lau, Krueng, Way, Kali, Sungai) with spaces ignored, matched in both
 *    directions (Aek Batanggadis = Batang Gadis).
 *
 * When more than one entry matches at the same tier, the result is an
 * AMBIGUOUS object holding the candidate list, not a silent pick.
 */

import { normalizeQuery } from './leksikon-bank';
import type { LeksikonEntry } from './leksikon-bank';

export interface LeksikonAmbiguous {
  error: 'AMBIGUOUS';
  candidates: LeksikonEntry[];
}

export type ResolveAliasResult = LeksikonEntry | LeksikonAmbiguous | null;

/** Regional generic hydronym variants (notes 552: Batang/Lau/Air/Krueng/Way). */
const GENERIC_PREFIXES = ['aek', 'batang', 'air', 'lau', 'krueng', 'way', 'kali', 'sungai'];

/** Minimum name remainder so an attached generic (Batanggadis) may be stripped. */
const MIN_REMAINDER = 3;

/** Pre-1947 spelling: oe reads as u, on top of the base normalization. */
function foldSpelling(name: string): string {
  return normalizeQuery(name).replace(/oe/g, 'u');
}

/** Lowercase only: spaces, punctuation, and digits are ignored. */
function compactKey(name: string): string {
  return foldSpelling(name).replace(/[^a-z]/g, '');
}

function stripGenericPrefixes(key: string): string {
  let current = key;
  for (;;) {
    let next = current;
    for (const prefix of GENERIC_PREFIXES) {
      if (!current.startsWith(prefix)) continue;
      const rest = current.slice(prefix.length);
      if (rest.length >= MIN_REMAINDER) {
        next = rest;
        break;
      }
    }
    if (next === current) return current;
    current = next;
  }
}

function namesOf(entry: LeksikonEntry): string[] {
  return [entry.lemma, ...(entry.alias ?? [])];
}

function pick(candidates: LeksikonEntry[]): ResolveAliasResult | undefined {
  if (candidates.length === 0) return undefined;
  if (candidates.length === 1) return candidates[0];
  return { error: 'AMBIGUOUS', candidates };
}

/**
 * Find the entry for a query via lemma or alias, tolerant of the old spelling
 * (oe/u) and generic hydronym variants. Returns a single entry, null when
 * unknown, or an AMBIGUOUS object when more than one entry matches.
 */
export function resolveLeksikonAlias(query: string, bank: readonly LeksikonEntry[]): ResolveAliasResult {
  if (normalizeQuery(query) === '') return null;
  if (compactKey(query) === '') return null;

  const exact = foldSpelling(query);
  const exactHit = pick(bank.filter((e) => namesOf(e).some((n) => foldSpelling(n) === exact)));
  if (exactHit !== undefined) return exactHit;

  const looseKeys = new Set([compactKey(query), stripGenericPrefixes(compactKey(query))]);
  const loose = bank.filter((e) =>
    namesOf(e).some((n) => {
      const key = compactKey(n);
      return looseKeys.has(key) || looseKeys.has(stripGenericPrefixes(key));
    }),
  );
  return pick(loose) ?? null;
}
