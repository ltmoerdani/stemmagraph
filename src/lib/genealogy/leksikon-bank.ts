/**
 * Leksikon bank: records lemmas not yet listed in standard dictionaries,
 * together with their source quote anchors.
 *
 * Pure function: no react, zustand, prisma, or server.
 *
 * Source note: the primary source texts (Tuuk, Junghuhn, notes 551) are not
 * in the repo. In the seed data, only "den stam van een' boom" is written
 * verbatim in contract v243i. The Junghuhn quotes and notes 551 are summaries
 * taken from the contract and must be replaced with the original quotes once
 * the source texts are available.
 */

export interface LeksikonSource {
  /** Reference work, e.g. author name and year. */
  karya: string;
  /** Location within the work: volume, byte, page, or note number. */
  lokasi: string;
  /** Quote taken from the work. */
  kutipan: string;
}

export interface LeksikonEntry {
  lemma: string;
  makna?: string;
  alias?: string[];
  dictionaryRecorded: boolean;
  sources: LeksikonSource[];
  /** Marga or sub-marga note tied to the kinship lemma. */
  margaNote?: string;
}

export type AddEntryResult =
  | { ok: true; entry: LeksikonEntry; merged: boolean }
  | { ok: false; error: 'duplicate-lemma'; lemma: string };

/** Trim, lowercase, collapse repeated spaces. */
export function normalizeQuery(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, ' ');
}

function namesOf(entry: LeksikonEntry): string[] {
  return [entry.lemma, ...(entry.alias ?? [])].map(normalizeQuery);
}

function cloneEntry(entry: LeksikonEntry): LeksikonEntry {
  return {
    ...entry,
    alias: entry.alias ? [...entry.alias] : undefined,
    sources: entry.sources.map((s) => ({ ...s })),
  };
}

const SEED: LeksikonEntry[] = [
  {
    lemma: 'Batang',
    makna: 'Istilah botanik untuk batang, dipakai juga bagi cabang sungai.',
    dictionaryRecorded: false,
    sources: [
      {
        karya: 'Tuuk, vol 2',
        lokasi: 'byte 445197, p. approx. 113',
        kutipan: "den stam van een' boom",
      },
      {
        karya: 'Junghuhn 1847, vol 2',
        lokasi: 'byte 435544',
        kutipan: 'penamaan Batang oleh Batak dibedakan dari Hauptzufluss',
      },
    ],
  },
  {
    lemma: 'Kali Lumut',
    alias: ['Eik Simawangon'],
    dictionaryRecorded: false,
    sources: [
      {
        karya: 'notes 551',
        lokasi: 'footnote Dolok-Eik, pp. 95-96',
        kutipan: 'Dolok-Eik',
      },
    ],
  },
  {
    lemma: 'bengkila',
    makna: 'paman; suami dari saudara bapak (afinal ayah-berbagi).',
    dictionaryRecorded: false,
    sources: [
      {
        karya: 'KamusLengkap Karo-Indonesia',
        lokasi: 'lemma page bengkila, session 264, 6 Oct 2026',
        kutipan: 'paman; suami dari saudara bapak',
      },
      {
        karya: 'Jamparing, Rambe 2025, DOI 10.57235/jamparing.v3i1.4771',
        lokasi: 'full text, lines 173-174',
        kutipan:
          "Kaden are Bulang (grandfather), Nini (grandmother), Bapa (father), Nande (mother), Bengkila (the husband of the father's sister)",
      },
      {
        karya: 'Noviani 2025, PIPSI, DOI 10.26737/jpipsi.v10i1.6574',
        lokasi: 'full text, line 547',
        kutipan: 'with greetings such as uncle, aunt, bengkila.',
      },
    ],
  },
  {
    lemma: 'silih',
    makna: 'saudara laki-laki dari istri (afinal sisi istri).',
    dictionaryRecorded: false,
    sources: [
      {
        karya: 'KamusLengkap Karo-Indonesia',
        lokasi: 'lemma page silih, session 264, 6 Oct 2026',
        kutipan: 'saudara laki-laki dari istri',
      },
      {
        karya: 'Ginting 2017, OSF, DOI 10.31227/osf.io/mz6kh_v1',
        lokasi: 'full text, lines 596-598',
        kutipan: 'Laki-laki atau saudara dari istri, dan sebaliknya.',
      },
    ],
  },
  {
    lemma: 'empung',
    makna: 'kakek buyut; dalam istilah Karo Jahe disebut Nono.',
    dictionaryRecorded: false,
    sources: [
      {
        karya: 'Tuuk 1861, vol 2 Bijvoegsel',
        lokasi: 'p. 543, leaf 557, line 72119',
        kutipan: 'voeg in : (empung)',
      },
      {
        karya: 'Limbeng 2010, jlimbeng.blogspot.com',
        lokasi: 'perkade-kaden table',
        kutipan: 'Empung (Karo Jahe: Nono, kakek buyut)',
      },
    ],
  },
  {
    lemma: 'nini ribu',
    makna: 'panggilan terhadap nenek yang bermarga submarga Perangin-angin (pola tutur nini plus beru disingkat)',
    dictionaryRecorded: false,
    margaNote: 'Perangin-angin',
    sources: [
      {
        karya: 'KamusKaro.net Kamus Bahasa Karo Online',
        lokasi: 'lemma page nini-ribu (www.kamuskaro.net/indonesia/nini-ribu.html)',
        kutipan:
          'nini ribu adalah: panggilan terhadap nenek yang bermarga submarga perangin-angin',
      },
      {
        karya: 'Limbeng, SEKILAS ADAT BUDAYA KARO',
        lokasi: 'blog jlimbeng.blogspot.com post of 22 March 2010, greeting section item 2',
        kutipan: 'Beru Perangin-angin dipanggil Nini Ribu',
      },
    ],
  },
  {
    lemma: 'kela',
    makna: 'menantu laki-laki (istilah kekerabatan Karo)',
    dictionaryRecorded: false,
    sources: [
      {
        karya: 'Ginting 2017, Adat Perkawinan Karo',
        lokasi: 'full text, lines 770-771',
        kutipan:
          'masing masing agar dapat menerima calon kela (menantu laki-laki) dan calon (menantu perempuan)',
      },
      {
        karya: 'Woollams 1996, A Grammar of Karo Batak',
        lokasi: 'full text, line 3908',
        kutipan: 'kela ia : erkelakenca',
      },
      {
        karya: 'Jamparing dan Rambe 2025',
        lokasi: 'full text, line 233',
        kutipan: 'Bere-bere mamana, one Kela mamina Sendalanen nandangi kalimbubu',
      },
    ],
  },
];

