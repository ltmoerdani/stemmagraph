# ADR 0011: Genealogy-grade data model

## Status

Proposed (draft S1, 11 September 2026). Approved by Pak for the draft phase (GO 10 Sep 2026 "approve as you see fit", phased execution). Not yet Accepted: cutover waits for a migration rehearsal on the data dump and a separate QA.

## Context

GAP #1 of the Stemmagraph vision: the data model is not genealogy-grade yet. The current state of `prisma/schema.prisma`:

- `FamilyMember.birthDate` and `deathDate` are free-form `String`. There is no way to distinguish "12 Mar 1945", "around 1945", "before 1950", or a date only known by its year. The kekerabatan (kinship) calculator and the GEDCOM export have to guess.
- `gender` is `String @default("male")`. Other values are uncontrolled, `unknown` does not exist, and defaulting to "male" is data bias.
- Place is free text (`birthPlace`, `currentLocation`). There is no Place entity, so places cannot be normalised, shared, or mapped between members born at the same place.
- There is no Source and Citation. Silsilah (genealogy) without sources is only a tidy rumour.
- Multiple partners are only implied through `maritalStatus` and `FamilyRelationship` rows; there is no explicit marriage partnership with a marriage date and place.

As a result four vision features are held back: the full consent flow, marga (clan name) and multi-partnership, a correct kekerabatan (kinship) calculator, and GEDCOM import precision. The T0-T1 vision gates are already 2 of 4; the remaining two are blocked by this data model.

## Decision

Five design decisions (add-only, without deleting or changing existing columns in this phase):

1. **Typed dates.** Every life event date is stored as a composite: `dateKind` (`EXACT | ABOUT | BEFORE | AFTER | RANGE`), `year`/`month`/`day` as `Int?`, `yearEnd`/`monthEnd`/`dayEnd` for RANGE, plus `originalDateString` that stores the source's original wording. Truth rule: the stored precision is never firmer than its source.
2. **Controlled gender.** Enum `MALE | FEMALE | UNKNOWN | OTHER`, without a sided default. Legacy values "male"/"female" are migrated in batches; unknown values become `UNKNOWN`.
3. **Place as an entity.** `Place` with a display name, a normalised name for matching, and an optional place for coordinates. The existing text columns (`birthPlace` etc.) stay as text; the Place entity is referenced from new life events.
4. **Source and Citation.** `Source` is a document source (book, archive, certificate, digital archive URL). `Citation` points to one Source with qualifiers (page, certificate number) and an optional transcription. Life events point to a Citation, not directly to a Source.
5. **Explicit multi-partnership.** Marriage becomes a `LifeEvent` of type `MARRIAGE` linking two members, plus `FamilyRelationship` of type partner stays the backbone of the graph. Divorce (`DIVORCE`) and partnership without marriage (`PARTNER`) become their own event/relation types.

The full schema is in `prisma/schema-genealogy-draft.prisma` (DRAFT, not loaded by the generator; see the file header). The `LifeEvent` model covers `BIRTH | DEATH | MARRIAGE | DIVORCE | PARTNERSHIP | ADOPTION | CENSUS | IMMIGRATION | EMMIGRATION | BURIAL | BAPTISM | OCCUPATION | RESIDENCE | OTHER`.

## GEDCOM 7 Mapping

| GEDCOM 7 | Draft schema target | Notes |
|---|---|---|
| `INDI.SEX` | `PersonDraft.gender` (enum Gender) | `U` and empty become `UNKNOWN` |
| `INDI.BIRT.DATE` | `LifeEvent(BIRTH).date*` | `ABT` to ABOUT, `BEF` to BEFORE, `AFT` to AFTER, `FROM/TO` to RANGE |
| `INDI.DEAT.DATE` | `LifeEvent(DEATH)` | same as above |
| `INDI.CHR`, `INDI.BAPM` | `LifeEvent(BAPTISM)` | |
| `INDI.BURI` | `LifeEvent(BURIAL)` | |
| `INDI.OCCU` | `LifeEvent(OCCUPATION)` | value into `detail` |
| `INDI.RESI` | `LifeEvent(RESIDENCE)` | |
| `FAM.MARR` | `LifeEvent(MARRIAGE)` linking HUSB+WIFE | `DIV` to `DIVORCE` |
| `FAM` without `MARR` (HUSB/WIFE present) | `FamilyRelationship` partner + optional `PARTNERSHIP` | a partnership without a marriage date stays explicit |
| `INDI.FAMC` / `INDI.FAMS` | existing child relations (`FamilyRelationship` child) | unchanged |
| `INDI.BIRT.PLAC` | `LifeEvent.placeId` to `Place` | display name from `PLAC`, normalised for matching |
| `INDI.SOUR` | `Citation` to `Source` | `PAGE` to qualifier, `NOTE`/`DATA.TEXT` to transcription |
| `INDI.NOTE` (without SOUR) | `LifeEvent.notes` / member | free text stays free text |
| Unparsed date | `originalDateString` + `dateKind=ABOUT` | honesty rule: do not invent precision |

