'use client';

// BT-236: a row taken off a form that is still open comes back with Ctrl+Z, or the "Undo" shown for a few seconds. The
// form's own: nothing is saved yet, so the app's undo history (src/lib/undo.ts) knows nothing of it.

import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { isUndoKey } from '@/lib/undo';

const SHOWN_MS = 6000;
const isTextBox = (t: EventTarget | null) => t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && !['checkbox', 'radio', 'button'].includes(t.type));

export interface Removed<T> {
  /** How many can still come back. */
  count: number;
  /** A row was taken off: what it was, and where it stood. */
  keep(at: number, row: T): void;
  /** The form is on something else now: nothing comes back. */
  clear(): void;
  line: ReactNode;
}

/** `what`: "Leg"; `putBack`: puts the row in again; `on`: false while the form does not show these rows. */
export function useRemoved<T>(what: string, putBack: (at: number, row: T) => void, on = true): Removed<T> {
  const [gone, setGone] = useState<{ at: number; row: T }[]>([]);
  const [shown, setShown] = useState(false);
  const undo = () => {
    const last = gone.at(-1);
    if (!last) return;
    setGone(gone.slice(0, -1));
    setShown(false);
    putBack(last.at, last.row);
  };
  const onUndo = useEffectEvent(undo);
  const live = on && gone.length > 0;
  useEffect(() => {
    if (!live) return;
    const onKey = (e: KeyboardEvent) => {
      if (!isUndoKey(e) || e.defaultPrevented) return;
      if (!isTextBox(e.target)) {
        e.preventDefault();
        onUndo();
        return;
      }
      // in a text box the browser undoes the typing first, right after this event; only with none left the row comes back
      let typing = false;
      const heard = () => void (typing = true);
      document.addEventListener('input', heard, true);
      setTimeout(() => {
        document.removeEventListener('input', heard, true);
        if (!typing) onUndo();
      }, 0);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [live]);
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => setShown(false), SHOWN_MS);
    return () => clearTimeout(t);
  }, [shown, gone]);
  return {
    count: gone.length,
    keep: (at, row) => {
      setGone([...gone, { at, row }]);
      setShown(true);
    },
    clear: () => {
      setGone([]);
      setShown(false);
    },
    line: shown && live && (
      <span role="status" className="text-xs text-zinc-300" data-testid="row-removed">
        {what} removed ·{' '}
        <button type="button" className="font-semibold text-indigo-200 hover:underline" title="Puts it back as it was (Ctrl+Z)" onClick={undo}>
          Undo
        </button>
      </span>
    ),
  };
}
