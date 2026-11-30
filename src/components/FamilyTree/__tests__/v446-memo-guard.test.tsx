/**
 * @vitest-environment jsdom
 *
 * GOAL v446 phase 1 AC5: memoization guard test for the canvas (PM salvage).
 * Blueprint: notes/riset-wake307-evidence-v446-guard-test-2026-11-13.md
 * (react.dev memo Object.is, useCallback stability, xyflow testing).
 *
 * Three guard groups:
 * 1. Structural: 10 components are wrapped in React.memo (8 phase 1 v446 +
 *    ReactFlowFamilyTree + TreeCanvas phase 2 v450). Fails if memo is removed.
 * 2. Behavior: a memo component skips re-render when props are identical (Object.is).
 * 3. Callback stability: useCallback handlers keep a stable reference across renders.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { memo, useCallback, type JSX } from 'react';
import { render, cleanup } from '@testing-library/react';

const DIR = join(__dirname, '..');

const MEMOIZED_FILES = [
  'EditableMemberCard.tsx',
  'FamilyTreeConnections.tsx',
  'MemberCard.tsx',
  'NewFamilyTreeCanvas.tsx',
  'ReactFlowTreeView.tsx',
  'controls/ExportControls.tsx',
  'controls/FamilyTreeControls.tsx',
  'controls/ImportControls.tsx',
  'ReactFlowFamilyTree.tsx',
  'TreeCanvas.tsx',
];

// Phase 2 v450 note: ReactFlowFamilyTree.tsx and TreeCanvas.tsx are already in the
// guard list (10 files total). Wrapping both in memo finished in phase 2, the structural
// test will fail if the memo is removed again.

afterEach(cleanup);

// 1. Structural guard: memo must exist in every phase 1 file
for (const file of MEMOIZED_FILES) {
  it(`structural: ${file} is wrapped in memo()`, () => {
    const code = readFileSync(join(DIR, file), 'utf8');
    expect(code).toMatch(/memo\s*\(/);
  });
}

// 2. Behavior guard: the Object.is contract from react.dev memo
const renderSpy = vi.fn();

const GuardNode = memo(function GuardNode({ label }: { label: string }) {
  renderSpy();
  return <div>{label}</div>;
});

// 3. Callback stability guard via a probe component (handler recorded on every render)
function CallbackProbe({ onRender }: { onRender: (h: () => void) => void }): JSX.Element | null {
  const handler = useCallback(() => {
    /* stable, empty deps */
  }, []);
  onRender(handler);
  return null;
}

describe('v446 memo guard', () => {
  it('behavior: memo skips re-render for identical props, re-renders when a prop changes', () => {
    renderSpy.mockClear();
    const { rerender } = render(<GuardNode label="a" />);
    rerender(<GuardNode label="a" />);
    expect(renderSpy).toHaveBeenCalledTimes(1);
    rerender(<GuardNode label="b" />);
    expect(renderSpy).toHaveBeenCalledTimes(2);
  });

  it('callback: useCallback reference stays stable across renders (constant dep)', () => {
    const refs: Array<() => void> = [];
    const { rerender } = render(<CallbackProbe onRender={(h) => refs.push(h)} />);
    rerender(<CallbackProbe onRender={(h) => refs.push(h)} />);
    expect(refs.length).toBe(2);
    expect(Object.is(refs[0], refs[1])).toBe(true);
  });
});
