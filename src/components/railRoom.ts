'use client';

// The empty strip at the right of a full-width bet table: when there is room for it, and how what stands there holds
// still. The Bets page's day rail (BT-169) and the Ladders page's two columns (BT-241) both use it.

import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';

/** The table's card at its full width (the table stops at 1416px, BT-150, plus the card's padding and border). */
export const TABLE_CARD = 'w-[1434px]';
/** The page's padding 32, the card 1434, a gap 12, the rail 320 or more, a scroll bar up to 17. */
const WIDE = '(min-width: 1815px)';

const watchRoom = (cb: () => void) => {
  const m = window.matchMedia(WIDE);
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
};

/** Whether the window leaves room for the rail. */
export const useRailRoom = () =>
  useSyncExternalStore(
    watchRoom,
    () => window.matchMedia(WIDE).matches,
    () => false,
  );

/**
 * BT-219: the panel's own class (`.rail` in globals.css). It holds still from the first pixel scrolled only because it
 * starts where it sticks, at the page's top: everything else on the page stands in the column at its left, never over it.
 */
export const RAIL = 'rail min-w-0 flex-1 self-start';

/** The panel's ref: back at its top whenever it shows something else (`shows`). */
export function useRailTop(shows: string | null) {
  const box = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (box.current) box.current.scrollTop = 0;
  }, [shows]);
  return box;
}
