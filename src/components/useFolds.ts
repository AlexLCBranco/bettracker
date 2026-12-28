'use client';

// BT-168: which rows of the bet table are folded. A click is a step of ← → (BT-163), and the last state is kept in this
// browser, so a reload shows the rows as they were left.

import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { flipFold, hideAll, isHidden, isUnfolded, NO_FOLDS, openTo, readFolds, type FoldBox, type Folds } from '@/lib/folds';
import type { Bet } from '@/lib/types';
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

/** `always`: a row the page's box leaves as it is (a ladder: the box folds its rungs, BT-200). */
export interface FoldControl {
  isOpen(key: string, starts: boolean, always?: boolean): boolean;
  toggle(key: string, always?: boolean): void;
}

/** `box`: the page's box ("Hide legs", the Ladders page's "Hide splits"); with none only the rows' own arrows count. */
export function useFolds(box: FoldBox): FoldControl & { hide: boolean; setHide(on: boolean): void; /** BT-269: opens what hides a ladder's bet; part of the link's own step of ← →. */ reveal(chain: Bet[], betId: string): void } {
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
  const reveal = useCallback((chain: Bet[], betId: string) => setFolds((f) => openTo(f, chain, betId, box), 'quiet'), [setFolds, box]);
  return {
    reveal,
    hide: isHidden(folds, box),
    setHide: (on) => setFolds((f) => hideAll(f, on, box)),
    isOpen: (key, starts, always) => isUnfolded(folds, key, starts, !always && box),
    toggle: (key, always) => setFolds((f) => flipFold(f, key, !always && box)),
  };
}
