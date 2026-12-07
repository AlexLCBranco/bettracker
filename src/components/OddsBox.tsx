'use client';

// BT-77: a small "Odds" box in the top bar, on every page: type odds in any format and read the decimal odds, the
// tier and (for decimal) the American form as you type. O jumps to it, Esc clears it and leaves. It never changes a
// bet. The readout hangs under the box, so the top bar keeps its height.

import { useEffect, useRef, useState } from 'react';
import { oddsReadout } from '@/lib/oddsReadout';

/** The key that jumps to the box (listed under "?" on the Bets page). */
export const ODDS_KEY = 'o';
const EVENT = 'bettracker:odds-box';
export const focusOddsBox = () => window.dispatchEvent(new Event(EVENT));

export function OddsBox() {
  const [text, setText] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const focus = () => {
      ref.current?.focus();
      ref.current?.select();
    };
    window.addEventListener(EVENT, focus);
    return () => window.removeEventListener(EVENT, focus);
  }, []);
  const readout = oddsReadout(text);
  return (
    <div className="relative shrink-0">
      <input
        ref={ref}
        className="field h-8 w-24 py-0 text-xs"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          e.preventDefault();
          e.stopPropagation();
          setText('');
          ref.current?.blur();
        }}
        placeholder="Odds (O)"
        aria-label="Odds converter"
        title="Odds in any format (-210, 4/9, 1,48): the decimal odds as you type. Several with ; are multiplied. O jumps here, Esc clears"
        autoComplete="off"
        spellCheck={false}
        data-testid="odds-box"
      />
      {readout && (
        <div role="status" className={`absolute left-0 top-full z-40 mt-1 whitespace-nowrap rounded-md border bg-zinc-900 px-2 py-1 text-xs font-semibold tabular-nums shadow-lg ${readout.ok ? 'border-zinc-700 text-zinc-100' : 'border-red-800 text-red-300'}`} data-testid="odds-readout">
          {readout.text}
        </div>
      )}
    </div>
  );
}
