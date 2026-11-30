# FamilyTree Canvas Props Audit (GOAL v442, AC1)

Date: 2026-11-13. Code base: develop 491070d. Library: @xyflow/react 12.11.0.
Scope area: src/components/FamilyTree (ReactFlowFamilyTree.tsx, TreeCanvas.tsx, and the custom node/edge derivatives).
Method: static code reading, matched against the official React Flow v12 performance checklist.
Checklist reference: reactflow.dev docs "optimize for performance" (12.x), the points are summarized in section 1.

## 1. Official React Flow v12 Checklist Used as Reference

1. Custom nodes and edges are MANDATORY to wrap in React.memo so dragging, zooming, or selecting one element does not trigger a re-render of all elements.
2. Node/edge data references must be stable (a new object or array prop on every render makes memo useless).
3. nodeTypes and edgeTypes are MANDATORY to have stable identity: defined at module scope or with useMemo; an inline definition in JSX makes all nodes re-render.
4. Handlers passed to ReactFlow or to a node are MANDATORY to be stable: useCallback for functions, useMemo for objects/arrays.
5. When a component reads React Flow internal state (useStore), a narrow selector plus shallow compare is MANDATORY (useShallow or equalityFn); reading the full state object causes mass re-renders.
6. Reading the full nodes state in the state-owning component (useNodesState) makes that component re-render every drag frame; avoid depending on the nodes array for purposes that do not need per-frame data.
7. Large graphs: enable onlyRenderVisibleElements; node rendering is paginated; only elements in the viewport are mounted.

## 2. Findings per File

### ReactFlowFamilyTree.tsx (React Flow container, main path)

Already compliant:
- nodeTypes and edgeTypes at module scope (lines 51-59), stable identity.
- FamilyMemberNode memo; all three custom edges memo.
- Node/edge references stable through the hydrateStableByKey hydration cache (S-09 AC4): old nodes are reused when the sources do not change, so node memo is effective.
- Main handlers stable: handleExpandBranch, handleCollapseGenerations, handleExpandAllGenerations, buildMemberNode, handleNodesChange, onConnect, handleLayoutChange, handleAutoLayout, handleFitView (useCallback).
- ariaLabelConfig uses useMemo.
- shouldOnlyRenderVisibleElements active with threshold 500 plus a perf override (S-09 AC3).

Violations:
- P-01 (medium): the revealMemberId effect depends on the full `nodes` array (lines 421-442). useNodesState replaces the array every drag frame, so the effect runs every frame; its body is visibleMembers.some O(n) plus nodes.find O(n). Suggestion: get the node via getNodes() from useReactFlow inside the callback, and remove nodes from the dependencies.
- P-02 (low): proOptions is an inline object literal in JSX (lines 517-519), a new reference every render. Suggestion: a module-scope constant.
- P-03 (low): getSnapGrid(layoutDirection) is called twice in JSX (lines 511-512); if it returns an object literal, that is a new reference every render. Suggestion: memo once per layoutDirection.
- P-04 (low): inline handlers on Panel: onGridTypeChange (lines 579-581), onClose and onSave on MemberEditModal (lines 645-651). Panel is small, low impact, still covered by checklist point 4.
- P-05 (medium): MiniMap, ExportControls, ImportControls, FamilyTreeControls are not wrapped in memo; the Inner component re-renders every drag frame (the useNodesState owner), so every panel re-renders per frame. Suggestion: React.memo the control components, since their props are stable or can be made stable.
- P-06 (low): MiniMap nodeColor is inline (lines 560-564), a new function every render. Suggestion: hoist to module scope.

### nodes/FamilyMemberNode.tsx

Already compliant: React.memo with displayName; stable data reference from the hydration cache; internal handlers only for local JSX.

Notes:
- N-01 (low, informational): useTranslation is called in every node; a 5,000 node graph means 5,000 i18n subscriptions. The official checklist does not forbid it; noted as a memory risk on large graphs.
- N-02 (low): no custom memo comparator. The default shallow compare is enough because the data is stable; a hiddenDescendantCount change must indeed trigger a render.

