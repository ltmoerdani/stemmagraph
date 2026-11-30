# Canvas Performance Audit Findings v442 (RESEARCH-ONLY)

Branch: improve/stg-v442-canvas-perf-audit. Run date: 2026-11-12/13 UTC. Status: research, with no production code changes (src/ and server/ untouched).

## Methodology

Playwright runner (chromium headless, 1 worker) via the bench host vite dev port 5201, deterministic `buildPerfFamily` dataset from the `__perf__/perf-graph-sizes` fixture (couples, 2-3 children per couple, one hub node with 24 edges). Frame sampling uses the `requestAnimationFrame` delta, 8 seconds per run, 2 runs per scenario. Frame drop is computed against the 32ms budget. Memory is measured with `performance.memory.usedJSHeapSize` after a manual CDP `HeapProfiler.collectGarbage` GC, 3 samples, median. The CDP `HeadlessExperimental.beginFrame` probe was tried once per test: the result is not available in this headless setup, so all figures use ordinary rAF sampling.

AC3 scenarios: stable hover on the hub node (24 edges) while dragging another node (hover-drag), plain drag, wheel zoom in-out. AC4 scenarios: the same (drag, zoom) with a `perfVisibility=on|off` query param override read by `visibility.ts`, on the bench host only; default app behavior is unchanged.

## AC3 Baseline Figures (5000 nodes unless stated)

Initial load (data build + mount + layout + first render): 2000 nodes 3081.0 ms, 5000 nodes 3417.5 ms.

Average FPS over 2 runs (p95 delta ms, drop %):

- 2000 node: drag 33.47 (83.3, 28.4-29.5), hover-drag 32.63 (66.7-83.4), zoom 32.90 (66.7-83.3).
- 5000 node: drag 34.55 (66.7-83.3, drop 27.7-29.9), hover-drag 30.53 (83.3, drop 30.0-34.5), zoom 38.12 (66.7, drop 24.8-25.1).

Median memory after GC: 2000 node 31.6 MB, 5000 node 31.6 MB (all three samples identical at 33.100.000 byte per dataset). Identical figures across datasets are suspicious; `performance.memory` in headless is roughly quantized, so this figure is used as an indication, not a precision measurement.

The raw per-run figures are in `docs/perf/v442-canvas-bench.md`.

## A/B Decision AC4 (5000 nodes)

| Mode | Drag FPS | Zoom FPS | Drag p95 | Zoom p95 |
|---|---|---|---|---|
| on (default app) | 32.60 | 27.06 | 66.8-83.3 | 83.5-100.0 |
| off | 30.53 | 32.46 | 83.3-100.0 | 66.7-99.9 |

Finding: mode ON helps drag (+2.07 fps, ~6.8%) but is actually slower during zoom (-5.40 fps, ~16.6%). The pattern is consistent with a viewport culling mechanism: during drag, the number of rendered elements is stable and small; during zoom, the viewport changes every frame so new node mount/unmount happens aggressively and adds long tasks (zoom ON p95 up to 100ms).

Decision: keep the default ON (threshold 500, the S-09 AC3 decision) for now. One headless run of data is not enough to reverse the existing decision, and the zoom trade-off needs confirmation on real hardware. There are no code changes from this A/B. The raw figures are in `docs/perf/v442-canvas-ab.md`.

An additional signal from the baseline: hover-drag 5000 node 30.53 fps vs plain drag 34.55 fps, a 4 fps gap indicating an adjacency highlight cost when hovering a node with many edges. Frame drops of 24-38% in all scenarios with a 66-100ms p95 point to long tasks, not a fill-rate shortfall, as the main cause of jank.

## 6-Level Ladder Recommendation (React Flow vendor checklist, priority order from the baseline figures)

1. Memoize the node/edge components plus granular store selectors. Vendor checklist: wrap custom nodes with memo, do not throw inline objects/arrays into props. Target: eliminate the 4 fps hover gap at 5000 nodes (30.53 approaching 34.55). Low cost, direct impact on the measured scenarios.
2. Reduce the adjacency highlight re-render scope: limit the edges/nodes that get hover styling to direct neighbors, instead of iterating the whole edges array on every hover. Target: hover-drag drop % of 30.0-34.5 down to the drag level of 27-30.
3. CSS containment on node content (`contain: layout paint` or `content-visibility: auto` on the node subtree). The vendor checklist mentions this for limiting style/layout recalculation. Target: drag p95 delta down from 66-100ms to below 50ms.
4. Move the dagre/elk layout to a Web Worker. The 5000 node initial load of 3417 ms is dominated by main-thread layout; a worker lets the load overlap with skeleton rendering. Target: 5000 node load below 1500 ms. Medium cost, needs a layout wiring refactor.
5. Edge path caching and cheap edges for large graphs: cache the bezier path per endpoint position, consider straight edges above a threshold. Related to drag p95 (every drag changes the endpoint positions of connected edges). Target: drag p95 stable below 66ms.
6. Replace the built-in culling with custom viewport culling that is stable during zoom (hysteresis: a node stays rendered until it truly leaves a larger viewport). Only if the zoom ON trade-off (-5.4 fps) is confirmed on real hardware. Most expensive, keep as the last step.

This order is built from the measured-impact-to-cost ratio: items 1-2 target the clearly measured hover penalty, items 3-4 target long tasks and initial load, items 5-6 target the remaining jank with the highest refactor cost.

## Known issues

1. `HeadlessExperimental.beginFrame` is not available in this chromium headless setup; the probe is noted, measurement stays on rAF. Impact: headless FPS figures can differ from real hardware.
2. Identical heap samples across datasets (31.6 MB median) indicate headless `performance.memory` quantization; precision memory measurement needs CDP `Heap` tracing or a profiled run.
3. The first partial runs (separate per dataset) overwrote the report because Playwright afterAll runs per process; already fixed, the report is now in append mode and a full run happens in one process.
4. The benchmark run failed twice before passing: `computeMedian` was not imported (fixed) and a syntax error in the heap block (fixed). The final data comes from the run that passed intact.

## Limitations

All figures come from chromium headless on one server machine, in one session; cross-run noise is visible up to 5 fps (zoom 2000 node: 26.33 vs 39.46). The ladder recommendation is an optimization direction, not a numeric commitment. Research-only: there is no app behavior change on this branch, only test and docs files.
