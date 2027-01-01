// BT-371: the rule of every pop-up that opens on hover, the same in calendarkit (CK-205), footykit (FK-165) and gauntlet
// (GT-172): it opens once the mouse has rested on the chip that owns it, never from a row's empty space, a name or a
// score; and it stands in free space beside its list, or else clear of the row pointed at and of the rows next to it.

import { useEffect, useMemo, useRef, useState } from 'react';
import { barBottom } from './narrow';

/** How long the mouse rests on a chip before its pop-up opens. The keyboard's focus opens it at once. */
export const REST_MS = 300;

const GAP = 4;

interface Band {
  top: number;
  bottom: number;
}

/** The row of `el` and the rows next to it, from top to bottom; out of any list, `el` itself. */
function rowsAround(el: HTMLElement): { row: Band; rows: Band } {
  const cell = el.closest('[role=gridcell]');
  const row = (cell ?? el.closest('tr, li') ?? el).getBoundingClientRect();
  // a calendar's weeks are one height
  if (cell) return { row, rows: { top: row.top - row.height - GAP, bottom: row.bottom + row.height + GAP } };
  const line = el.closest('tr, li');
  const next = (way: 'previousElementSibling' | 'nextElementSibling') => {
    let at = line?.[way];
    // the thin lines between two blocks of the table are no rows
    while (at && at.getBoundingClientRect().height < 16) at = at[way];
    const r = at?.getBoundingClientRect();
    // nor is a heading that sticks to the top, away from its place
    return r && Math.min(Math.abs(r.bottom - row.top), Math.abs(r.top - row.bottom)) < 32 ? r : row;
  };
  return { row, rows: { top: next('previousElementSibling').top, bottom: next('nextElementSibling').bottom } };
}

/** Where the top of a pop-up of height `h` goes, for a list with no free space beside it: over or under (`first`) the rows, where it fits whole; with no room past the neighbours, past the row itself. */
export function clearTop(el: HTMLElement, h: number, first: 'over' | 'under' = 'under'): number {
  const { row, rows } = rowsAround(el);
  const low = barBottom() + 3;
  const high = window.innerHeight - 4 - h;
  for (const { top, bottom } of [rows, row]) {
    const [over, under] = [top - GAP - h, bottom + GAP];
    const fits = { over: over >= low, under: under <= high };
    if (fits[first]) return first === 'over' ? over : under;
    if (fits.over) return over;
    if (fits.under) return under;
  }
  return Math.max(low, Math.min(row.top - low > window.innerHeight - row.bottom ? row.top - GAP - h : row.bottom + GAP, high));
}

/** What a pop-up shows, or null: `rest` once the mouse has rested on its chip, `now` at once (the keyboard), `off` when it leaves. */
export function useRest<T>() {
  const [shown, setShown] = useState<T | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const acts = useMemo(() => {
    const now = (what: T | null) => {
      clearTimeout(timer.current);
      setShown(() => what);
    };
    return {
      now,
      off: () => now(null),
      rest: (what: T) => {
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setShown(() => what), REST_MS);
      },
    };
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return { shown, ...acts };
}