## Cutover (v384, final phase contract of GAP 0.6)

Cutover status of by-century aggregation to the LifeEvent source, following the expand-contract pattern (same engine, without a database swap):

1. **Stages.** expand (add-only schema, completed in v380) then backfill (idempotent add-only script, see item 4) then dual-write and dual-read (completed in v380, verified by the event-entity-parity module) then read flip (v383, four by-century routes served from LifeEvent) then contract (drop legacy columns, OUTSIDE v384, gated in item 3).
2. **Switch and rollback.** The read source is selected by the `STATS_READ_SOURCE` env (`entity` | `legacy`, default `entity`) on the server; `legacy` runs the existing legacy compute over records mapped from the same LifeEvent rows. Instant rollback without redeploy: restart with the `legacy` env. Unknown env values fall back to the default.
3. **Flip criteria and retention (owner of the decision: Pak).** A permanent flip (removing the legacy path) only after the parity mismatch is near zero and stable for at least 3 running days (operational observation owned by Pak, evidence from the shadow-read parity harness); the old read path is kept read-only for at least one full backup cycle plus one working week after the flip before contract/drop of the legacy String columns. The ADR status stays Proposed until the migration rehearsal on the data dump passes QA.
4. **Batched resumable backfill.** The backfill planners (backfillPlan.ts for BIRTH/DEATH, backfillFamilyPlan.ts for MARRIAGE/DIVORCE) purely produce idempotent actions: members/events that already exist are skipped (`already-exists`), empty sources are skipped without inventing data (`empty-source`), so the executor script is safe to run again (resume) per source chunk without long transactions that block DDL; the execution rate limit is decided by the executor script in the environment that runs it.
5. **Verification tools.** The shadow-read parity harness (shadow-read-parity.ts) runs legacy compute vs entity compute over the same data and produces a deterministic diff report with a sha256 fingerprint; the fingerprint marks the parity track record per check.

## Phased Migration Strategy

- **Phase 1 (this draft):** a separate draft schema file, zero touches to `schema.prisma`, zero database migrations. Existing code cannot break.
- **Phase 2 (following):** merge add-only into `schema.prisma`, add-only Prisma migrations (new tables + nullable columns), backfill script: parse the text `birthDate`/`deathDate` into `LifeEvent` while keeping `originalDateString`, legacy gender mapped to the enum.
- **Phase 3 (cutover):** only after the rehearsal passes: restore the production dump into a staging database, run the full migration, reconcile row counts (members vs BIRTH/DEATH events) and spot-check 20 random rows, measure duration. Rehearsal findings become prerequisites for the cutover decision (separate decision, to Pak).
- **Rollback:** phases 1 and 2 revert cleanly (new tables/columns are dropped); phase 3 needs a window and a pre-migration backup.

## Consequences

- Genealogical truth becomes expressible: "born around 1945, recorded in certificate no. 88, see archive X".
- The kekerabatan (kinship) calculator and the GEDCOM export stop guessing; GEDCOM 7 import has an honest home for every claim.
- Cost: one new model layer and a backfill that must be tested; that is why phase 3 is gated by a rehearsal, not by trust.
- Main risk: the date parse backfill has the wrong precision. Mitigation: `originalDateString` is never overwritten, the parse may fail to `ABOUT` without losing data.

## Next Steps (outside this draft)

Text date parser (tested pure lib), phase 2 migration, detailed rehearsal plan with the real dump.
