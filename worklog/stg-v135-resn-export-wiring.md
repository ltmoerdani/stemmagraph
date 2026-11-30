# STG v135: RESN export wiring (improve/stg-v135-resn-export-wiring)

Date: 2026-09-21, around 10:25 WIB

## Work done
- Base: ee9e1c2 (identical to develop), reset to the existing origin branch.
- src/lib/gedcom/exportGedcom70.ts: optional memberResn field in
  ExportGedcom70Input (famcStat pattern), import resolveExportResn, the RESN block
  in the INDI loop replaced: recordResn from the existing living-private PRIVACY path
  (full+living+private gate intact), eventResn from memberResn, event precedence
  over record via resolveExportResn. CONFIDENTIAL: without a RESN tag
  at all. NONE: writes nothing (byte-identity).
- src/lib/gedcom/exportGedcom70.resn-wiring.test.ts: new, 9 cases
  (t1 byte-identity, t2 CONFIDENTIAL, t3 PRIVACY, t4 LOCKED, t5 precedence,
  t6 old behaviour, t7 multi-value comma + array, t8 exportGedzip,
  t9 unknown id).

## Commits
- ab00c4e feat(gedcom): wire memberResn into exportGedcom70 via resolveExportResn v135
- Push origin improve/stg-v135-resn-export-wiring: succeeded

## Verification (all green)
- vitest exportGedcom70.resn-wiring.test.ts: 9/9 pass
- vitest exportGedcom70.test.ts: 18/18 pass
- vitest rt-testfiles.validation.test.ts: 9/9 pass (byte-exact)
- npx tsc --noEmit: exit 0
- eslint on the 2 affected files: exit 0
- grep em dash in the diff ee9e1c2..HEAD: 0
