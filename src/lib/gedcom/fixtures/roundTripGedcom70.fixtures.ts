// Fixture suite round-trip GEDCOM 7.0 (v118-a, improve/stg-v118-a-rt-fixture).
//
// Source of truth: recorded research evidence for 11 GEDCOM 7 case classes:
// EXACT DATE, FROM-TO range, full BET-AND structure, ABT, CAL, EST,
// intact phrase, SEX M/F/X/U, @VOID@ CONT/CONC, FAMC two levels plus
// chronological CHIL, and the FAMS/FAMC two-way back-reference.
//
// Each fixture is a minimal GEDCOM 7.0 document, deliberately small so
// round-trip invariants can be enforced per class without noise. Payloads stay
// byte-exact: tests compare the canonical line shape, not the produced
// free re-render.

export interface RoundTripFixture {
  /** Case class slug, used by tests to select a fixture. */
  readonly id: string
  /** Case class label per the research evidence list. */
  readonly kelas: string
  /** Complete GEDCOM 7.0 document, terminated by a newline. */
  readonly gedcom: string
  /** Substring that must still exist after the round trip. */
  readonly invariant: readonly string[]
}

const HEAD = '0 HEAD\n1 GEDC\n2 VERS 7.0\n2 FORM LINEAGE-LINKED\n1 CHAR UTF-8\n'
const TRLR = '0 TRLR\n'

