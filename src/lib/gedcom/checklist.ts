// GEDCOM 7 round-trip checklist for Stemmagraph (STG v118-b).
// Source of needs: Sena research evidence, round-trip checklist items.
// This file is data + pure functions: no IO, no state, no imports.

export interface ChecklistEntry {
  id: string;
  area: string;
  requirement: string;
  specQuote: string;
  specUrl: string;
}

const SPEC_BASE = 'https://gedcom.io/specifications/FamilySearchGEDCOMi7.html';

export const RT_CHECKLIST: readonly ChecklistEntry[] = [
  {
    id: 'RT-01',
    area: 'DATE',
    requirement: 'Exact date (day month year) preserved byte-exact when exported again.',
    specQuote: 'An exact date specifies a day, a month, and a year.',
    specUrl: `${SPEC_BASE}#date`,
  },
  {
    id: 'RT-02',
    area: 'DATE',
    requirement: 'FROM-TO range (period) exported with period semantics, distinct from the BET-AND range.',
    specQuote: 'FROM and TO indicate the start and end of a period, while BET and AND indicate a range of possible dates.',
    specUrl: `${SPEC_BASE}#date-period`,
  },
  {
    id: 'RT-03',
    area: 'DATE',
    requirement: 'Approximate date with ABT/CAL/EST modifier keeps each quality word (3 modifier words with distinct meaning).',
    specQuote: 'ABT (about), CAL (calculated), and EST (estimated) each convey a different quality of the approximation.',
    specUrl: `${SPEC_BASE}#date-approximated`,
  },
  {
    id: 'RT-04',
    area: 'DATE',
    requirement: 'DATE as a phrase (text in parentheses) preserved intact without being split into date components.',
    specQuote: 'A date phrase is any kind of text that qualifies a date, enclosed in matching parentheses.',
    specUrl: `${SPEC_BASE}#date-phrase`,
  },
  {
    id: 'RT-05',
    area: 'SEX',
    requirement: 'SEX value is only M/F/X/U; X and U are not force-mapped to M or F during round-trip.',
    specQuote: 'The SEX payload is one of M, F, X, or U; X indicates other and U indicates undetermined or unreported.',
    specUrl: `${SPEC_BASE}#SEX`,
  },
  {
    id: 'RT-06',
    area: 'CONT-CONC',
    requirement: 'Empty payload on CONT/CONC exported as void pointer @VOID@, not an empty payload without a marker.',
    specQuote: 'The void pointer @VOID@ is used where a pointer is required but no value is provided.',
    specUrl: `${SPEC_BASE}#void-pointer`,
  },
  {
    id: 'RT-07',
    area: 'CONT-CONC',
    requirement: 'CONC is not emitted on export because the tag was removed in GEDCOM 7; line continuation uses only CONT.',
    specQuote: 'The CONC structure was removed in version 7.0; multi-line text uses only CONT.',
    specUrl: `${SPEC_BASE}#CONT`,
  },
  {
    id: 'RT-08',
    area: 'XREF',
    requirement: 'An @ character at the start of an xref or in text is escaped by doubling (@@) so it is unambiguous with the pointer delimiter.',
    specQuote: 'An at sign that would otherwise begin a cross-reference is escaped by doubling it (@@).',
    specUrl: `${SPEC_BASE}#at-sign`,
  },
  {
    id: 'RT-09',
    area: 'FAM',
    requirement: 'INDI with two-level FAMC (adoption/foster) keeps the FAMC order and the chronological CHIL order on FAM.',
    specQuote: 'The FAMC structure points to the family of this person; the order of CHIL structures should reflect the chronological order of the children.',
    specUrl: `${SPEC_BASE}#FAMC`,
  },
  {
    id: 'RT-10',
    area: 'FAM',
    requirement: 'Back-reference FAMS/FAMC must be two-way: every pointer from an INDI has a counterpart in FAM and vice versa.',
    specQuote: 'Cross-reference identifiers must be consistent: every pointer from an INDI to a FAM is matched by a corresponding reference from the FAM back to the INDI.',
    specUrl: `${SPEC_BASE}#cross-reference-identifiers`,
  },
  {
    id: 'RT-11',
    area: 'FAM',
    requirement: 'Spouse relations exported via HUSB/WIFE according to the role in FAM without inferring gender from the SEX value.',
    specQuote: 'HUSB and WIFE indicate a role in the family structure and do not assert the gender of the person.',
    specUrl: `${SPEC_BASE}#HUSB`,
  },
];

export interface ChecklistResultInput {
  id: string;
  passed: boolean;
  note?: string;
}

export interface AreaSummary {
  area: string;
  total: number;
  passed: number;
  failedIds: string[];
}

export interface ChecklistSummary {
  areas: AreaSummary[];
  total: number;
  passedTotal: number;
  allPassed: boolean;
}

// Pure function: per-entry evaluation results come in, per-area summary goes out.
// Never throws; unknown ids are ignored, checklist entries without an
// evaluation result count as failed. Area order follows the first occurrence
// of an entry in RT_CHECKLIST.
export function runChecklist(results: readonly ChecklistResultInput[]): ChecklistSummary {
  const passedById = new Map<string, boolean>();
  for (const result of results) {
    if (typeof result?.id !== 'string') continue;
    passedById.set(result.id, result.passed === true);
  }

  const areaOrder: string[] = [];
  const entriesByArea = new Map<string, ChecklistEntry[]>();
  for (const entry of RT_CHECKLIST) {
    if (!entriesByArea.has(entry.area)) {
      entriesByArea.set(entry.area, []);
      areaOrder.push(entry.area);
    }
    entriesByArea.get(entry.area)!.push(entry);
  }

  let passedTotal = 0;
  const areas: AreaSummary[] = areaOrder.map((area) => {
    const entries = entriesByArea.get(area)!;
    const failedIds: string[] = [];
    let passed = 0;
    for (const entry of entries) {
      if (passedById.get(entry.id) === true) {
        passed += 1;
      } else {
        failedIds.push(entry.id);
      }
    }
    passedTotal += passed;
    return { area, total: entries.length, passed, failedIds };
  });

  return {
    areas,
    total: RT_CHECKLIST.length,
    passedTotal,
    allPassed: passedTotal === RT_CHECKLIST.length,
  };
}