let bank: LeksikonEntry[] = SEED.map(cloneEntry);

/** Restore the bank to its seed data (used by tests). */
export function resetLeksikonBank(): void {
  bank = SEED.map(cloneEntry);
}

/** Deep copy of the whole bank (read-only for callers), used by the bridge module. */
export function getLeksikonBank(): LeksikonEntry[] {
  return bank.map(cloneEntry);
}

/** Resolve via lemma or alias member, in both directions. */
export function lookupLeksikon(query: string): LeksikonEntry | undefined {
  const q = normalizeQuery(query);
  if (q === '') return undefined;
  const hit = bank.find((e) => namesOf(e).includes(q));
  return hit ? cloneEntry(hit) : undefined;
}

/**
 * Add an entry. When the new lemma is already used by another entry, the entry
 * is accepted only if one of its aliases connects to that entry; the result is
 * merged in as a new alias. Otherwise it is rejected as a duplicate.
 */
export function addEntry(entry: LeksikonEntry): AddEntryResult {
  const lemmaKey = normalizeQuery(entry.lemma);
  const aliasKeys = (entry.alias ?? []).map(normalizeQuery);
  const clash = bank.find((e) => namesOf(e).includes(lemmaKey));

  if (!clash) {
    const added = cloneEntry(entry);
    bank.push(added);
    return { ok: true, entry: cloneEntry(added), merged: false };
  }

  const clashNames = namesOf(clash);
  const connected = aliasKeys.some((a) => clashNames.includes(a));
  if (!connected) {
    return { ok: false, error: 'duplicate-lemma', lemma: entry.lemma };
  }

  const known = new Set(clashNames);
  const merged: string[] = [...(clash.alias ?? [])];
  for (const name of [entry.lemma, ...(entry.alias ?? [])]) {
    const key = normalizeQuery(name);
    if (!known.has(key)) {
      known.add(key);
      merged.push(name.trim());
    }
  }
  clash.alias = merged.length > 0 ? merged : undefined;
  return { ok: true, entry: cloneEntry(clash), merged: true };
}

