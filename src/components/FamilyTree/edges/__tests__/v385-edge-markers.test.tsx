/**
 * @vitest-environment jsdom
 *
 * v385 Edge Markers Arah Relasi: kontrak marker panah pada canvas silsilah.
 *
 * Semantik: konvensi top-down, panah menunjuk anak (parent-child);
 * pasangan dan sibling garis tanpa panah. Model hub GEDCOM 7 (FAMC/FAMS)
 * tidak mendefinisikan arah visual; preseden Gramps menjadikan arah panah
 * opsi pengguna.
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

describe('v385 edge markers arah relasi', () => {
  it('helper pure parentChildMarkerEnd menghasilkan kontrak v385', () => {
    const marker = parentChildMarkerEnd();
    expect(marker.type).toBe(MarkerType.ArrowClosed);
    expect(marker.color).toBeNull();
    expect(marker.width).toBe(18);
    expect(marker.height).toBe(18);
  });

  it('ParentChildEdge dengan markerEnd string url(#) merender atribut marker-end', () => {
    // Di runtime React Flow v12, objek EdgeMarker di spec dikonversi framework
    // menjadi string url(#markerId) sebelum sampai ke komponen custom edge.
    const { container } = render(
      <ParentChildEdge {...baseProps} markerEnd="url(#v385-test-marker)" />,
    );
    const path = container.querySelector('path.react-flow__edge-path');
    expect(path).not.toBeNull();
    const markerAttr = path?.getAttribute('marker-end');
    expect(markerAttr).toBeTruthy();
    expect(markerAttr).toContain('url(#');
  });

  it('ParentChildEdge meneruskan markerEnd hasil resolusi React Flow apa adanya', () => {
    // Kontrak @xyflow/react v12: EdgeProps.markerEnd bertipe string. Objek
    // EdgeMarker dari parentChildMarkerEnd() diresolusi framework menjadi
    // url(#markerId) SEBELUM sampai ke custom edge, jadi yang diuji di sini
    // adalah penerusan string hasil resolusi itu tanpa perubahan.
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

  it('MarriageEdge tanpa markerEnd: path tidak ber-atribut marker-end', () => {
    const { container } = render(<MarriageEdge {...baseProps} />);
    const path = container.querySelector('path.react-flow__edge-path');
    expect(path).not.toBeNull();
    expect(path?.getAttribute('marker-end')).toBeNull();
  });

  it('SiblingEdge tanpa markerEnd: path tidak ber-atribut marker-end', () => {
    const { container } = render(<SiblingEdge {...baseProps} />);
    const path = container.querySelector('path.react-flow__edge-path');
    expect(path).not.toBeNull();
    expect(path?.getAttribute('marker-end')).toBeNull();
  });

  it('ParentChildEdge tetap memakai className react-flow__edge-path (regresi styling)', () => {
    const { container } = render(
      <ParentChildEdge {...baseProps} markerEnd="url(#v385-test-marker)" />,
    );
    expect(
      container.querySelector('path.react-flow__edge-path'),
    ).not.toBeNull();
  });
});
