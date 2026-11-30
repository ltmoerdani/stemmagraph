// GEDCOM 7 DATE round-trip fixtures for v459 unit 4 (closing the remaining scope).
//
// 15 cases: 11 verbatim DATE strings from the official maximal70.ged fixture
// (gedcom.io/testfiles/gedcom70/maximal70.ged, accessed 19 Nov 2026) and
// 4 grammar-derived cases from the GEDCOM 7.0.18 spec (Date chapter) because the
// official fixture contains neither the standard JULIAN/HEBREW/FRENCH_R calendars nor
// the BCE epoch (evidence Sena wake-329/330,
// notes/ev_2026-11-19_w329_matrix_authz_gedcom_fixtures.md).
//
// Each case stores the DATE string exactly as written in the source
// (byte-per-byte). The round-trip test parses through parseEventDateExt,
// re-formats through formatGedcomDateValueExt, then compares the
// result against this verbatim string.
//
// Pure data: no code imports at all, no side effects.

/** One DATE round-trip case. */
export interface DateRoundtripFixture {
  /** Case slug used to select the fixture in tests. */
  readonly id: string
  /** Case class label. */
  readonly kelas: string
  /** Original string: official fixture or spec grammar derivative. */
  readonly asal: 'maximal70' | 'turunan-grammar'
  /** Location in maximal70 (line number) or the grammar basis for derivatives. */
  readonly konteks: string
  /** Verbatim original DATE string, byte-per-byte, the round-trip assert reference. */
  readonly dateVerbatim: string
  /** TIME substructure that accompanies it in the source (documentary). */
  readonly time?: string
  /** PHRASE substructure that accompanies it in the source (documentary). */
  readonly phrase?: string
}

/** 11 cases from the official maximal70.ged fixture. */
export const DATE_FIXTURES_MAXIMAL70: readonly DateRoundtripFixture[] = [
  {
    id: 'periode-from-to-phrase-event',
    kelas: 'FROM/TO period with PHRASE (variant 1)',
    asal: 'maximal70',
    konteks: 'maximal70.ged line 136 (also 384): 2 DATE FROM 1700 TO 1800, 3 PHRASE No date phrase',
    dateVerbatim: 'FROM 1700 TO 1800',
    phrase: 'No date phrase',
  },
  {
    id: 'periode-from-to-phrase-sour-data',
    kelas: 'FROM/TO period with PHRASE on SOUR.DATA (variant 2)',
    asal: 'maximal70',
    konteks: 'maximal70.ged line 691 (also 718): 3 DATE FROM 1701 TO 1800, 4 PHRASE 18th century',
    dateVerbatim: 'FROM 1701 TO 1800',
    phrase: '18th century',
  },
  {
    id: 'periode-to-saja-phrase',
    kelas: 'TO-only period with PHRASE',
    asal: 'maximal70',
    konteks: 'maximal70.ged line 886: 1 DATE TO 1880, 2 PHRASE Dissolved in the 1870s',
    dateVerbatim: 'TO 1880',
    phrase: 'Dissolved in the 1870s',
  },
  {
    id: 'head-date-time',
    kelas: 'DATE+TIME on HEAD',
    asal: 'maximal70',
    konteks: 'maximal70.ged line 50: 1 DATE 10 JUN 2022, 2 TIME 15:43:20.48Z',
    dateVerbatim: '10 JUN 2022',
    time: '15:43:20.48Z',
  },
  {
    id: 'date-time-phrase',
    kelas: 'complete DATE+TIME+PHRASE',
    asal: 'maximal70',
    konteks: 'maximal70.ged line 99: 2 DATE 27 MAR 2022, 3 TIME 16:02, 3 PHRASE Afternoon',
    dateVerbatim: '27 MAR 2022',
    time: '16:02',
    phrase: 'Afternoon',
  },
  {
    id: 'eksak-hari-bulan-tahun-polos',
    kelas: 'exact day-month-year date without substructure',
    asal: 'maximal70',
    konteks: 'maximal70.ged line 312: 2 DATE 28 MAR 2022 (event deat type)',
    dateVerbatim: '28 MAR 2022',
  },
  {
    id: 'eksak-buri-type',
    kelas: 'exact date on a TYPE buri event',
    asal: 'maximal70',
    konteks: 'maximal70.ged line 301: 2 DATE 30 MAR 2022 (event buri type)',
    dateVerbatim: '30 MAR 2022',
  },
  {
    id: 'eksak-hari-satu-digit-jan',
    kelas: 'exact date with a single-digit day (birth type)',
    asal: 'maximal70',
    konteks: 'maximal70.ged line 375: 2 DATE 1 JAN 2000 (event birth type)',
    dateVerbatim: '1 JAN 2000',
  },
  {
    id: 'eksak-hari-satu-digit-chr',
    kelas: 'exact date with a single-digit day and AGE (chr type)',
    asal: 'maximal70',
    konteks: 'maximal70.ged line 378: 2 DATE 9 JAN 2000, 2 AGE 8d (event chr type)',
    dateVerbatim: '9 JAN 2000',
  },
  {
    id: 'eksak-27-mar-berulang',
    kelas: 'exact date, the most common form in maximal70',
    asal: 'maximal70',
    konteks: 'maximal70.ged: 2 DATE 27 MAR 2022 repeated across dozens of structures (e.g. line 169, 181, 495)',
    dateVerbatim: '27 MAR 2022',
  },
  {
    id: 'tahun-saja-marr',
    kelas: 'year only (year precision)',
    asal: 'maximal70',
    konteks: 'maximal70.ged line 224: 2 DATE 1998 on 1 MARR',
    dateVerbatim: '1998',
  },
]

