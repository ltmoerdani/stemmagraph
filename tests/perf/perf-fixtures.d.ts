/**
 * Ambient type stub for the tests/perf TS self-check (test-only).
 *
 * The perf TS program deliberately does NOT pull in src/ (hundreds of
 * pre-existing type errors outside this baseline scope, which must not be touched).
 * The @ alias is disabled in the perf tsconfig.json so vitest runtime imports
 * still point at the real fixture through the alias in
 * vitest.perf.config.ts, while tsc uses the stub below.
 */
declare module '@/components/FamilyTree/__perf__/perf-graph-fixtures' {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  export const buildPerfNode: (
    id: string,
    generation: number,
    parentIds?: string[]
  ) => any;
  export const buildPerfEdge: (id: string, source: string, target: string) => any;
}
