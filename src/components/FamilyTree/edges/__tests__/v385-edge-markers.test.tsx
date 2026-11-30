/**
 * @vitest-environment jsdom
 *
 * v385 Edge Markers Relation Direction: arrow marker contract on the lineage canvas.
 *
 * Semantics: top-down convention, the arrow points to the child (parent-child);
 * spouses and siblings are lines without arrows. The GEDCOM 7 hub model (FAMC/FAMS)
 * does not define a visual direction; the Gramps precedent makes arrow direction
 * a user option.
 */
import { render } from '@testing-library/react';
import { MarkerType, Position, type EdgeProps } from '@xyflow/react';
import { describe, expect, it } from 'vitest';
import { MarriageEdge } from '../MarriageEdge';
import { ParentChildEdge } from '../ParentChildEdge';
import { SiblingEdge } from '../SiblingEdge';
import { parentChildMarkerEnd } from '../edgeMarkers';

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

describe('v385 edge markers relation direction', () => {
  it('the pure helper parentChildMarkerEnd produces the v385 contract', () => {
    const marker = parentChildMarkerEnd();
    expect(marker.type).toBe(MarkerType.ArrowClosed);
    expect(marker.color).toBeNull();
    expect(marker.width).toBe(18);
    expect(marker.height).toBe(18);
  });

  it('ParentChildEdge with a url(#) markerEnd string renders the marker-end attribute', () => {
    // At React Flow v12 runtime, the EdgeMarker object in the spec is converted by the framework
    // into a url(#markerId) string before it reaches the custom edge component.
    const { container } = render(
      <ParentChildEdge {...baseProps} markerEnd="url(#v385-test-marker)" />,
    );
    const path = container.querySelector('path.react-flow__edge-path');
    expect(path).not.toBeNull();
    const markerAttr = path?.getAttribute('marker-end');
    expect(markerAttr).toBeTruthy();
    expect(markerAttr).toContain('url(#');
  });

  it('ParentChildEdge forwards the markerEnd resolved by React Flow as-is', () => {
    // @xyflow/react v12 contract: EdgeProps.markerEnd is a string. The
    // EdgeMarker object from parentChildMarkerEnd() is resolved by the framework into
    // url(#markerId) BEFORE it reaches the custom edge, so what is tested here
    // is the forwarding of that resolved string without changes.
    const marker = parentChildMarkerEnd();
    expect(marker.type).toBe(MarkerType.ArrowClosed);
    const resolved = 'url(#v385-resolved-marker)';
    const { container } = render(
      <ParentChildEdge {...baseProps} markerEnd={resolved} />,
    );
    const path = container.querySelector('path.react-flow__edge-path');
    expect(path).not.toBeNull();
    expect(path?.getAttribute('marker-end')).toBe(resolved);
  });

  it('MarriageEdge without markerEnd: the path has no marker-end attribute', () => {
    const { container } = render(<MarriageEdge {...baseProps} />);
    const path = container.querySelector('path.react-flow__edge-path');
    expect(path).not.toBeNull();
    expect(path?.getAttribute('marker-end')).toBeNull();
  });

  it('SiblingEdge without markerEnd: the path has no marker-end attribute', () => {
    const { container } = render(<SiblingEdge {...baseProps} />);
    const path = container.querySelector('path.react-flow__edge-path');
    expect(path).not.toBeNull();
    expect(path?.getAttribute('marker-end')).toBeNull();
  });

  it('ParentChildEdge still uses the react-flow__edge-path className (styling regression)', () => {
    const { container } = render(
      <ParentChildEdge {...baseProps} markerEnd="url(#v385-test-marker)" />,
    );
    expect(
      container.querySelector('path.react-flow__edge-path'),
    ).not.toBeNull();
  });
});
