# S-04 Canvas Performance Notes

Date: 2026-10-22
Branch: improve/s04-kinerja

## Background

The v177-ii A/B report (`docs/perf/canvas-ab-report.md`) shows that `onlyRenderVisibleElements` culling
does not meaningfully raise FPS (241 nodes: ~35-40 FPS in both modes; 5000 nodes:
the on-off results chase each other).
The conclusion is that the bottleneck is not viewport culling.

## Findings

`FamilyMemberNode` has been `React.memo` since S-09 with a stable hydration
cache for nodes/edges (memo construction per generation scope). The three edge
components (`MarriageEdge`, `ParentChildEdge`, `SiblingEdge`) are not yet
wrapped in `memo`, so every canvas re-render (drag, zoom, selection)
redraws all the edge SVG paths even though their coordinates do not change.

## Changes

1. The three edge components are wrapped in `React.memo` + `displayName` (the same pattern
   as `FamilyMemberNode`).
2. Contract test `src/components/FamilyTree/edges/edges.memo.test.tsx`:
   all three edges must be memoized, have a displayName, and render their path without crashing.
3. `eslint.config.js`: non-production archives/scratch (`.qa-archive`,
   `.probe-wake`, `.tmp-*`, `tmp*`, `*.log`) go into ignores so the
   lint result only reflects real source code.

## Expectations & Follow-up Metrics

The edge memo benefit is only felt during local interaction (drag one node, edit
one card): the edges are still skipped by React reconciliation. For the next
drag interaction FPS measurement, the v177-ii browser runner can be reused
with a single node drag scenario compared against the pan/zoom scenario.
