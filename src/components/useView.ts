'use client';

// BT-163: like useState, for what a page shows: ← → and the browser's back bring it back (src/lib/viewHistory.ts).

import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { views, type How } from '@/lib/viewHistory';

export type SetView<T> = (v: T | ((was: T) => T), how?: How) => void;

/** `name` is the page's own; the value must be plain JSON. A change is a step unless told otherwise. */
export function useView<T>(name: string, initial: T): [T, SetView<T>] {
  const path = usePathname();
  const got = useSyncExternalStore(
    useCallback((cb: () => void) => views.subscribe(path, cb), [path]),
    () => views.read(path, name),
    () => undefined,
  );
  const first = useRef(initial);
  useEffect(() => {
    first.current = initial;
  });
  const set = useCallback<SetView<T>>((v, how = 'step') => views.set(path, name, first.current, v, how), [path, name]);
  return [got === undefined ? initial : (got as T), set];
}

/** What ← → can do now: "back", "forward", both or neither. */
export function usePageArrows() {
  const can = useSyncExternalStore(
    subscribeArrows,
    () => `${views.can(-1) ? 'b' : ''}${views.can(1) ? 'f' : ''}`,
    () => '',
  );
  return { back: can.includes('b'), forward: can.includes('f'), travel: views.travel };
}
const subscribeArrows = (cb: () => void) => views.subscribe(null, cb);
