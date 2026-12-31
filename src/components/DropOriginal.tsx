'use client';

// BT-198: the line under a form filled in from a logged bet or dutch: what it is a copy of, and the tick that deletes the
// original when the copy is saved.
import { Fragment, useState } from 'react';
import { dropTick, hasNotes, keepDropTick, whyKept } from '@/lib/dropOriginal';
import type { Bet } from '@/lib/types';
import { useApp } from './AppProvider';
import { useTwice } from './useTwice';
import { betLabel } from '@/lib/dutch';
import type { CopiedFrom } from '@/lib/copyBet';

/** Deletes the original; run inside the save's undo step. */
type Drop = () => Promise<void>;

/** One thing copied from. `ids`: its bets (none: a planned pick, which only leaves the plan). `name`: what it is called. */
export interface Original {
  ids: string[];
  name: string;
}

/** BT-265: a form's copies, as the lines under it have them. */
export const originalsOf = (copied: CopiedFrom[]): Original[] => copied.map((c) => (c.bet ? { ids: [c.bet.id], name: c.bet.betText || betLabel(c.bet) } : { ids: [], name: c.pick.selection }));

export function useDropOriginal(from: Original[]) {
  const { bets: all, startedLadders, remove, removeDutch } = useApp();
  const twice = useTwice();
  // a tick clicked is that bet's own; the others start as the last one was left
  const [start] = useState(dropTick);
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const rows = from.map(({ ids, name }) => {
    const key = ids.join();
    const bets = all.filter((b) => ids.includes(b.id));
    const kept = whyKept(bets, startedLadders);
    return { key, name, bets, kept, plan: !ids.length, ticked: (ticks[key] ?? start) && !kept && bets.length > 0 };
  });
  const gone = (own: Bet[]) => {
    const dutch = own[0]!.dutchId;
    return dutch && all.filter((b) => b.dutchId === dutch).length === own.length ? removeDutch(dutch, {}) : Promise.all(own.map((b) => remove(b.id, {})));
  };
  return {
    /** BT-339: the bets that go with the save, their twins too. */
    going: rows.filter((r) => r.ticked).flatMap((r) => r.bets.flatMap((b) => [b.id, ...(b.pair ? all.filter((x) => x.pair?.id === b.pair!.id).map((x) => x.id) : [])])),
    /** Asked before the save (two identical bets: both or one?). False = cancelled; null = nothing to delete. */
    async ask(): Promise<Drop | null | false> {
      const off: Bet[][] = [];
      const has = (b: Bet) => off.some((own) => own.some((x) => x.id === b.id));
      for (const { bets } of rows.filter((r) => r.ticked)) {
        // the other one of two identical bets, already going with its twin
        if (bets.every(has)) continue;
        const to = await twice.ask('Delete the original', bets);
        if (!to) return false;
        off.push(bets);
        if (to.twins && !to.twins.every(has)) off.push(to.twins);
      }
      if (!off.length) return null;
      return async () => {
        for (const own of off) await gone(own);
      };
    },
    line: rows.map(({ key, name, bets, kept, plan, ticked }, i) => (
      <Fragment key={key || `plan:${i}`}>
      {(plan || bets.length > 0) && <div className="flex basis-full flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400" data-testid="copied-from">
        <span className="[overflow-wrap:anywhere]">
          Copied from <b className="text-zinc-200">{name}</b>
        </span>
        {plan ? <span className="text-zinc-500">planned: it leaves the plan on save</span> : <label className={`flex items-center gap-1.5 ${kept ? 'text-zinc-500' : 'text-zinc-300'}`} title={kept ? `It stays: ${kept}` : 'For the same real bet: only the copy is left, so it is counted once. Undo brings it back'}>
          <input
            type="checkbox"
            checked={ticked}
            disabled={!!kept}
            onChange={(e) => {
              setTicks((t) => ({ ...t, [key]: e.target.checked }));
              keepDropTick(e.target.checked);
            }}
          />
          Delete the original on save
        </label>}
        {kept && <span className="text-zinc-500">Not possible: {kept}</span>}
        {ticked && hasNotes(bets) && <span className="text-amber-300">Its own notes and pictures go with it</span>}
      </div>}
      </Fragment>
    )),
  };
}
