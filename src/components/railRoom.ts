'use client';

// The empty strip at the right of a full-width bet table: when there is room for it, and how tall what stands there may
// be. The Bets page's day rail (BT-169) and the Ladders page's column (BT-213) both use it.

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

/** The ref of what stands there: keeps it as tall as what is left of the window under its top, above the version in the corner. */
export function useRailHeight() {
  const box = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const el = box.current;
      if (el) el.style.maxHeight = `${Math.max(160, window.innerHeight - Math.max(64, el.getBoundingClientRect().top) - 28)}px`;
    };
    fit();
    window.addEventListener('scroll', fit, { passive: true });
    window.addEventListener('resize', fit);
    return () => {
      window.removeEventListener('scroll', fit);
      window.removeEventListener('resize', fit);
    };
  });
  return box;
}
