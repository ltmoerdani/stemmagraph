# Post-Memo Canvas A/B v456 (Phase 3 of v442)

Date: 14 Nov 2026. Branch: improve/stg-v456-canvas-ab-postmemo (base develop 9f6ccb8 + regression fix f934bb1). Scope: re-run the real browser benchmark after the v446 (phase 1) and v450 (phase 2) memo work, comparing with the 12 Nov pre-memo baseline, plus the runtime regression fix found during the probe.

## Initial Fix: Runtime Regression v450

A manual bench host probe (playwright-core + chromium headless, nodes=100) found the page crashing: ReferenceError: memo is not defined. Root cause: v450 phase 2 wrapped memo() in FamilyTreeControls.tsx and MemberCard.tsx WITHOUT adding the memo import. The v450 vitest gate (node environment, components not mounted in a browser) did not catch it. Fix: import React, { memo } in both files (commit f934bb1, 2 files 2 lines). After the fix, the host is READY in 6 seconds, no console errors.

## Methodology

Runner and host identical to the 12 Nov run: canvas-bench-v442.pwtest.ts, host vite dev port 5201, chromium headless (156.0.8078.4), deterministic buildPerfFamily fixture, 8 seconds per scenario per run, 2 runs, 2000 and 5000 node datasets, rAF sampling (beginFrame CDP not available), 32 ms long task threshold for drops, usedJSHeapSize heap after manual GC as the median of 3 samples. The single difference: HEAD develop now carries the v446+v450 memo (ReactFlowFamilyTree, TreeCanvas) plus the import fix.

## Post-Memo Run Results (official run, 14 Nov 2026, 10:1x WIB)

### Initial Load

| Node | Load ms |
|---|---|
| 2000 | 1981.5 |
| 5000 | 3087.4 |

### rAF Scenarios (2 runs per scenario)

| Scenario | Node | FPS run 1 | FPS run 2 | p95 delta ms | Drop % run 1 | Drop % run 2 | Samples per run |
|---|---|---|---|---|---|---|---|
| hover-drag | 2000 | 44.96 | 46.19 | 50.0-50.1 | 18.6 | 19.5 | 360/370 |
| drag | 2000 | 46.95 | 45.18 | 50.0 | 17.0 | 18.8 | 376/362 |
| zoom | 2000 | 44.62 | 49.69 | 33.4-66.6 | 13.4 | 12.3 | 359/398 |
| hover-drag | 5000 | 47.00 | 48.11 | 50.0 | 18.7 | 16.9 | 380/385 |
| drag | 5000 | 47.73 | 46.21 | 50.0 | 17.0 | 16.8 | 370/382 |
| zoom | 5000 | 44.35 | 46.47 | 50.0-50.1 | 16.5 | 15.9 | 357/372 |

Heap median 31.6 MB for both sizes (identical to pre-memo, indicating memo does not add a significant memory footprint).

## Comparison vs Pre-Memo Baseline (12 Nov, v442 document append 2026-11-12T19:53)

| Scenario | Node | FPS pre-memo (2 runs) | FPS post-memo (2 runs) | Delta FPS | Drop % pre | Drop % post |
|---|---|---|---|---|---|---|
| hover-drag | 2000 | 29.57 / 35.69 | 44.96 / 46.19 | +12.9 average | 31.2 / 28.6 | 18.6 / 19.5 |
| drag | 2000 | 33.49 / 33.46 | 46.95 / 45.18 | +12.6 average | 29.5 / 28.4 | 17.0 / 18.8 |
| zoom | 2000 | 26.33 / 39.46 | 44.62 / 49.69 | +14.3 average | 28.9 / 24.7 | 13.4 / 12.3 |
| hover-drag | 5000 | 28.95 / 32.12 | 47.00 / 48.11 | +17.0 average | 34.5 / 30.0 | 18.7 / 16.9 |
| drag | 5000 | 35.61 / 33.49 | 47.73 / 46.21 | +12.4 average | 27.7 / 29.9 | 17.0 / 16.8 |
| zoom | 5000 | 36.87 / 39.37 | 44.35 / 46.47 | +7.3 average | 25.1 / 24.8 | 16.5 / 15.9 |

## Evaluation vs Vision Pillar 4 (smooth React Flow canvas)

1. All scenarios are now 44-50 FPS, up from 26-40 FPS; the 60 FPS target is not fully reached but frame drop fell drastically from 24-35% to 12-19%.
2. The largest increase is at 5000 node hover-drag (+17 FPS, drop 30-34% to 16-19%): the TreeCanvas + ReactFlowFamilyTree memo effectively cuts re-renders per interaction frame.
3. 2000 node initial load improved (3081 to 1981 ms, across runs on different days; 5000 node comparable at 3417 vs 3087). Note: cross-day load runs are affected by server variation, interaction figures are more stable.
4. Phase 4 ladder recommendation (from the v442 findings): an onlyRenderVisibleElements A/B next, then lightweight custom nodes; the phase 2 memo has already paid off most of the render debt.
5. The v450 runtime regression found reinforces the methodology note: the perf gate is MANDATORY to include a browser smoke mount (this pwtest host is a good fit as a smoke gate, not just node vitest).

## How to Re-run

```sh
cd /home/zeroclaw/projects/stemmagraph
npm run dev &  # vite di 5201
npx playwright test canvas-bench-v442
./node_modules/.bin/tsc -p tests/perf/tsconfig.json --noEmit
```

The pwtest output appends to docs/perf/v442-canvas-bench.md; move the appended block into a new document following this wake pattern.
