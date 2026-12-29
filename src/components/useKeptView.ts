'use client';

// A view choice (a step of ← →, useView.ts) that this browser also keeps, so a reload starts with it.

import { useEffect, useSyncExternalStore } from 'react';
import { useView, type SetView } from './useView';

const never = () => () => {};

/** `store`: the localStorage key; `read`: what was kept as a valid choice, the starting one for anything else. */
export function useKeptView<T extends string>(name: string, store: string, read: (kept: unknown) => T): [T, SetView<T>] {
  const load = () => {
    try {
      return localStorage.getItem(store);
    } catch {
      return null;
    }
  };
  // undefined while the server's page is taken over: nothing is known yet, so nothing is kept
  const kept = useSyncExternalStore<string | null | undefined>(never, load, () => undefined);
  const [value, set] = useView<T>(name, read(kept));
  const ready = kept !== undefined;
  // the view starts with what was kept, so ← goes back to that and not to what is kept later
  useEffect(() => {
    if (ready) set((v) => v, 'quiet');
  }, [ready, set]);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(store, value);
    } catch {
      // full or blocked: a reload starts with the usual choice
    }
  }, [ready, store, value]);
  return [value, set];
}
