/**
 * Layout engine module (S-09 AC1).
 *
 * React components call the layout through the LayoutEngine interface from here;
 * dagre details and the tier computation are hidden inside the module.
 */
export type {
  LayoutDirection,
  LayoutEngine,
  LayoutEngineMeta,
  LayoutEngineOptions,
  LayoutResult,
  LayoutSnapGrid,
} from './types';
export { DagreTierEngine, dagreTierEngine, getSnapGrid } from './dagreTierEngine';
export {
  calculateTierLayout,
  constrainNodeMovement,
  type TierLayout,
} from './tierLayout';
export {
  computeLayoutAsync,
  type AsyncLayoutResult,
} from './layoutApply';
export { layoutService } from './layoutService';
