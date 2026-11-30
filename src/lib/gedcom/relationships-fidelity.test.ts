// Characterization test of non-core GEDCOM 7 relation fidelity (GOAL v159 phase i).
// NOT a desired-behaviour spec: each case locks the CURRENT behaviour of the vendor parser
// (GEDCStruct.fromString with g7ConfGEDC) on FAMC-STAT,
// CHIL-PEDI, and ADOP/ADOP-FAMC, with an actual-status comment
// (intact / partial / missing / ignored).
// Enumset sources verified 25 Sep (spec 7.0.18):
// FAMC-STAT = CHALLENGED | DISPROVEN | PROVEN; PEDI = ADOPTED | BIRTH |
// FOSTER | SEALING | OTHER; ADOP = HUSB | WIFE | BOTH; ADOP-FAMC 0:1 pointer.
import { describe, expect, it } from 'vitest';
import { GEDCStruct, g7ConfGEDC } from './vendor/gedcstruct.js';

const QUIET = () => {};

function parse(ged: string): GEDCStruct[] {
  return GEDCStruct.fromString(ged, g7ConfGEDC, QUIET);
}

const HEAD = '0 HEAD\n1 GEDC\n2 VERS 7.0\n';

function sub(record: GEDCStruct, tag: string): GEDCStruct | undefined {
  return record.sub.find((s) => s.tag === tag);
}

function subSub(record: GEDCStruct, parent: string, tag: string): GEDCStruct | undefined {
  const p = sub(record, parent);
  return p ? p.sub.find((s) => s.tag === tag) : undefined;
}

