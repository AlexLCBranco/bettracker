'use client';

// BT-339: "Are you sure?" before a save, with what is there already. Esc, or a click outside, is Cancel.
import { useEffect, useRef } from 'react';
import { stackWarnings } from '@/lib/stacked';
import type { Bet, BetInput } from '@/lib/types';
import { useApp } from './AppProvider';

/**
 * Asked before these are saved when one is a no brainer on another number of what an open one is on, or takes a pick to four
 * bets (BT-363); true: go on. `without`: bets
 * that go with the save (an original deleted); `was`: the bet it is an edit of: what was so before the edit is not asked again. `times`: how many bets the save makes of each.
 */
export function useSure() {
  const { bets, nba, sameNames, names, askSure } = useApp();
  return async (inputs: (BetInput & { id?: string })[], { without = [], was, times = 1 }: { without?: string[]; was?: Bet; times?: number } = {}): Promise<boolean> => {
    const twin = was?.pair && bets.filter((b) => b.pair?.id === was.pair!.id).map((b) => b.id);
    const not = new Set([...without, ...(was ? [was.id] : []), ...(twin ?? [])]);
    const said = (of: typeof inputs) => stackWarnings(of.filter((b) => b.result === 'pending'), bets, nba.teams, sameNames, names, not, twin && twin.length > 1 ? 2 : times);
    const before = new Set(was ? said([was]) : []);
    const lines = said(inputs).filter((l) => !before.has(l));
    return !lines.length || askSure(lines);
  };
}

export function SureWindow() {
  const { sureAsk: ask } = useApp();
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!ask) return;
    const back = document.activeElement as HTMLElement | null;
    first.current?.focus();
    const on = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      ask.answer(false);
    };
    window.addEventListener('keydown', on, true);
    return () => {
      window.removeEventListener('keydown', on, true);
      back?.focus?.();
    };
  }, [ask]);
  if (!ask) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/70 p-4 pt-40" onMouseDown={(e) => e.target === e.currentTarget && ask.answer(false)}>
      <div role="alertdialog" aria-modal="true" aria-label="Are you sure?" className="card w-full max-w-md space-y-3 p-5" data-testid="sure">
        <h2 className="text-base font-semibold text-zinc-100">Are you sure?</h2>
        {ask.lines.map((l) => (
          <p key={l} className="text-sm text-zinc-300 [overflow-wrap:anywhere]" data-testid="sure-line">
            {l}
          </p>
        ))}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={() => ask.answer(true)}>
            Save it
          </button>
          {/* the focus is here: an Enter too many saves nothing */}
          <button ref={first} type="button" className="btn" onClick={() => ask.answer(false)}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
