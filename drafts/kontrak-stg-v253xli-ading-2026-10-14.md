# Contract stg-v253xli: kinship alias key `ading`

Date: 14 Oct 2026. Status: LOCKED by PM, dual-source verified, sources unchanged.

## Item

Key `ading` is added to the main `KINSHIP_ALIASES` map in `src/lib/genealogy/kinship-aliases.ts`.

- kind `sibling`, depth 1
- NO qualifier, NO region
- register "cak" ONLY recorded in the note (pattern of the akak entry, line 179)
- inserted into the sibling cluster next to akak, internal map alphabetical order: ading before akak
- base meaning: ading = adik (younger sibling), same-generation sibling relation, NOT parent-child

## Sources (dual, verified)

1. KBBI III mirror kbbi.web.id/ading, HTTP 200, accessed 14 Oct 2026: "ading n cak adik", single lemma, NO numbered homographs, NO regional labels.
2. Wiktionary ID revid 1292120 via api.php: Indonesian block "n cak adik", reference R:KBBI Daring, rfv flag recorded honestly.

## Guard test (dedicated test file `kinship-aliases-ading.test.ts`, min 9 cases)

a. Cross-language Wiktionary homonyms NOT mapped: bjn Banjar block (adik, adinda), ilo Ilocano, bve Bima, bkr Bakumpai, pse Ogan (adik plus the adeng/adieng variants).
b. `adeng` and `adieng`: NOT keys.
c. Base meaning: sibling depth 1, NOT parent-child.
d. Non-diffusion: `adik` stays NOT a key while `ading` is the key (bungsu pattern).
e. Misleading substring in the kalimbubu note (line 628): NOT a duplicate key.
f. `adinda`: NOT a new separate key from this item; the existing entry (hor, hormat) is untouched.

## Guard global

At tip 04d7a80 the existing test files pin the literal 128 (toHaveLenght and toBe, example kinship-aliases-ucu.test.ts lines 77-78). Every one of those guard literals rises from 128 to 129, consistent across toHaveLength and toBe. Historic revid literals (1286612, 1471283) and historic comments are left untouched.

## Gates

npx vitest run on the ading test file; npx tsc --noEmit; npx eslint on the touched files; npm run build (pure-core guard prebuild). Em dash 0 in every touched file. Branch: improve/stg-v253xli-ading from develop 04d7a80.
