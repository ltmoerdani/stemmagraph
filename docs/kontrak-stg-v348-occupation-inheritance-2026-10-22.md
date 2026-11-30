# CONTRACT V348-STG-OCCUPATION-INHERITANCE PHASE I (2026-10-22, PM Ardi)

Repo: /home/zeroclaw/projects/stemmagraph. Work branch: improve/stg-v348-occupation-inheritance FROM origin/develop 630f963.

## Anchor (first-hand verified)
- webtrees Statistic.php getOccupationInheritance() lines 1240 to 1243: delegates to OccupationInheritanceRepository::occupationInheritance(), SankeyFlowsPayload parent to child (Overview tab, Sankey parent -> child occupation).
- Anchor doc comment: only children whose father OR mother has a recorded occupation are included; the shown-flow count adapts to tree density.
- First-hand feasibility of the origin/develop schema: FamilyMember.profession String? (schema line 121), FamilyRelationship memberId + relatedId + type (lines 156 to 170). Pure module following the v329 parental-age-first-child pattern: the server executor assembles records, the pure module does the transformation.
- Anti-Duplicate Check CLEAN: git grep occupation-inheritance / profession returns NONE in src/lib/stats/, server/index.ts only passes the field through, NONE in GOAL_HISTORY and drafts. top-occupations v333 differs in substance (top-N per individual, not a parent to child flow).

## Deliverable: PURE module src/lib/stats/occupation-inheritance.ts + vitest test

1. Input: computeOccupationInheritance(records), one entry PER CHILD:
   { childId: string, childProfession: string | null, fatherProfession: string | null, motherProfession: string | null }
2. Semantics: one child produces ONE flow for EACH parent with a valid non-empty profession. A child without a valid profession is still DISCARDED (following the anchor: a flow needs two ends). A child without a parent who has a profession does not contribute.
3. Profession label normalisation pattern v333: trim, lowercase, collapse consecutive whitespace into a single space. Profession null, empty string, or whitespace only = not valid.
4. Identical childProfession and parentProfession after normalisation is still VALID (for example farmer to farmer): a like-to-like flow is counted, consistent with Sankey semantics.
5. Output:
   - flows: array { from: string, to: string, count: number } from parent profession to child profession, sorted count DESC then tie from ASC then to ASC;
   - totalFlows: the sum of count across all flows;
   - childrenWithFlow: the number of unique children contributing at least one flow;
   - childrenExcluded: the number of children discarded (without a valid profession OR without a parent with a valid profession).
6. Strict parser with index, prefix 'occupation-inheritance'. MANDATORY to throw an indexed Error (not a silent filter): records not an array; entry not an object; childId not a string; childId empty string; childProfession wrong type (not a string and not null); fatherProfession wrong type; motherProfession wrong type.
7. Duplicate childId across entries is VALID (two entries = two different children with different ids; the same id is treated as independent entries, both counted, consistent with v344 v346 v347).
8. Deterministic: accumulate in a Map then sort (count DESC, from ASC, to ASC). NONE randomness, NONE system clock, NONE I/O on the data path.
9. PURE: FORBIDDEN to import server/, prisma, fetch, fs, path. PURE CORE: NONE commercial code.

## vitest test: at least 15 cases, must cover
- Basic father and mother flow, aggregate count across multiple children.
- Shuffled input order, identical output.
- Sort count DESC with tie on from then to.
- A child without a profession is discarded (childrenExcluded).
- A child with a profession but no parent with a profession is discarded.
- Father only, mother only, both (two flows from one child).
- Profession null, empty string, whitespace only: not valid.
- Normalisation of collapsed whitespace and case folding.
- Like-to-like (farmer to farmer) is still counted.
- Empty input (flows [], totalFlows 0, both counters 0)
- Five forms of indexed throw (records not an array, entry not an object, empty childId, childProfession wrong type, fatherProfession wrong type).
- Duplicate childId counted for both.

## QA Gates (all must be rc 0 / pass)
- npm ci rc 0.
- Dedicated vitest src/lib/stats/occupation-inheritance.test.ts fully passes.
- npm run build rc 0. npx tsc --noEmit rc 0.
- npx eslint on both files rc 0. Em dash 0 across all files.
- Scope EXACTLY 3 files vs 630f963: this contract + module + test. Lockfile NONE changed.

## Mandatory Process
- Work on branch improve/stg-v348-occupation-inheritance (the contract is already committed as the first commit).
- Granular commits, push to the same branch.
- FORBIDDEN to merge into develop/main/staging, FORBIDDEN to merge other branches. The merge is done by PM after QA.
- Final report: repo, changed files, gates output, branch name, commit tip.
