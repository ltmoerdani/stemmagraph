/* eslint-disable react-refresh/only-export-components */
/**
 * Canvas perf benchmark page host v442 AC2 (test-only, served by vite dev).
 *
 * Realistic dataset from the __perf__/perf-graph-sizes fixture (buildPerfFamily)
 * via query param: ?nodes=2000 and optionally &perfVisibility=on|off for A/B
 * AC4 (override read by visibility.ts, app default behaviour unchanged).
 * The host records the initial load duration (mount until paint settle) in
 * window.__perfLoadMs and flags window.__perfReady for the runner.
 */
import { createRoot } from 'react-dom/client';
import { ReactFlowFamilyTree } from '/src/components/FamilyTree/ReactFlowFamilyTree';
import { buildPerfFamily } from '/src/components/FamilyTree/__perf__/perf-graph-sizes';

const params = new URLSearchParams(window.location.search);
const nodeCount = Number(params.get('nodes') ?? '2000');

const t0 = performance.now();
const { members } = buildPerfFamily(nodeCount);
const mount = document.getElementById('root') as HTMLElement;

const App = () => <ReactFlowFamilyTree members={members} />;

createRoot(mount).render(<App />);

// Initial load: build dataset + mount + layout + first render + a 250ms delay
// covering the component delayed fitView (setTimeout 100ms), then two rAFs
// ensuring paint settle. Raw numbers are recorded, the runner just reads them.
window.setTimeout(() => {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const w = window as unknown as {
        __perfReady?: boolean;
        __perfLoadMs?: number;
        __layoutWorkerActive?: boolean;
      };
      w.__perfLoadMs = performance.now() - t0;
      // v458: probe the compute path; true means the worker is alive, false
      // means main-thread fallback (worker unavailable or failed).
      w.__layoutWorkerActive = layoutService.respondedViaWorker;
      w.__perfReady = true;
    });
  });
}, 250);
