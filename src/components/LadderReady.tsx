'use client';

// BT-138: "Ladder ready": one line per win a ladder can start from, until it is started or dismissed. The list itself is
// the app's (`readyLadders`, src/lib/ladderReady.ts), so wherever this is shown, acting in one place clears them all.
// BT-238: a dutch's extra win is not dismissed: "No ladder…" asks what to do with it, and the line stays until that is answered.

import { useState } from 'react';
import { MONEY_TEXT } from './moneyStyle';
import { formatMoney } from '@/lib/money';
import { goalDefault } from '@/lib/ladderGoal';
import { seedFrom, type LadderFrom } from '@/lib/ladderStart';
import { winKey } from '@/lib/betSource';
import { twinGroup } from '@/lib/twice';
import { useApp } from './AppProvider';
import { useTwice } from './useTwice';
import { ExtraAnswers } from './ExtraWin';

/** Starts a ladder with what a win paid: the money is in it at once, its first bet comes whenever he adds it (Ladders page). */
export function useStartLadder() {
  const { bets, dutchNotes, ladderWins, saveLadderSeed, appSettings, units } = useApp();
  const twice = useTwice();
  const start = (from: LadderFrom) => saveLadderSeed({ ...seedFrom(from), goalAmount: goalDefault(appSettings.goalUnits, from.prefill.money!, units.unitSizes) });
  return (from: LadderFrom) => {
    // BT-212: won by one of two identical dutches or shots
    const s = from.source;
    const id = s.kind === 'dutch-win' ? s.dutch : s.kind === 'bet-win' && s.of !== 'bet' ? s.id : null;
    const other = id && twinGroup(id, bets, dutchNotes);
    const twin = other ? ladderWins.get(winKey(s.kind === 'dutch-win' ? { ...s, dutch: other } : { ...s, id: other } as typeof s))?.from : undefined;
    const won = bets.filter((b) => (s.kind === 'bet-win' && s.of === 'rollover' ? b.rolloverId : b.dutchId) === id);
    if (!twin) return start(from);
    void twice.each('Start a ladder', won, (own) => start(own === won ? from : twin));
  };
}

export function LadderReady() {
  const { readyLadders: wins, setLadderDismissed, loaded } = useApp();
  const start = useStartLadder();
  const [asking, setAsking] = useState<string | null>(null);
  if (!loaded || !wins.length) return null;
  return (
    <section aria-label="Ladders ready" className="card max-h-40 divide-y divide-zinc-800 overflow-y-auto border-indigo-500/40" data-testid="ladders-ready">
      {wins.map((w) => {
        const money = w.from.prefill.money!;
        const dutch = w.from.source.kind === 'dutch-win';
        return (
          <div key={w.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 text-sm text-zinc-200" data-testid="ladder-ready" data-win={w.key}>
            <span className="min-w-0 [overflow-wrap:anywhere]">
              <span className="font-semibold text-indigo-200">Ladder ready:</span> <b className={MONEY_TEXT[money] || 'text-white'}>{formatMoney(w.amount, money)}</b> from {w.name}
              {money === 'hypothetical' && (
                <span className="ml-1.5 rounded bg-violet-500/15 px-1 text-[10px] font-bold uppercase leading-4 tracking-wide text-violet-300" data-testid="ladder-ready-hypo">
                  Hypothetical
                </span>
              )}
            </span>
            <span className="ml-auto flex shrink-0 items-center gap-2">
              <button type="button" className="rounded border border-indigo-700 px-2 py-0.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-600/30" aria-label={`Start ladder from ${w.name}`} onClick={() => start(w.from)}>
                Start ladder
              </button>
              {dutch ? (
                <button type="button" className="rounded px-1.5 py-0.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-white" title="Bank it, add it to another ladder, or keep it as a plain win" aria-label={`No ladder from ${w.name}`} aria-expanded={asking === w.key} onClick={() => setAsking(asking === w.key ? null : w.key)}>
                  No ladder…
                </button>
              ) : (
                <button type="button" className="rounded px-1.5 py-0.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-white" title="Hide this line; the Start ladder button stays where the win is" aria-label={`Dismiss the ladder from ${w.name}`} onClick={() => setLadderDismissed(w, true)}>
                  Dismiss
                </button>
              )}
            </span>
            {asking === w.key && <ExtraAnswers win={w} onClose={() => setAsking(null)} />}
          </div>
        );
      })}
    </section>
  );
}
