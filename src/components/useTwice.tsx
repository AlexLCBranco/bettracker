'use client';

// BT-212: what is done to two identical bets drawn as one row. An edit reaches both by itself (`update`); what moves a bet
// on (bank, the next leg, a ladder, a cash-out, a delete) asks "Both or one?" here first.
import { useEffect, useRef } from 'react';
import { twinRow, twinsOf } from '@/lib/twice';
import type { Bet } from '@/lib/types';
import { useApp } from './AppProvider';

type Run = (bets: Bet[]) => unknown;

export function useTwice() {
  const { bets: all, dutchNotes, askBoth, update, undoGroup } = useApp();
  const twins = (bets: Bet[]) => twinRow(bets, all, dutchNotes);
  /** The two are not one row any more, whatever happens to them next. */
  const apart = (bets: Bet[]) => Promise.all([...(twinsOf(bets[0], all, dutchNotes)?.keys() ?? [])].map((id) => update(id, { pair: null }, {}).catch(() => undefined)));
  return {
    twins,
    apart,
    /** Null = cancelled; `twins` = do it to them too. Bets by themselves are never asked about. */
    async ask(title: string, bets: Bet[]): Promise<{ twins: Bet[] | null; one: boolean } | null> {
      const two = twins(bets);
      if (!two) return { twins: null, one: false };
      const answer = await askBoth(title);
      return answer && { twins: answer === 'both' ? two : null, one: answer === 'one' };
    },
    /** Does it to these bets, and to their twins or to these alone, as he answers: one undo step. */
    async each(title: string, bets: Bet[], run: Run): Promise<void> {
      if (!twins(bets)) return void (await run(bets));
      const to = await this.ask(title, bets);
      if (!to) return;
      await undoGroup(title, undefined, async () => {
        if (to.one) void apart(bets);
        await run(bets);
        if (to.twins) await run(to.twins);
      });
    },
    /** Does it to both, no question asked. */
    async both(title: string, bets: Bet[], run: Run): Promise<void> {
      const two = twins(bets);
      if (!two) return void (await run(bets));
      await undoGroup(title, undefined, async () => {
        await run(bets);
        await run(two);
      });
    },
    /** Deletes these or their twins with them; one alone is the undrawn one (the pictures are on the other). `gone`: what was deleted. */
    async remove(title: string, bets: Bet[], run: Run): Promise<void> {
      const to = await this.ask(title, bets);
      if (!to) return;
      const second = to.one && bets[0]!.pair?.n === 1 ? twins(bets)! : bets;
      if (!to.twins) return void (await run(second));
      await undoGroup(title, undefined, async () => {
        await run(bets);
        await run(to.twins!);
      });
    },
  };
}

/** The question itself, over everything. Esc, or a click outside, cancels. */
export function BothOrOne() {
  const { bothAsk: ask } = useApp();
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!ask) return;
    const back = document.activeElement as HTMLElement | null;
    first.current?.focus();
    const on = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      ask.answer(null);
    };
    window.addEventListener('keydown', on, true);
    return () => {
      window.removeEventListener('keydown', on, true);
      back?.focus?.();
    };
  }, [ask]);
  if (!ask) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/70 p-4 pt-40" onMouseDown={(e) => e.target === e.currentTarget && ask.answer(null)}>
      <div role="dialog" aria-modal="true" aria-label="Both or one?" className="card w-full max-w-sm space-y-3 p-5" data-testid="both-or-one">
        <h2 className="text-base font-semibold text-zinc-100">{ask.title}: both or one?</h2>
        <p className="text-sm text-zinc-400">This row is 2 identical bets. Choosing one makes them two rows from then on.</p>
        <div className="flex flex-wrap gap-2">
          <button ref={first} type="button" className="btn btn-primary" onClick={() => ask.answer('both')}>
            Both
          </button>
          <button type="button" className="btn" onClick={() => ask.answer('one')}>
            Only one
          </button>
          <button type="button" className="btn ml-auto" onClick={() => ask.answer(null)}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
