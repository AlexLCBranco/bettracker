'use client';

// BT-198: the line under a form filled in from a logged bet or dutch: what it is a copy of, and the tick that deletes the
// original when the copy is saved.
import { useState } from 'react';
import { dropTick, hasNotes, keepDropTick, whyKept } from '@/lib/dropOriginal';
import type { Bet } from '@/lib/types';
import { useApp } from './AppProvider';
import { useTwice } from './useTwice';

/** Deletes the original; run inside the save's undo step. */
type Drop = () => Promise<void>;

/** `ids`: the bets copied from (none: nothing is shown or deleted). `name`: what they are called. */
export function useDropOriginal(ids: string[], name: string) {
  const { bets: all, startedLadders, remove, removeDutch } = useApp();
  const twice = useTwice();
  const [on, setOn] = useState(dropTick);
  const bets = all.filter((b) => ids.includes(b.id));
  const kept = whyKept(bets, startedLadders);
  const ticked = on && !kept && bets.length > 0;
  const gone = (own: Bet[]) => {
    const dutch = own[0]!.dutchId;
    return dutch && all.filter((b) => b.dutchId === dutch).length === own.length ? removeDutch(dutch, {}) : Promise.all(own.map((b) => remove(b.id, {})));
  };
  return {
    /** Asked before the save (two identical bets: both or one?). False = cancelled; null = nothing to delete. */
    async ask(): Promise<Drop | null | false> {
      if (!ticked) return null;
      const to = await twice.ask('Delete the original', bets);
      if (!to) return false;
      // one of two alone is the undrawn one, as with Delete on the row
      const own = to.one && bets[0]!.pair?.n === 1 ? twice.twins(bets)! : bets;
      return async () => {
        await gone(own);
        if (to.twins) await gone(to.twins);
      };
    },
    line: bets.length > 0 && (
      <div className="flex basis-full flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400" data-testid="copied-from">
        <span className="[overflow-wrap:anywhere]">
          Copied from <b className="text-zinc-200">{name}</b>
        </span>
        <label className={`flex items-center gap-1.5 ${kept ? 'text-zinc-500' : 'text-zinc-300'}`} title={kept ? `It stays: ${kept}` : 'For the same real bet: only the copy is left, so it is counted once. Undo brings it back'}>
          <input
            type="checkbox"
            checked={ticked}
            disabled={!!kept}
            onChange={(e) => {
              setOn(e.target.checked);
              keepDropTick(e.target.checked);
            }}
          />
          Delete the original on save
        </label>
        {kept && <span className="text-zinc-500">Not possible: {kept}</span>}
        {ticked && hasNotes(bets) && <span className="text-amber-300">Its own notes and pictures go with it</span>}
      </div>
    ),
  };
}
