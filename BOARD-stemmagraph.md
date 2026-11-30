# BOARD - Stemmagraph

## Execution Items
| ID | Item | Source | Status | Branch | QA Round | QA | Evaluation vs GOAL |
|---|---|---|---|---|---|---|---|
| S-01 | Dismantle the SaaS construction (isPremium, paywall, /upgrade, Upgrade/*) | Vision / S-01 | Complete | improve/s01-saas-dismantle | 1 | Pass | Verified by PM 26 Nov: no commercial trace in src/+server/, no Upgrade dir, no /upgrade route on origin/develop |
| S-02 | Anti-commercial CI guard | Vision / S-02 | Complete | develop | 1 | Pass | Verified by PM 26 Nov: .github/workflows/pure-core.yml + scripts/guard-pure-core.mjs active on origin/develop |
| S-03 | pure-core ADR | Vision / S-03 | Complete | develop | 1 | Pass | Verified by PM 26 Nov: ADR 0016 commit d98fcac + docs/decisions/0016-pure-core-architecture.md on origin/develop |
| v466 | ASSO apply wiring (closes the v418 applyAdapter TODO, association round-trip) | PM derivation of VISION gap 2 / Sena wake-347 evidence | In Progress | improve/stg-v466-asso-apply-wiring | 0 | - | Redispatched 26 Nov 11:0x (the first session died before execution, no branch on origin; develop is already 3204cd5, the github mirror was resynced); fullstack in flight |

## Research Requests
| ID | Topic | Status | Notes |
|---|---|---|---|
| R-01 | GEDCOM 7 + GEDZIP and living-person consent/privacy | Complete | Absorbed into the v417-v418 import pipeline, Sena evidence notes |
| R-02 | Official GEDCOM 7 ASSO/ROLE enumset (15 values) + the ASSO structure on gedcom.io | Complete | Sena 26 Nov: gedcom.io/terms/v7 ASSO, ROLE, enumset-ROLE (accessed 26 Nov 2026); extra AC2 v466 test cases: ASSO @VOID@ + PHRASE round-trip, an ASSO subordinate to an event stays on the same event |

## Supervision Log
- 2026-11-21 15:15:11: AI supervision cycle started, agent and board verification in parallel across three projects.
- 2026-11-26 08:45: Supervision cycle: the S-01/S-02/S-03 verdicts are Complete first-hand on origin/develop (fa3178a); BOARD corrected from a stale status. R-01 closed Complete.
- 2026-11-26 09:05: An independent goal derived from VISION gap 2: v466 ASSO apply wiring (the v418 applyAdapter TODO does not write the associations Json column, import apply discards ASSO, the round-trip leaks). Fullstack dispatch on branch improve/stg-v466-asso-apply-wiring from develop fa3178a. Supporting evidence: the GEDCOM 7.0.18 ASSO/ROLE spec (Sena wake-347).
- 2026-11-26 09:10: The Telegram channel to Pak misbehaved in this session (send_message_to_peer failed on the target parameter twice, escalate_to_human failed with an empty chat_id). Recorded; work continues autonomously per the mandate, without standby.
- 2026-11-26 11:0x wake-348: First-hand verification: the first v466 dispatch session died without a trace (no branch locally + on origin). The github mirror develop was synced manually via a fullstack redispatch (fa3178a -> 3204cd5, verified). v466 redispatch synced to fullstack: AC clarified first-hand (applyImportPlan already forwards associations at lines 94-95, the cast pattern in prisma.adapter.ts line 269, the Json? column at line 158; scope exactly applyAdapter.ts + test). Fullstack in flight, polling origin.
- 2026-11-26 11:0x: Sena research landed (R-02): the ROLE enumset with 15 values from gedcom.io first-hand; three extra test cases from the official spec examples for AC2 v466 (ASSO @VOID@ + PHRASE, an ASSO on an event stays on the same event, ASSO + ROLE enum in both directions). To be verified in QA R1 v466.
- 2026-11-27 08:5x WIB wake-358: v467 media unit redispatch (GEDZIP media round-trip) synced to fullstack on the existing origin branch improve/stg-v467-gedzip-media-roundtrip (tip f2c26ba WIP harness from 0c3934c): first merge origin/develop (tip 35939a9d holding unit A OBJE gate) into the branch, then the media round-trip AC: export the zip entry with the media name exactly matching the payload without percent-escaping, media uncompressed, guard OBJE without FILE and FILE without FORM before the zip is built, a gedcom.ged collision renamed, import validation of a missing entry gives a measurable error, a round-trip test with a byte-identical hash, full gates. AC basis: Sena wake358b evidence on the Chapter 4 GEDZIP spec + the FILE/OBJE terms (PM salvage from the delegate transcript into the PM notes). STG slot 1 of 1, fullstack in flight. In this session the Telegram channel had no send tool available (the 09:10 down pattern), autonomous work continues. main and staging untouched, em dash 0.

## v467 unit B1 (new row derived at wake-359)

| ID | Item | Source | Status | Branch | QA Round | QA | Evaluation vs GOAL |

| ID | Item | Source | Status | Branch | QA Round | QA | Evaluation vs GOAL |
|---|---|---|---|---|---|---|---|
| v467-B1 | GEDZIP media round-trip harness (test-only): packageGedzip then importGedzip byte-identical + scanObjeGate valid/reject | PM derivation at wake-359 from v467 after unit A OBJE gate (small-scope pattern + a fresh branch proven) | complete | develop (merged f7e56d3, origin+github in sync) | 1 | passed (PM) | PM QA first-hand wake-359: targeted vitest 6 pass, gedcom directory regression 78 files green on the confirmation run (the 2 failures of the first run were verified as resource-contention flakiness: passing in isolation 17/17, passing on develop, and green on the second full run), tsc 0, targeted eslint exit 0, em dash 0, pure-core guard clean, no impl touched, lockfile unchanged. The executor corrected the anchor correctly: ExportGedzipInput needs the full application input, the test calls packageGedzip directly (the same internal path as exportGedzip), scanObjeGate returns an error array with stable codes. Mechanical improver executor, one round, 448860a (second redispatch; the first qa attempt died without a trace after 22 minutes, fullstack landed nothing this morning). No-ff merge f7e56d3 into origin + github develop synced, branch deleted locally + on origin. |

- [2026-11-27 10:0x-11:2x] Wake-359 PM: the first two fullstack sessions (ZRT + STG) died without a trace and without touching the repo (reflog shows no activity since dispatch, the zai degraded pattern this morning). A different substantive path: redispatch using the full-dictation pattern + a WIP contract at minute 5 + a fresh branch to an emergency executor (qa landed for ZRT, qa died for STG, the mechanical improver landed for STG). Two units merged in one wake: ZRT v438-B1 (48bc463) and STG v467-B1 (f7e56d3, origin+github in sync). The Telegram channel had no tool this session (continuing since 24 Nov), canonical reporting via BOARD + GOAL + STATE. Em dash 0.
