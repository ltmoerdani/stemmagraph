/**
 * v385 Edge Markers Relation Direction: pure helper that builds marker objects.
 *
 * Direction semantics (documented in the ReactFlowFamilyTree builder spec):
 * top-down convention, the arrow points to the child; spouses and siblings are deliberately
 * without arrows. The GEDCOM 7 hub model (FAMC/FAMS) does not define a visual
 * direction; the Gramps precedent makes arrow direction a user option.
 */
import { MarkerType, type EdgeMarker } from '@xyflow/react';

/**
 * Arrow marker for the parent-child edge.
 *
 * color: null so the marker follows the --xy-edge-stroke theme variable
 * (safe against dark colorMode). Size 18x18 with the default markerUnits
 * strokeWidth; if stroke-width is later differentiated per relation or changes
 * when selected, move to userSpaceOnUse.
 *
 * @returns an EdgeMarker object per the v385 contract
 */
export function parentChildMarkerEnd(): EdgeMarker {
  return {
    type: MarkerType.ArrowClosed,
    color: null,
    width: 18,
    height: 18,
  };
}
