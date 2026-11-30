/**
 * onlyRenderVisibleElements decision (S-09 AC3).
 *
 * The React Flow prop is on by default, but automatically OFF when the number of nodes
 * about to render is below the 500 threshold: for small graphs, viewport
 * culling costs more than it gains. Boundary cases: 499 OFF,
 * 500 ON, 501 ON.
 *
 * v177-ii experiment override: the perfVisibility=on|off query param or the env
 * VITE_PERF_FORCE_VISIBILITY forces the A/B mode without editing code per run.
 * Without either, the default threshold decision is intact (behavior unchanged).
 */
export const ONLY_RENDER_VISIBLE_ELEMENTS_THRESHOLD = 500;

/** Reads the perf override: 'on' | 'off' | undefined (not set). */
const readPerfVisibilityOverride = (): 'on' | 'off' | undefined => {
  // Priority: query param (used by the browser harness), then build env.
  try {
    const fromQuery = new URLSearchParams(window.location.search).get('perfVisibility');
    if (fromQuery === 'on' || fromQuery === 'off') return fromQuery;
  } catch {
    // Environment without window (node test): continue to env.
  }
  // `import.meta.env` only exists when Vite replaces it. A harness that
  // bundles this module with esbuild (scripts/verify-canvas-scale.mjs)
  // has no env at all, and a direct property access there
  // throws a TypeError. The harness still runs the default threshold path,
  // which is indeed its contract behavior.
  const env = (import.meta as ImportMeta & {
    env?: { VITE_PERF_FORCE_VISIBILITY?: string };
  }).env;
  const fromEnv = env?.VITE_PERF_FORCE_VISIBILITY;
  if (fromEnv === 'on' || fromEnv === 'off') return fromEnv;
  return undefined;
};

export const shouldOnlyRenderVisibleElements = (nodeCount: number): boolean => {
  const override = readPerfVisibilityOverride();
  if (override === 'on') return true;
  if (override === 'off') return false;
  return nodeCount >= ONLY_RENDER_VISIBLE_ELEMENTS_THRESHOLD;
};
