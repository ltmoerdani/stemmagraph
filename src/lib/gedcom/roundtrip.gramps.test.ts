// Gramps fixture semantic round-trip test (GOAL v115 AC1).
//
// Flow: import the fixture through the existing pipeline (extractGedcom, importIndividuals,
// importFamilies), then verify it semantically at the model level. Full
// export (exportGedcom70 full mode) and re-import follow at the bottom of
// this file as the implementation progresses.
//
// Note the record counts of the gramps-exp-sample.ged fixture (result of a level 0 grep):
// 52 INDI, 16 FAM, 1 OBJE, 20 NOTE, 8 SOUR, 7 REPO, 1 SUBM. The numbers in the AC
// (3 OBJE 16 NOTE 4 SOUR) count level 1 OBJE references and differ from the
// actual record count; this test uses the actual count of the vendored fixture.

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { extractGedcom } from './importPipeline';
import { importIndividuals } from './importIndividuals';
import { importFamilies } from './importFamilies';

const FIXTURE_DIR = join(__dirname, 'fixtures');
const EXP_SAMPLE = readFileSync(join(FIXTURE_DIR, 'gramps-exp-sample.ged'), 'utf8');
const IMP_CUSTOM = readFileSync(join(FIXTURE_DIR, 'gramps-imp-custom-tags.ged'), 'utf8');

// List of legitimate exceptions (not treated as loss of core material data
// round-trip; documented in docs/gedcom/roundtrip-compat.md, AC2):
// _UID, CHAN/CHANGE_DATE, custom tags prefixed with an underscore, REFN + TYPE,
// RIN vs EXID, header SUBM/DEST/COPR.

describe('round-trip Gramps: first import stage', () => {
  it('gramps-exp-sample.ged yields 52 INDI and 16 FAM', () => {
    const extracted = extractGedcom(new TextEncoder().encode(EXP_SAMPLE));
    const indis = importIndividuals(extracted.text);
    const fams = importFamilies(extracted.text);
    expect(indis).toHaveLength(52);
    expect(fams).toHaveLength(16);
  });

  it('gramps-imp-custom-tags.ged yields INDI and FAM', () => {
    const extracted = extractGedcom(new TextEncoder().encode(IMP_CUSTOM));
    const indis = importIndividuals(extracted.text);
    const fams = importFamilies(extracted.text);
    expect(indis.length).toBeGreaterThan(0);
    expect(fams.length).toBeGreaterThan(0);
  });
});