/**
 * Collect unique marga values from the whole bank as fill-in suggestions for
 * margaNote. Values are trimmed, empties dropped, then loosely deduped via
 * isSameMarga so case, space, and hyphen variants fold into a single value;
 * the form from the first entry wins as canonical. The localeCompare sort
 * runs after dedup. The optional parameter exists only for testability;
 * without an argument the bank is read.
 */
export function suggestMargaValues(
  entries: LeksikonEntry[] = getLeksikonBank(),
): string[] {
  const canonical: string[] = [];
  for (const entry of entries) {
    const note = entry.margaNote?.trim();
    if (!note) continue;
    if (canonical.some((s) => isSameMarga(s, note))) continue;
    canonical.push(note);
  }
  return canonical.sort((a, b) => a.localeCompare(b));
}

/**
 * Light normalization of a marga: drop spaces at both ends, then fold runs
 * of spaces into a single space. Letter case is kept as is; this function
 * does not change case.
 */
export function normalizeMarga(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

/**
 * Compare two marga values loosely. Returns false when either value is
 * undefined or empty after trimming; true when both comparison keys are
 * identical. The key is built from lowercase, collapsed spaces, and hyphens
 * treated as equivalent to spaces, so "Perangin-angin", "perangin-angin",
 * and "perangin  angin" are considered the same.
 */
export function isSameMarga(
  a: string | undefined,
  b: string | undefined,
): boolean {
  if (a === undefined || b === undefined) return false;
  const keyA = normalizeMarga(a).toLowerCase().replace(/[\s-]+/g, ' ').trim();
  const keyB = normalizeMarga(b).toLowerCase().replace(/[\s-]+/g, ' ').trim();
  if (keyA === '' || keyB === '') return false;
  return keyA === keyB;
}

/**
 * Curated groups of spelling variants for a single marga (v252-vi). The
 * members of one group are different spellings of the same marga, not
 * different margas. Bank entries are neither merged nor changed; these
 * groups are only a read layer for search.
 *
 * Sources (accessed 8 Oct 2026):
 * - Wikipedia ID Sigalingging (research R-020): Galingging and Sigalingging
 *   are one marga with two spellings, so they are paired here.
 * - Wikipedia ID Saragih oldid 30001542 (PM first-hand verification):
 *   Garingging is the original branch of the Simalungun Saragih marga, while
 *   Sigalingging is a Toba marga of the Parna group. Garingging is
 *   deliberately NOT grouped with either of them and is used as the locking
 *   negative case in the testfile.
 */
export const MARGA_VARIAN_EQUIV: string[][] = [
  ['Galingging', 'Sigalingging'],
];

/**
 * Return the other spelling variants for a marga (v252-vi).
 *
 * When the input matches (via isSameMarga) one member of a group in
 * MARGA_VARIAN_EQUIV, every other member of that group is returned using the
 * seed canonical form. Beyond that, the function still returns a compact
 * composite candidate: the input after normalizeMarga with all spaces and
 * hyphens stripped, which is useful for matching compact forms such as
 * PeranginAngin. Input that is undefined or empty after trimming returns an
 * empty array.
 *
 * Pure: no I/O, no bank mutation, deterministic.
 */
export function varianEquiv(marga: string | undefined): string[] {
  if (marga === undefined) return [];
  const normalized = normalizeMarga(marga);
  if (normalized === '') return [];
  const hasil: string[] = [];
  for (const kelompok of MARGA_VARIAN_EQUIV) {
    if (!kelompok.some((anggota) => isSameMarga(anggota, marga))) continue;
    for (const anggota of kelompok) {
      if (isSameMarga(anggota, marga)) continue;
      if (hasil.some((s) => isSameMarga(s, anggota))) continue;
      hasil.push(anggota);
    }
  }
  const rapat = normalized.replace(/[\s-]+/g, '');
  if (rapat !== '' && !hasil.some((s) => isSameMarga(s, rapat))) {
    hasil.push(rapat);
  }
  return hasil;
}