### edges/MarriageEdge.tsx, ParentChildEdge.tsx, SiblingEdge.tsx

Already compliant: all three are React.memo plus displayName (S-04 phase i). No violations. Path string construction per render is cheap and unavoidable.

### TreeCanvas.tsx (classic DOM path, not React Flow)

Violations:
- T-01 (high): full useFamilyStore() destructuring without a selector (line 61). A total re-render whenever any store slice changes. Suggestion: micro selectors per field plus useShallow.
- T-02 (high): setPanOffset and the other pan/zoom state live in the component that owns the card list; every mousemove during pan triggers a re-render of all cards, connections, and labels. Suggestion: move the transform into a ref (direct style manipulation) or separate the pan component from the card list.
- T-03 (medium): calculateCanvasDimensions and calculateMemberPositions are wrapped in useCallback but called directly on every render (lines 113, 172); the result is not memoized. Suggestion: useMemo.
- T-04 (medium): filteredMembers filters inline without useMemo (lines 420-425), a new array every render, passed to FamilyTreeConnections and the card map.
- T-05 (medium): the event listener setup effect depends on callbacks whose identity changes whenever panOffset changes (handleWheel and handleMouseDown depend on panOffset, lines 276-314); removeEventListener and addEventListener run every pan frame. Suggestion: keep the pan state in a ref instead of in the callback dependencies.
- T-06 (low): MemberCard and EditableMemberCard receive a position object that is a fresh calculation each render; without memo on both cards there is no re-render barrier.

### MemberCard.tsx and EditableMemberCard.tsx

- M-01 (high): neither has React.memo.
- M-02 (high): full useFamilyStore() when only selectedMember is needed (MemberCard line 20); EditableMemberCard needs selectedMember plus editMode. Every card re-renders when any slice changes.
- M-03 (low): internal handlers without useCallback; small impact since they are not passed to a memoized child, still noted for checklist completeness.

### FamilyTreeConnections.tsx

- C-01 (medium): no memo; props members (new array) and positions (new object) on every TreeCanvas render; the 569 lines of line computation are re-run every pan frame. Suggestion: memo plus memoized path computation, or move to SVG with a transform ref.

### ReactFlowTreeView.tsx

- R-01 (medium): handleMemberUpdate, handleMemberAdd, handleMemberDelete without useCallback; passed to ReactFlowFamilyTree which is not memoized, so a store re-render triggers a full Inner render. Suggestion: useCallback for all three.
- R-02 (medium): full useFamilyStore() destructuring (members, updateMember, deleteMember); subscribes to the whole store.

### NewFamilyTreeCanvas.tsx

- NF-01 (low): full useFamilyStore() only for members.length (line 20). Suggestion: a count selector.

## 3. Priority Recap

| ID | File | Checklist category | Priority |
|---|---|---|---|
| T-01, M-02 | TreeCanvas, MemberCard, EditableMemberCard | selector without shallow (point 5) | high |
| T-02 | TreeCanvas | re-render per pan frame (point 6) | high |
| M-01 | MemberCard, EditableMemberCard | missing React.memo (point 1) | high |
| P-01 | ReactFlowFamilyTree | full state.nodes read (point 6) | medium |
| P-05 | ReactFlowFamilyTree | control panels without memo (point 1) | medium |
| R-01, R-02 | ReactFlowTreeView | handlers without useCallback, full selectors (points 4, 5) | medium |
| T-03, T-04 | TreeCanvas | array/object props without useMemo (point 4) | medium |
| C-01 | FamilyTreeConnections | missing memo plus new props every render (points 1, 2) | medium |
| P-02, P-03, P-04, P-06, N-01, N-02, M-03, T-05, T-06, NF-01 | various | details in section 2 | low |

Scope note: the React Flow path (ReactFlowFamilyTree plus the custom nodes/edges) already meets the core of checklist points 1 to 3 and 7; the weaknesses are concentrated in the TreeCanvas path (classic DOM) and in the reveal effect in the container. The benchmark figures in the v442 findings document are the basis for prioritizing the fixes on the 6-level ladder (AC5).
