# LOCKED CONTRACT: STG v253xxv wave seven: bulik alias key

Contract date: 13 Oct 2026. Author: PM Ardi (first-hand research). Executor: fullstack (Raka). BRANCH ALREADY CREATED AND PUSHED BY PM: improve/stg-v253xxv-bulik from develop tip 3b48bae. PULL first: git fetch origin && git checkout improve/stg-v253xxv-bulik && git pull origin improve/stg-v253xxv-bulik. Self-merge into develop is FORBIDDEN. Touching main or staging is FORBIDDEN.

## SUBSTANCE: 1 new key in src/lib/genealogy/kinship-aliases.ts

bulik: {
  kind: 'parent-sibling',
  depth: 1,
  qualifier: 'jw',
  region: 'Jawa',
  note: see below
}

Insert ALPHABETICALLY between bako and budhe (bak < bul < bud). For the entry pattern see paklik (line 211) and budhe.

note REQUIRED to contain: bulik (Javanese) = an address form or appellation for the mother's or father's younger sister (a junior aunt, the feminine counterpart of paklik); the official KBBI spelling with a dot, bu.lik, is NOT used as the key (budhe pattern from bu.de); etymology a shortening of ibu cilik (little mother); kind parent-sibling depth 1 following the paklik pattern, the feminine partner in the Javanese uncle cluster (pakde paklik pakdhe budhe bulik); TWO SOURCES: official KBBI VI kbbi.kemendikdasmen.go.id/entri/bulik accessed 13 Oct 2026 HTTP 200 (bu.lik n Jw akr with KBBI gloss "kata sapaan atau panggilan kepada adik perempuan ibu atau ayah; ibu cilik" [appellation for the mother's or father's younger sister; lit. little mother], single entry, NO numbered homographs) plus Wiktionary EN revid 91711298 via URL api.php en.wiktionary.org/w/api.php?action=query&prop=revisions&titles=bulik&rvprop=ids|content (Javanese block: noun aunt, parent's younger sister, etymology shortening of ibu cilik, reference R:Horne 1974 p. 98, see also budhe paklik consistent with the cluster); MEANING GUARD: the KBBI gloss ibu cilik is the same etymological meaning, NOT mapped separately; CROSS-LANGUAGE HOMONYM GUARD: the same Wiktionary EN homonyms NOT mapped: Cebuano block (prawn Melicertus latisulcatus and Marsupenaeus japonicus), Hungarian block (noun formation from buli party), Polish block (informal ice hockey face-off); the page id.wiktionary.org/wiki/bulik holds only the Banjar block verb pulang revid 1166238, NOT an Indonesian block and NOT a Javanese block, NOT mapped and recorded honestly; contract reference drafts/kontrak-stg-v253xxv-bulik-2026-10-13.md and the Supervision Log BOARD-stemmagraph 13 Oct 2026.

PM anti-dup verified: resolveAlias('bulik') NULL and NONE in the map before work (temporary probe test, evidence in the Supervision Log 08:2x).

## MANDATORY GUARD (precedent pattern 8ba8b7e and 2642b33)

1. Total key guard: 111 becomes 112. Grep the whole src: toHaveLength(111) and toBe(111) and the literal 111 in genealogy test files. When the contract was written there were 45 occurrences of toHaveLength/toBe(111). ALL MUST be bumped, NO leftover 111 after the edit (except unrelated numbers, verify one context at a time).
2. GUARD_KEYS constant in kinship-aliases-etek-teteh.test.ts: 111 becomes 112.
3. GLOBAL parent-sibling cluster guard: bako.test line 92 toHaveLength(18) becomes 19 (EXACT list: MUST be extended with bulik inserted alphabetically). ipar.test case 4, array of 18 entries without ipar, becomes 19. Also check emang-mang.test case 13, generasi-naik.test case 15 (14 keys in alphabetical order), makcik.test case 12 (cluster of 11 keys): every explicit parent-sibling list MUST be refreshed with bulik. Grep "parent-sibling" in all test files to catch the rest.
4. bank-lemma.test case 13: Javanese parent-sibling cluster of 4 entries (pakde paklik pakdhe budhe) becomes 5 entries (bulik added).
5. kakak test file, siblingDepth1 cluster (30 becomes 32, bang bung): NOT changed, bulik is parent-sibling NOT a sibling. Do not touch.

## NEW TEST FILE: src/lib/genealogy/kinship-aliases-bulik.test.ts

At least 9 cases (kinship-aliases-bang-bung.test.ts pattern): (1) live entry: bulik present in KINSHIP_ALIASES kind parent-sibling depth 1 qualifier jw region Jawa; (2) resolveAlias('bulik') and the variants 'Bulik', ' bulik ' resolve; (3) the bu.lik spelling is NOT made a key, negative guard; (4) the pakde paklik pakdhe budhe cluster stays intact, non-regression of existing values; (5) ceb hu pl homonym guard NONE mapped (bulik still resolves to Jawa); (6) bjn pulang guard NONE affected; (7) total guard 112; (8) alphabetical position between bako and budhe in Object.keys; (9) determinism, two resolves identical.

## DISCIPLINE

- WIP commit at minute 10 at the latest. Push after each file is done. Granular commits following 13bf601/2642b33/f17d0bd.
- Gates before reporting: npx vitest run src/lib/genealogy (full, NO failures), npx tsc --noEmit rc 0, npm run lint 0 error (13 pre-existing warnings allowed), npm run build rc 0, em dash 0 in the whole diff.
- Report: branch name, commit SHA list, gates result summary.
