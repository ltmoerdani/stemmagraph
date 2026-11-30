# 2026-09-20 v128-ii-a RESN wiring (gedcom)

Branch: improve/stg-v128-ii-resn-wiring (repo: stemmagraph)

- 45ad74a feat(gedcom): pure RESN export delegation (resn-export.ts + test)
- 4c99b17 feat(gedcom): pure RESN import delegation (resn-import.ts + test)
- 59c2756 fix(gedcom): correct the lowercase shared case in the export test

Incident: the 'lowercase shared' test case initially carried the input 'SHARED'; the pure function
matches 'shared' exactly, so the expected null failed (received PRIVACY).
The first gate was misread as passing because the rc was taken from tail, NOT from vitest.
Correction: the input was changed to 'shared', the gate was rerun without a pipe, result 16/16.

Final verification: vitest 16/16, tsc rc 0, eslint rc 0, 0 em dash. Push OK.
New files: 4 (resn-export.ts/.test.ts, resn-import.ts/.test.ts). resn.ts untouched.
