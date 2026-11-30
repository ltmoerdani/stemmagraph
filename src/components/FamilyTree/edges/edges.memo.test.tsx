/**
 * @vitest-environment jsdom
 *
 * S-04 canvas performance pillar: memoization contract for the canvas components.
 *
 * Background: the v177-ii A/B report (docs/perf/canvas-ab-report.md) proves that
 * the onlyRenderVisibleElements culling does not raise FPS; the render cost
 * actually comes from edge re-renders while a node is dragged. FamilyMemberNode
 * has been memoized since S-09; the three edge components must follow so that
 * dragging one node does not re-render every bracket/line in the canvas.
 */
import { render } from '@testing-library/react';
import { Position, type EdgeProps } from '@xyflow/react';
import { describe, expect, it } from 'vitest';
import { MarriageEdge } from './MarriageEdge';
import { ParentChildEdge } from './ParentChildEdge';
import { SiblingEdge } from './SiblingEdge';

const baseProps: EdgeProps = {
  id: 'edge-test',
  source: 'a',
  target: 'b',
  sourceX: 10,
  sourceY: 20,
  targetX: 110,
  targetY: 120,
  sourcePosition: Position.Bottom,
  targetPosition: Position.Top,
};

describe('S-04 canvas component memoization', () => {
  it('all three edge components are wrapped in React.memo', () => {
    expect(Object.getOwnPropertyNames(MarriageEdge)).toContain('$$typeof');
    expect(Object.getOwnPropertyNames(ParentChildEdge)).toContain('$$typeof');
    expect(Object.getOwnPropertyNames(SiblingEdge)).toContain('$$typeof');
  });

  it('all three edge components have a displayName', () => {
    expect(MarriageEdge.displayName).toBe('MarriageEdge');
    expect(ParentChildEdge.displayName).toBe('ParentChildEdge');
    expect(SiblingEdge.displayName).toBe('SiblingEdge');
  });

  it('basic MarriageEdge render without crashing', () => {
    const { container } = render(<MarriageEdge {...baseProps} />);
    expect(container.querySelector('path')).not.toBeNull();
  });

  it('basic ParentChildEdge render without crashing', () => {
    const { container } = render(<ParentChildEdge {...baseProps} />);
    expect(container.querySelector('path')).not.toBeNull();
  });

  it('basic SiblingEdge render without crashing', () => {
    const { container } = render(<SiblingEdge {...baseProps} />);
    expect(container.querySelector('path')).not.toBeNull();
  });
});
