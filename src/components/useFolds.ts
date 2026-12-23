'use client';

// BT-168: which rows of the bet table are folded. A click is a step of ← → (BT-163), and the last state is kept in this
// browser, so a reload shows the rows as they were left.

import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { flipFold, hideAll, isUnfolded, NO_FOLDS, readFolds, type Folds } from '@/lib/folds';
import { useView } from './useView';

const STORE = 'bettracker.folds';
const never = () => () => {};
const load = () => {
  try {
    return localStorage.getItem(STORE);
  } catch {
    return null;
  }
};

const listeners = new Set<() => void>();

/** BT-174: "Hide legs" as the Bets page will start with it, for the Settings page: the same kept box, nothing of its own. */
export function useHideLegs(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => readFolds(load()).hide,
    () => false,
  );
  return [
    on,
    (v) => {
      localStorage.setItem(STORE, JSON.stringify(hideAll(readFolds(load()), v)));
      listeners.forEach((l) => l());
    },
  ];
}

export interface FoldControl {
  isOpen(key: string, starts: boolean): boolean;
  toggle(key: string): void;
}

/** `useHide`: the page has the "Hide legs" box; elsewhere only the rows' own arrows count. */
export function useFolds(useHide: boolean): FoldControl & { hide: boolean; setHide(on: boolean): void } {
  // undefined while the server's page is taken over: nothing is known yet, so nothing is kept
  const kept = useSyncExternalStore<string | null | undefined>(never, load, () => undefined);
  const start = useMemo(() => (kept ? readFolds(kept) : NO_FOLDS), [kept]);
  const [folds, setFolds] = useView<Folds>('folds', start);
  const ready = kept !== undefined;
  // the view starts with what was kept, so ← goes back to that and not to what is kept later
  useEffect(() => {
    if (ready) setFolds((f) => f, 'quiet');
  }, [ready, setFolds]);
  useEffect(() => {
    if (!ready || folds === start) return;
    try {
      localStorage.setItem(STORE, JSON.stringify(folds));
    } catch {
      // full or blocked: a reload starts with every row as usual
    }
  }, [ready, folds, start]);
  return {
    hide: folds.hide,
    setHide: (on) => setFolds((f) => hideAll(f, on)),
    isOpen: (key, starts) => isUnfolded(folds, key, starts, useHide),
    toggle: (key) => setFolds((f) => flipFold(f, key, useHide)),
  };
}
