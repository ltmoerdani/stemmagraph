# QA Worklog: STG v447 benchmark baseline

- Date: 14 Nov 2026, around 06:07 to 06:25 UTC+7
- Project: Stemmagraph, branch improve/stg-v447-benchmark-baseline (base develop 6bd33f8)
- QA round: 1, a research-only task (harness + baseline, NOT an audit)
- Verdict: DONE, every gate green
- Gates: tsc root exit 0; tsc perf self-check exit 0; eslint on the 4 work files reports NO errors; vitest tests/perf 4/4 pass; em dash 0 in every file and commit
- Steady-state baseline result (median of rep2 rep3, 100 frames): 2000 nodes avg 0.031 to 0.033 ms, p95 0.043 to 0.046 ms, p99 0.052 to 0.067 ms, long task 0. 5000 nodes avg 0.093 to 0.106 ms, p95 0.141 to 0.147 ms, p99 0.159 to 0.166 ms, long task 0. Heap n/a (node v20 without the heap API; the null path is guarded).
- Note: rep1 is always slower (new-process JIT bias), sporadic GC p99 outliers on the shared server. Methodology: 3 warmup frames, 3 repetitions x 100 frames. Details in docs/perf/v447-benchmark-baseline.md.
- Commits: 040dc29 (harness + config), 639a2a4 (benchmark + guard), b2dc009 (docs). All pushed to that origin branch.
- File: tests/perf/render-harness.ts, tests/perf/benchmark-baseline.test.ts, tests/perf/vitest.perf.config.ts, tests/perf/tsconfig.json, tests/perf/perf-fixtures.d.ts, docs/perf/v447-benchmark-baseline.md
- Did not touch src/, server/, package.json, lockfile. develop was checked out again afterwards.
