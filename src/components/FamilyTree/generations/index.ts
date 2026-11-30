/**
 * Canvas generation logic (S-09): default-on generation limit (AC2) and
 * the onlyRenderVisibleElements decision (AC3). Pure functions, no React.
 */
export {
  DEFAULT_GENERATION_LIMIT,
  DEFAULT_GENERATION_LIMIT_STATE,
  applyGenerationLimit,
  buildChildMap,
  collapseToDefaultLimit,
  countGenerationSpan,
  expandAllGenerations,
  expandBranch,
  findRootGeneration,
  type GenerationLimitResult,
  type GenerationLimitState,
} from './generationLimit';
export { shouldOnlyRenderVisibleElements } from './visibility';
export {
  groupMembersByGeneration,
  hydrateStableByKey,
  type HydrationOutput,
  type HydrationSpec,
  type StableHydrationEntry,
} from './hydration';