/**
 * 4 cases derived from the GEDCOM 7.0.18 spec grammar (Date chapter).
 *
 * NOT part of the official maximal70 fixture: the official fixture contains
 * neither the standard JULIAN/HEBREW/FRENCH_R calendars nor the BCE epoch
 * (verified by Sena wake-329/330). The shapes below are built directly from
 * grammar type-Date spec 7.0.18:
 *   date = [calendar D] [[day D] month D] year [D epoch]
 *   calendar = GREGORIAN / JULIAN / FRENCH_R / HEBREW / extTag
 *   epoch = BCE / extTag
 * and flagged with asal 'turunan-grammar'.
 */
export const DATE_FIXTURES_TURUNAN_GRAMMAR: readonly DateRoundtripFixture[] = [
  {
    id: 'kalender-julian',
    kelas: 'JULIAN calendar in the escape form @#DJULIAN@',
    asal: 'turunan-grammar',
    konteks: 'grammar 7.0.18 Date chapter: calendar = JULIAN (escape form @#DJULIAN@)',
    dateVerbatim: '@#DJULIAN@ 12 JAN 1900',
  },
  {
    id: 'kalender-hebrew',
    kelas: 'HEBREW calendar with a non-Gregorian month (TSH)',
    asal: 'turunan-grammar',
    konteks: 'grammar 7.0.18 Date chapter: calendar = HEBREW; month TSH (Tishri) is specific to the Hebrew calendar, not mapped in this phase',
    dateVerbatim: '@#DHEBREW@ 5 TSH 5760',
  },
  {
    id: 'kalender-french-r',
    kelas: 'FRENCH_R calendar with a non-Gregorian month (VEND)',
    asal: 'turunan-grammar',
    konteks: 'grammar 7.0.18 Date chapter: calendar = FRENCH_R; month VEND (Vendemiaire) is specific to the French Revolutionary calendar, not mapped in this phase',
    dateVerbatim: '@#DFRENCH_R@ 12 VEND 10',
  },
  {
    id: 'epoch-bce-polos',
    kelas: 'BCE epoch without a calendar prefix',
    asal: 'turunan-grammar',
    konteks: 'grammar 7.0.18 Date chapter: epoch = BCE at the end of the date body without a calendar prefix',
    dateVerbatim: '12 JAN 100 BCE',
  },
]

/** All 15 DATE round-trip cases (11 maximal70 + 4 derived). */
export const DATE_ROUNDTRIP_FIXTURES: readonly DateRoundtripFixture[] = [
  ...DATE_FIXTURES_MAXIMAL70,
  ...DATE_FIXTURES_TURUNAN_GRAMMAR,
]

/** Case count, used to assert fixture completeness. */
export const JUMLAH_KASUS_DATE_ROUNDTRIP = DATE_ROUNDTRIP_FIXTURES.length
