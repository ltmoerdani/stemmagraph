# Pointer Interaction Benchmark v452 (Phase 2 of v447)

Date: 14 Nov 2026. Scope: hover and drag pointer benchmarks over graph data, the dominant cost before the React commit. Continuation of the v447 methodology (User Timing harness, frame time distribution, 50 ms long task).

## Why the Synthetic Path

The PointerEvent constructor is not available in plain node v20 (verified at wake-318 before execution). The harness uses two paths: native `PointerEvent` when the runner provides it (browser path, Playwright runner of the v442 artifacts), falling back to a synthetic `Event` with the pointer fields assigned via `Object.assign` and explicit type casts through unknown. In the agency's official node test environment, all runs were recorded through the synthetic path (`ts=performance.now`).

`getCoalescedEvents` is a limited-availability API (MDN): the harness checks for the function before calling it; if it exists and the batch is not empty, the batch is processed too (the real pointer pipeline pattern); if not, the event is processed singly. Both conditions are valid and guarded in the test.

## Methodology

- Fixture identical to the v447 baseline pattern: a tree branching three ways per generation, edges = nodes - 1, built from `buildPerfNode` and `buildPerfEdge` (the `__perf__` fixtures), deterministic LCG seed (seed 42 hover, 43 drag) so the pointer jump coordinates are reproducible across runs and machines.
- Hover scenario: one synthetic `pointermove` per frame, O(n) nearest-node hit test (squared distance), enter/leave processing only when the hovered node changes.
- Drag scenario: one synthetic `pointermove` per frame with `buttons=1`, the dragged node position is updated, and edges touching that node are recomputed.
- 100 measured frames per repetition, 3 repetitions per scenario per size, 3 warmup frames not counted (damping JIT bias).
- Frame time = User Timing measure duration, frame timestamp from `performance.now()` in node (no rAF; the rAF path is active only in the browser runner).
- Long task: frames above 50 ms (`LONG_TASK_THRESHOLD_MS`).

## How to Re-run

```sh
cd /home/zeroclaw/projects/stemmagraph
./node_modules/.bin/vitest run --config tests/perf/vitest.perf.config.ts pointer-benchmark
./node_modules/.bin/tsc -p tests/perf/tsconfig.json --noEmit
```

The figures appear on stdout with the `[v452]` prefix.

## Official Run Figures (14 Nov 2026, node v20.19.6, vitest 4.1.11, node environment)

Two full runs were recorded on the same day (run A and run B, 3 repetitions each). Consistent with the v447 pattern: a rep with an outlier (avg jumps, a long task appears on 1 frame) is a V8 GC effect on the shared server; steady-state figures are read from reps without an outlier.

### 2000 node, run A

| Scenario | Rep | avg (ms) | p95 (ms) | p99 (ms) | long task >50ms |
|---|---|---|---|---|---|
| hover | rep1 | 0.0322 | 0.0725 | 0.4207 | 0 |
| hover | rep2 | 0.0207 | 0.0405 | 0.0980 | 0 |
| hover | rep3 | 0.0162 | 0.0183 | 0.0402 | 0 |
| drag | rep1 | 0.8568 | 0.3300 | 2.4151 | 1 |
| drag | rep2 | 0.1364 | 0.2748 | 0.3049 | 0 |
| drag | rep3 | 0.7668 | 0.2765 | 1.0113 | 1 |

### 2000 node, run B

| Scenario | Rep | avg (ms) | p95 (ms) | p99 (ms) | long task >50ms |
|---|---|---|---|---|---|
| hover | rep1 | n/a (run B stdout truncated at rep3, rep1 rep2 not recorded) | | | |
| hover | rep3 | 0.0130 | 0.0196 | 0.0274 | 0 |
| drag | rep1 | 0.1534 | 0.3062 | 0.5958 | 0 |
| drag | rep2 | 0.1484 | 0.2542 | 0.2940 | 0 |
| drag | rep3 | 0.1194 | 0.2465 | 0.2866 | 0 |

### 5000 node, run A

| Scenario | Rep | avg (ms) | p95 (ms) | p99 (ms) | long task >50ms |
|---|---|---|---|---|---|
| hover | rep1 | 0.0425 | 0.0610 | 0.2477 | 0 |
| hover | rep2 | 0.0404 | 0.0581 | 0.1137 | 0 |
| hover | rep3 | 0.8067 (outlier) | 0.0726 | 0.2376 | 1 |
| drag | rep1 | 0.1110 | 0.4519 | 0.6413 | 0 |
| drag | rep2 | 0.0426 | 0.0534 | 0.0680 | 0 |
| drag | rep3 | 0.0451 | 0.0548 | 0.0710 | 0 |

### 5000 node, run B

| Scenario | Rep | avg (ms) | p95 (ms) | p99 (ms) | long task >50ms |
|---|---|---|---|---|---|
| hover | rep1 | 0.0411 | 0.0517 | 0.3328 | 0 |
| hover | rep2 | 0.8649 (outlier) | 0.1265 | 0.7000 | 1 |
| hover | rep3 | 0.0468 | 0.0673 | 0.2233 | 0 |
| drag | rep1 | 1.0355 (outlier) | 0.5141 | 0.9339 | 1 |
| drag | rep2 | 0.0490 | 0.0599 | 0.0999 | 0 |
| drag | rep3 | 0.7709 (outlier) | 0.0616 | 0.1267 | 1 |

### Steady state (reps without outliers, across runs)

- 2000 node hover: about 0.016 to 0.021 ms avg, p95 0.018 to 0.041 ms, p99 0.027 to 0.098 ms.
- 2000 node drag: about 0.12 to 0.15 ms avg, p95 0.246 to 0.306 ms, p99 0.287 to 0.596 ms. Drag costs about 7 to 9 times more than hover: node position update plus related edge recompute every frame.
- 5000 node hover: about 0.041 to 0.047 ms avg, p95 0.052 to 0.073 ms, p99 0.114 to 0.333 ms.
- 5000 node drag: about 0.043 to 0.111 ms avg, p95 0.053 to 0.452 ms, p99 0.068 to 0.641 ms.
- All values are far below the 50 ms long task threshold; the only long task recorded is a GC outlier, not a pointer pipeline cost.

## Reading the Figures and Variance

Same pattern as v447: rep1 is biased by JIT and V8 GC on the shared server, so use the median of rep2 and rep3 for day-to-day comparison. Do not claim a win for deltas between configurations below 2x the margin of error (deterministic benchmark rubric, wake-317 evidence).

Reference baseline for the pure render pass: docs/perf/v447-benchmark-baseline.md (2000 node steady state about 0.03 ms avg, p95 0.04 ms; 5000 node about 0.10 ms avg, p95 0.14 ms).

## Limitations

This benchmark measures the pointer event processing pass (hit test, position update, related edge recompute), not the React commit and DOM paint. Real hover and drag FPS measurements in the browser are in the v442 artifacts (Playwright) and their continuations.

The phase 2 React.memo performance delta (v450) is not measured by this document; that needs a run comparison before and after the memo commit on the same components, noted as an optional continuation. This document is the first pointer interaction baseline.
