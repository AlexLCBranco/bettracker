'use client';

// BT-56: the period switch and its remembered choice, one for the Bets page and Analytics (BT-63).

import { useSyncExternalStore } from 'react';
import { views, type How } from '@/lib/viewHistory';
import { DEFAULT_PERIOD, isPeriod, PERIOD_LABEL, PERIOD_TITLE, PERIODS, type Period } from '@/lib/period';

const KEY = 'bettracker:period';
const listeners = new Set<() => void>();
const read = (): Period => {
  const v = localStorage.getItem(KEY);
  return isPeriod(v) ? v : DEFAULT_PERIOD;
};

views.share('period', {
  read,
  write: (v) => {
    localStorage.setItem(KEY, v as Period);
    listeners.forEach((l) => l());
  },
});

/** BT-163: a change is a step of ← →; `quiet` when the caller opens another page with it. */
export function usePeriod(): [Period, (p: Period, how?: How) => void] {
  const p = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => DEFAULT_PERIOD,
  );
  return [p, (v, how = 'step') => views.setShared('period', v, how)];
}

/** Today / 7d / 30d / Month / All; "Custom" lights up (not clickable) while typed From / To dates are in use. */
export function PeriodSwitch({ value, onChange }: { value: Period | 'custom'; onChange(p: Period): void }) {
  return (
    <div role="radiogroup" aria-label="Period" className="inline-flex h-fit rounded-md border border-zinc-700 p-0.5 text-xs" data-testid="period-switch">
      {PERIODS.map((p) => (
        <button
          key={p}
          role="radio"
          aria-checked={value === p}
          title={PERIOD_TITLE[p]}
          className={`rounded px-2.5 py-1 ${value === p ? 'bg-zinc-700 font-semibold text-white' : 'text-zinc-400 hover:text-white'}`}
          onClick={() => onChange(p)}
        >
          {PERIOD_LABEL[p]}
        </button>
      ))}
      {value === 'custom' && (
        <span role="radio" aria-checked className="rounded bg-zinc-700 px-2.5 py-1 font-semibold text-white" title="Your From / To dates">
          {PERIOD_LABEL.custom}
        </span>
      )}
    </div>
  );
}

/** BT-174: "Show total swing" starts on (Settings); ticking it on the Bets page is still not remembered. */
export const SWING_START = 'bettracker:swing-start';

/** BT-68: a remembered on / off switch (localStorage), off by default. */
const flagListeners = new Set<() => void>();
export function useStoredFlag(key: string): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(
    (cb) => {
      flagListeners.add(cb);
      return () => flagListeners.delete(cb);
    },
    () => localStorage.getItem(key) === '1',
    () => false,
  );
  return [
    on,
    (v) => {
      localStorage.setItem(key, v ? '1' : '0');
      flagListeners.forEach((l) => l());
    },
  ];
}
