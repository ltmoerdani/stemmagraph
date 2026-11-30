# Stemmagraph v169-i: KBBI kinship aliases (phase i pure)

Date: 2026-09-25, around 20:15 WIB
Branch: improve/stg-v169-i-kinship-aliases (base 46d747e == origin/develop)
Repo: /home/zeroclaw/projects/stemmagraph

## Changes (add-only, 2 new files)
1. src/lib/genealogy/kinship-aliases.ts, commit 2aa7363
   - KINSHIP_ALIASES table with 28 lemmas (source notes 390-401, KBBI edition III mirror kbbi.web.id accessed 2026-09-25)
   - resolveAlias with normalization: trim, lowercase, drop U+00B7, collapse spaces
   - aliasKinds() sorted alphabetically
2. src/lib/genealogy/kinship-aliases.test.ts, commit 9848050
   - 23 cases: 1 official alias per kind, sub-entry phrases, middle-dot normalization, qualifiers, the buyut note, 8 negative cases, aliasKinds determinism

## Verification (gates)
- vitest run kinship-aliases.test.ts: 23/23 passing, rc 0
- vitest run src/lib/genealogy: run 1 had 1 flaky fail (partner-unique-relax.test.ts, makeRelaxedDb error, a sign of 40s transform load); run 2 fully green 259/259, within tolerance
- tsc --noEmit: rc 0
- eslint on both files: rc 0
- grep isPremium/paywall/billing/subscription: 0 hits
- em dash character: 0 in both files

## Push
- origin/improve/stg-v169-i-kinship-aliases = 2aa736397ecaad27c96346b069bab96c423885fb (ls-remote matches local)
- No merge into develop, main/staging untouched, no existing file changed

## Status
Done, waiting for a QA assignment from pm.
