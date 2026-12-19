import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useToast } from '../../components/ui/Toast.jsx';

const STORAGE_KEY = 'cb_preview_saved_dish_ids';

function loadInitialIds() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const SavedContext = createContext(null);

export function SavedProvider({ children }) {
  const [savedIds, setSavedIds] = useState(loadInitialIds);
  const { showToast } = useToast();

  const toggleSaved = useCallback(
    (dish) => {
      if (!dish?.id) return;
      setSavedIds((prev) => {
        const exists = prev.includes(dish.id);
        const next = exists ? prev.filter((id) => id !== dish.id) : [...prev, dish.id];
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors in preview mode.
        }
        showToast({
          tone: exists ? 'info' : 'success',
          message: exists
            ? `Removed ${dish.name} from saved dishes.`
            : `Saved ${dish.name} for preview.`,
        });
        return next;
      });
    },
    [showToast]
  );

  const isSaved = useCallback((dishId) => savedIds.includes(dishId), [savedIds]);

  const value = useMemo(
    () => ({
      savedIds,
      isSaved,
      toggleSaved,
    }),
    [savedIds, isSaved, toggleSaved]
  );

  return <SavedContext.Provider value={value}>{children}</SavedContext.Provider>;
}

export function useSaved() {
  const ctx = useContext(SavedContext);
  if (!ctx) {
    throw new Error('useSaved must be used inside SavedProvider');
  }
  return ctx;
}
