import { useDashboardStore } from '../../store/dashboardStore';
import { useFamilyStore } from '../../store/familyStore';
import { serializeAndStore } from './familyStoreAdapter';

const AUTOSAVE_DEBOUNCE_MS = 1500;

/**
 * v109: offline autosave subscription for the family tree.
 *
 * Every state change that passes the guard (not currently loading and
 * currentFamilyTreeId filled) is scheduled for saving to IndexedDB through a
 * 1500ms debounce with a single timer; a new change resets the debounce
 * window. The tree name is taken from dashboardStore based on
 * treeId.
 *
 * Returns an unsubscribe function that clears the pending timer and
 * detaches the listener.
 */
export function subscribeAutoSave(): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const unsubscribe = useFamilyStore.subscribe((state) => {
    clearTimer();

    if (state.isLoading || !state.currentFamilyTreeId) {
      return;
    }

    const treeId = state.currentFamilyTreeId;
    const members = state.members;
    const relationships = state.relationships;

    timer = setTimeout(() => {
      timer = null;
      const treeName =
        useDashboardStore.getState().familyTrees.find((t) => t.id === treeId)?.name ?? '';
      void serializeAndStore(treeId, treeName, members, relationships);
    }, AUTOSAVE_DEBOUNCE_MS);
  });

  return () => {
    clearTimer();
    unsubscribe();
  };
}
