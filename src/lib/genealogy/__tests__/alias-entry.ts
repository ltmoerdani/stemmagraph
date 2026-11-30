// Test helper for kinship alias entries (v199-ii preventative).
//
// Background: the AliasEntry.note/depth/region fields are optional, and the
// recurring pattern behind a red CI was a new testfile calling string methods
// (includes, etc.) directly on an optional field without narrowing (TS18048
// 'possibly undefined'). This helper centralizes the narrowing in one place
// so a new testfile cannot repeat that pattern.
//
// Usage:
//   import { regionalEntry, regionalNote } from './__tests__/alias-entry';
//   expect(regionalNote('Karo', 'eda')).toContain('KBBI VI');

import { expect } from 'vitest';
import { KINSHIP_ALIASES_REGIONAL, type AliasEntry } from '../kinship-aliases';

type RegionalMap = Record<string, Record<string, AliasEntry>>;

/** Get an asserted-defined regional entry; the test fails when the lemma is missing. */
export function regionalEntry(region: string, key: string): AliasEntry {
  const map = (KINSHIP_ALIASES_REGIONAL as unknown as RegionalMap)[region];
  const entry = map?.[key];
  expect(entry, `regional alias entry ${region}.${key} not found`).toBeDefined();
  return entry as AliasEntry;
}

/** Get the regional entry note asserted-defined as a string. */
export function regionalNote(region: string, key: string): string {
  const entry = regionalEntry(region, key);
  expect(
    entry.note,
    `regional alias entry note ${region}.${key} is empty/undefined`,
  ).toBeDefined();
  return entry.note as string;
}

/** Assert the regional entry note contains every given substring. */
export function expectNoteContains(
  region: string,
  key: string,
  substrings: readonly string[],
): void {
  const note = regionalNote(region, key);
  for (const fragment of substrings) {
    expect(note).toContain(fragment);
  }
}
