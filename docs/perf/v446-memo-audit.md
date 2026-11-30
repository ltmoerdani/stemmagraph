# Canvas and Edge Memoization Audit (Task v446 STG Canvas Memo Phase 1)

Date: 2026-11-13. Based on the v442 audit findings (docs/perf/v442-canvas-props-audit.md).

## 1. List of Custom Node/Edge Components and ReactFlow Props

- FamilyMemberNode: custom node (`familyMember`), receives `data` ({ member, onEdit, onDelete, onAddChild, onAddSpouse, hiddenDescendantCount, onExpandBranch }) and the `selected` prop from React Flow.
- MarriageEdge: custom edge (`marriage`), receives EdgeProps ({ id, sourceX, sourceY, targetX, targetY, style, markerEnd, data }).
- ParentChildEdge: custom edge (`parentChild`), receives EdgeProps.
- SiblingEdge: custom edge (`sibling`), receives EdgeProps.

## 2. Memo Status Before (v442 Findings P-01..P-06, T-01/T-02/T-05/T-06)

- P-01 (medium): the revealMemberId effect depends on the full nodes array (ReactFlowFamilyTree), the effect runs every drag frame.
- P-02 (low): proOptions is an inline object literal in JSX, a new reference every render.
- P-03 (low): getSnapGrid(layoutDirection) is called twice in JSX, a new object every render.
- P-04 (low): inline handlers on Panel (onGridTypeChange, onClose/onSave MemberEditModal).
- P-05 (medium): MiniMap, ExportControls, ImportControls, FamilyTreeControls are not yet wrapped in memo.
- P-06 (low): MiniMap nodeColor is inline, a new function every render.
- T-01 (high): TreeCanvas full useFamilyStore() destructuring without a selector.
- T-02 (high): pan/zoom state in the component that owns the card list, re-render on every mousemove.
- T-05 (medium): the event listener effect depends on callbacks whose identity changes whenever panOffset changes.
- T-06 (low): MemberCard and EditableMemberCard receive a new position object every render, without memo.

Node/edge component status: FamilyMemberNode has been memoized since S-09; MarriageEdge, ParentChildEdge, SiblingEdge have been memoized since S-04.

## 3. What Changed (v446)

1. ReactFlowFamilyTree.tsx: proOptions hoisted to a module-scope constant (P-02); snapGrid/snapToGrid memoized once per layoutDirection (P-03); inline Panel handlers moved to useCallback (P-04); MiniMap nodeColor hoisted to module scope (P-06); the revealMemberId effect no longer depends on the full nodes array, the node is read via getNodes() from useReactFlow (P-01).
2. TreeCanvas.tsx: granular zustand selector per field with useShallow (T-01); the canvasDimensions and memberPositions calculations wrapped in useMemo (related T-02/T-03); filteredMembers wrapped in useMemo (related T-04).
3. MemberCard.tsx and EditableMemberCard.tsx: wrapped in React.memo (M-01/T-06) and granular selectors selectedMember/editMode/setSelectedMember (M-02).
4. New structural guard test: src/components/FamilyTree/__tests__/memo-guard-v446.test.ts, scans the source via fs and asserts the memo/useCallback patterns and the FORBIDDEN full nodes filter in the component render body.

Behavior is unchanged: drag, select, expand/collapse via hidden stay the same (AC6). The custom nodes and edges are unchanged because they were already memoized.