describe('karakterisasi parser GEDCOM 7: relasi non-inti (v159-i)', () => {
  it('case 1: FAMC STAT with the 3 official values is read intact as a string payload', () => {
    // Actual: the vendor parser stores the STAT line as a sub-structure with a string payload.
    const ged = HEAD + '0 @I1@ INDI\n1 FAMC @F1@\n2 STAT PROVEN\n0 @F1@ FAM\n1 CHIL @I1@\n0 TRLR\n';
    const recs = parse(ged);
    const indi = recs.find((r) => r.tag === 'INDI');
    expect(indi).toBeDefined();
    const famc = sub(indi!, 'FAMC');
    expect(famc).toBeDefined();
    const stat = sub(famc!, 'STAT');
    expect(stat?.payload).toBe('PROVEN');
  });

  it('case 2: FAMC STAT CHALLENGED and DISPROVEN are also read intact', () => {
    const ged = HEAD + '0 @I1@ INDI\n1 FAMC @F1@\n2 STAT CHALLENGED\n0 @F2@ INDI\n1 FAMC @F1@\n2 STAT DISPROVEN\n0 @F1@ FAM\n1 CHIL @I1@\n0 TRLR\n';
    const recs = parse(ged);
    const indis = recs.filter((r) => r.tag === 'INDI');
    expect(indis).toHaveLength(2);
    const s1 = subSub(indis[0]!, 'FAMC', 'STAT');
    const s2 = subSub(indis[1]!, 'FAMC', 'STAT');
    expect(s1?.payload).toBe('CHALLENGED');
    expect(s2?.payload).toBe('DISPROVEN');
  });

  it('case 3: an unknown FAMC STAT value (FOO) is still stored (vendor parser without enum validation)', () => {
    // Actual: the vendor GEDCStruct does not validate the enumset; the FOO value is stored as-is.
    const ged = HEAD + '0 @I1@ INDI\n1 FAMC @F1@\n2 STAT FOO\n0 @F1@ FAM\n1 CHIL @I1@\n0 TRLR\n';
    const recs = parse(ged);
    const indi = recs.find((r) => r.tag === 'INDI');
    const stat = subSub(indi!, 'FAMC', 'STAT');
    expect(stat?.payload).toBe('FOO');
  });

  it('case 4: the FAMC STAT phrase (_PHRASE) is stored intact including the underscore', () => {
    // Actual: a GEDCOM 7 phrase is written with a leading underscore, and the parser stores the text as-is.
    const ged = HEAD + '0 @I1@ INDI\n1 FAMC @F1@\n2 STAT _kira-kira\n0 @F1@ FAM\n1 CHIL @I1@\n0 TRLR\n';
    const recs = parse(ged);
    const indi = recs.find((r) => r.tag === 'INDI');
    const stat = subSub(indi!, 'FAMC', 'STAT');
    expect(stat?.payload).toBe('_kira-kira');
  });

  it('case 5: CHIL PEDI with the 5 official values is read intact on the FAM side', () => {
    // Actual: PEDI is placed under CHIL inside the FAM record and stored as a string payload.
    const pedis = ['ADOPTED', 'BIRTH', 'FOSTER', 'SEALING', 'OTHER'];
    const famLines = pedis.map((p, i) => `0 @F${i}@ FAM\n1 CHIL @I${i}@\n2 PEDI ${p}\n`).join('');
    const indiLines = pedis.map((_, i) => `0 @I${i}@ INDI\n1 FAMC @F${i}@\n`).join('');
    const ged = HEAD + famLines + indiLines + '0 TRLR\n';
    const recs = parse(ged);
    const fams = recs.filter((r) => r.tag === 'FAM');
    expect(fams).toHaveLength(5);
    pedis.forEach((p, i) => {
      const chil = sub(fams[i]!, 'CHIL');
      const pedi = sub(chil!, 'PEDI');
      expect(pedi?.payload).toBe(p);
    });
  });

  it('case 6: an unknown CHIL PEDI and phrase are stored as-is (no enum validation)', () => {
    const ged = HEAD + '0 @F1@ FAM\n1 CHIL @I1@\n2 PEDI FOO\n0 @F2@ FAM\n1 CHIL @I2@\n2 PEDI _dianggap\n0 @I1@ INDI\n1 FAMC @F1@\n0 @I2@ INDI\n1 FAMC @F2@\n0 TRLR\n';
    const recs = parse(ged);
    const fams = recs.filter((r) => r.tag === 'FAM');
    expect(sub(sub(fams[0]!, 'CHIL')!, 'PEDI')?.payload).toBe('FOO');
    expect(sub(sub(fams[1]!, 'CHIL')!, 'PEDI')?.payload).toBe('_dianggap');
  });

  it('case 7: ADOP with a FAMC pointer and an ADOP HUSB/WIFE/BOTH sub is stored on the INDI', () => {
    // Actual: the ADOP-FAMC structure is 1 ADOP containing 1 FAMC pointer; the parser
    // stores it as a sub-structure with a resolved pointer payload or a
    // structure, both still reachable through the tag.
    const ged = HEAD + '0 @I1@ INDI\n1 ADOP\n2 FAMC @F1@\n3 ADOP BOTH\n0 @F1@ FAM\n1 CHIL @I1@\n0 TRLR\n';
    const recs = parse(ged);
    const indi = recs.find((r) => r.tag === 'INDI');
    const adop = sub(indi!, 'ADOP');
    expect(adop).toBeDefined();
    const famcInAdop = sub(adop!, 'FAMC');
    expect(famcInAdop).toBeDefined();
    const adopVal = sub(famcInAdop!, 'ADOP');
    expect(adopVal?.payload).toBe('BOTH');
  });

  it('case 8: one INDI with two FAMC pointers (two families), both are read', () => {
    const ged = HEAD + '0 @I1@ INDI\n1 FAMC @F1@\n1 FAMC @F2@\n0 @F1@ FAM\n1 CHIL @I1@\n0 @F2@ FAM\n1 CHIL @I1@\n0 TRLR\n';
    const recs = parse(ged);
    const indi = recs.find((r) => r.tag === 'INDI');
    const famcs = indi!.sub.filter((s) => s.tag === 'FAMC');
    expect(famcs).toHaveLength(2);
  });

  it('case 9: parse then serialize round trip keeps STAT and PEDI lines byte-identical', () => {
    const ged = HEAD + '0 @I1@ INDI\n1 FAMC @F1@\n2 STAT PROVEN\n0 @F1@ FAM\n1 CHIL @I1@\n2 PEDI ADOPTED\n0 TRLR\n';
    const recs = parse(ged);
    const out = (recs as unknown as { toString(newline?: string): string }).toString();
    const statLine = out.split('\n').find((l) => l.includes('STAT'));
    const pediLine = out.split('\n').find((l) => l.includes('PEDI'));
    // Actual: the vendor serialization preserves the STAT/PEDI line content exactly.
    expect(statLine?.trim()).toBe('2 STAT PROVEN');
    expect(pediLine?.trim()).toBe('2 PEDI ADOPTED');
  });

  it('case 10: both STAT (INDI side) and PEDI (FAM side) directions are read together in one document', () => {
    const ged = HEAD + '0 @I1@ INDI\n1 FAMC @F1@\n2 STAT DISPROVEN\n0 @F1@ FAM\n1 CHIL @I1@\n2 PEDI FOSTER\n0 TRLR\n';
    const recs = parse(ged);
    const indi = recs.find((r) => r.tag === 'INDI');
    const fam = recs.find((r) => r.tag === 'FAM');
    expect(subSub(indi!, 'FAMC', 'STAT')?.payload).toBe('DISPROVEN');
    expect(sub(sub(fam!, 'CHIL')!, 'PEDI')?.payload).toBe('FOSTER');
  });
});
