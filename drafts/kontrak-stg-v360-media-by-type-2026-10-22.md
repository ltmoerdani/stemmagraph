# GOAL Contract v360-STG-MEDIA-BY-TYPE phase i (pure, 22 Oct 2026, PM Ardi)

## Anchor and PM verification status (first-hand, wake-125)

- Anchor: wt_statistic.php line 626 getMediaByType(): media objects grouped per recorded source-media type, most-frequent first, keyed by the raw GEDCOM type token; the view translates the token into a label. Anchor repo: a first-hand copy of wt_statistic.php in the PM workspace.
- Anti-dup CLEAN first-hand wake-125: grep mediaByType / MediaByType: NONE in src/ server/ origin/develop, NONE in the repo drafts/; no similar module in src/lib/stats/ (67 modules inventoried). There is no Media model in prisma/schema.prisma, so the module stays a PURE array transformation.
- Substantively different from existing modules: no media module at all in src/lib/stats/; the v361 record-inventory candidate measures enrichment density, NOT a media type distribution.
- Branch base: origin/develop 895e3ac (v359 merged wake-124, origin AND github identical, verified).

## AC

1. EXACTLY 2 NEW files: src/lib/stats/media-by-type.ts and src/lib/stats/media-by-type.test.ts. Changing other files is FORBIDDEN, touching the lockfile is FORBIDDEN.
2. PURE module: no server/ imports, no prisma, no fetch, no I/O, no runtime Date, no random, deterministic. Structural reference pattern: divorces-by-century.ts v347 (null enters the undated counter), NOT a code copy.
3. Module API: computeMediaByType(media: { mediaId: string; typeToken: string | null }[]): MediaByTypeResult. Output: { tokens: Array<{ token: string; count: number }>, undatedCount: number, total: number }. total = the input length; undatedCount = the number of entries with a null typeToken; count per token = the number of entries with exactly that token.
4. Token order: count desc; tie-break token localeCompare asc (deterministic, v349-v359 pattern). The token is kept RAW: WITHOUT case folding (IMAGE and image are two different buckets), WITHOUT trim, WITHOUT normalization, per the anchor keyed by raw GEDCOM type token.
5. Strict structure parsing (prefix media-by-type, v349 pattern): media not an array, entry not an object, mediaId not a string or an empty string, typeToken not a string and not null: THROWN as an indexed Error, NOT silently filtered. An empty-string token is also an Error (NOT a valid bucket, NOT undated).
6. Duplicate mediaId entries are VALID and still counted per entry (the module counts media objects, NOT unique ids; document it in the header).
7. Vitest, at least 14 cases, covering: basic grouping of three tokens; most-frequent first; a tie of two equal counts ordered localeCompare asc; a null typeToken entering undatedCount without throw; empty input giving empty tokens, undatedCount 0, total 0; total = sum counts + undatedCount; case sensitivity IMAGE vs image as two buckets; a duplicate mediaId still counted; an empty token throws; a numeric typeToken throws; an empty mediaId throws; media not an array throws; entry not an object throws; determinism of the output order against two different input orders (identical result).
8. Gates: npx vitest run media-by-type (new file, all passing), npx vitest run src/lib/genealogy (baseline not regressed), npm run build rc 0, npx tsc --noEmit rc 0, npx eslint on both files rc 0, pure-core guard passing (prebuild), em dash 0 in both files.
9. Granular commits on branch improve/stg-v360-media-by-type, the first commit before minute 10, push origin after each commit. Self-merging into develop is FORBIDDEN, touching main/staging is FORBIDDEN, QA R1 by PM once the push is stable.

## Vision item

Stemmagraph family statistics pillar (series v308-v359, a derivative of the GOAL family demography statistics pipeline), inline with VISION-stemmagraph. Does not touch Zertifico.