export const ROUND_TRIP_FIXTURES: readonly RoundTripFixture[] = [
  {
    id: 'date-eksak',
    kelas: 'EXACT DATE',
    gedcom:
      HEAD +
      '0 @I1@ INDI\n1 NAME Eksak /Kasus/\n1 SEX M\n1 BIRT\n2 DATE 2 OCT 1889\n' +
      TRLR,
    invariant: ['2 DATE 2 OCT 1889'],
  },
  {
    id: 'date-from-to',
    kelas: 'FROM-TO range',
    gedcom:
      HEAD +
      '0 @I1@ INDI\n1 NAME Rentang /Kasus/\n1 SEX F\n1 RESI\n2 DATE FROM 1900 TO 1910\n' +
      TRLR,
    invariant: ['2 DATE FROM 1900 TO 1910'],
  },
  {
    id: 'date-bet-and',
    kelas: 'full BET-AND structure',
    gedcom:
      HEAD +
      '0 @I1@ INDI\n1 NAME Bet /Kasus/\n1 SEX U\n1 BIRT\n2 DATE BET 1 JAN 1900 AND 31 DEC 1900\n' +
      TRLR,
    invariant: ['2 DATE BET 1 JAN 1900 AND 31 DEC 1900'],
  },
  {
    id: 'date-abt',
    kelas: 'ABT',
    gedcom:
      HEAD +
      '0 @I1@ INDI\n1 NAME Abt /Kasus/\n1 SEX M\n1 BIRT\n2 DATE ABT 1885\n' +
      TRLR,
    invariant: ['2 DATE ABT 1885'],
  },
  {
    id: 'date-cal',
    kelas: 'CAL',
    gedcom:
      HEAD +
      '0 @I1@ INDI\n1 NAME Cal /Kasus/\n1 SEX F\n1 BIRT\n2 DATE CAL 1885\n' +
      TRLR,
    invariant: ['2 DATE CAL 1885'],
  },
  {
    id: 'date-est',
    kelas: 'EST',
    gedcom:
      HEAD +
      '0 @I1@ INDI\n1 NAME Est /Kasus/\n1 SEX X\n1 BIRT\n2 DATE EST 1885\n' +
      TRLR,
    invariant: ['2 DATE EST 1885'],
  },
  {
    id: 'date-phrase',
    kelas: 'intact phrase',
    gedcom:
      HEAD +
      '0 @I1@ INDI\n1 NAME Phrase /Kasus/\n1 SEX U\n1 BIRT\n2 DATE (menurut batu nisan, terbaca samar)\n' +
      TRLR,
    invariant: ['2 DATE (menurut batu nisan, terbaca samar)'],
  },
  {
    id: 'sex-mf-x-u',
    kelas: 'SEX M/F/X/U',
    gedcom:
      HEAD +
      '0 @I1@ INDI\n1 NAME Alpha /Kasus/\n1 SEX M\n' +
      '0 @I2@ INDI\n1 NAME Beta /Kasus/\n1 SEX F\n' +
      '0 @I3@ INDI\n1 NAME Gamma /Kasus/\n1 SEX X\n' +
      '0 @I4@ INDI\n1 NAME Delta /Kasus/\n1 SEX U\n' +
      TRLR,
    invariant: ['1 SEX M', '1 SEX F', '1 SEX X', '1 SEX U'],
  },
  {
    id: 'void-cont-conc',
    kelas: '@VOID@ CONT/CONC',
    gedcom:
      HEAD +
      '0 @I1@ INDI\n1 NAME Void /Kasus/\n1 SEX U\n1 NOTE amanat @VOID@ dipertah\n2 CONT ANkan tanpa kehilangan tanda\n2 CONC baca dan barisnya\n' +
      TRLR,
    invariant: [
      '1 NOTE amanat @VOID@ dipertah',
      '2 CONT ANkan tanpa kehilangan tanda',
      '2 CONC baca dan barisnya',
    ],
  },
  {
    id: 'famc-dua-level-chil-kronologis',
    kelas: 'FAMC two levels plus chronological CHIL order',
    gedcom:
      HEAD +
      '0 @I1@ INDI\n1 NAME Kakek /Kasus/\n1 SEX M\n1 FAMS @F2@\n' +
      '0 @I2@ INDI\n1 NAME Nenek /Kasus/\n1 SEX F\n1 FAMS @F2@\n' +
      '0 @I3@ INDI\n1 NAME Anak Pertama /Kasus/\n1 SEX M\n1 BIRT\n2 DATE 5 MAR 1920\n1 FAMC @F2@\n1 FAMS @F1@\n' +
      '0 @I4@ INDI\n1 NAME Anak Kedua /Kasus/\n1 SEX F\n1 BIRT\n2 DATE 9 JUN 1923\n1 FAMC @F2@\n1 FAMS @F1@\n' +
      '0 @I5@ INDI\n1 NAME Cucu /Kasus/\n1 SEX U\n1 BIRT\n2 DATE 1 FEB 1948\n1 FAMC @F1@\n' +
      '0 @F1@ FAM\n1 MARR\n2 DATE 10 MAY 1947\n1 HUSB @I3@\n1 WIFE @I4@\n1 CHIL @I5@\n' +
      '0 @F2@ FAM\n1 MARR\n2 DATE 1919\n1 HUSB @I1@\n1 WIFE @I2@\n1 CHIL @I3@\n1 CHIL @I4@\n' +
      TRLR,
    invariant: ['1 CHIL @I3@\n1 CHIL @I4@'],
  },
  {
    id: 'fams-famc-dua-arah',
    kelas: 'FAMS/FAMC two-way back-reference',
    gedcom:
      HEAD +
      '0 @I1@ INDI\n1 NAME Suami /Kasus/\n1 SEX M\n1 FAMS @F1@\n' +
      '0 @I2@ INDI\n1 NAME Isteri /Kasus/\n1 SEX F\n1 FAMS @F1@\n' +
      '0 @I3@ INDI\n1 NAME Anak /Kasus/\n1 SEX U\n1 FAMC @F1@\n' +
      '0 @F1@ FAM\n1 HUSB @I1@\n1 WIFE @I2@\n1 CHIL @I3@\n' +
      TRLR,
    invariant: ['1 FAMS @F1@', '1 FAMC @F1@', '1 HUSB @I1@', '1 WIFE @I2@', '1 CHIL @I3@'],
  },
]

/** Total case classes required: 11 per the recorded research evidence. */
export const JUMLAH_KELAS_KASUS = 11
