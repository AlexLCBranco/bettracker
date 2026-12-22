'use client';

// BT-165: saving a bet offers to take the planned picks it matches off the plan: a ticked line each, over the form's buttons.
import { useState } from 'react';
import { offPlanText, planMatches, type Named } from '@/lib/plannedBets';
import type { PlannedBet } from '@/lib/types';
import { useApp } from './AppProvider';

/** Saves with `save`, then takes `off` off the plan: one undo step, called and announced as `said`. Without any, just saves. */
export function useTakeOff() {
  const { removePlannedBet, undoGroup, notify } = useApp();
  return async <T,>(off: PlannedBet[], said: string, save: () => Promise<T>, key?: string): Promise<T> => {
    if (!off.length) return save();
    return undoGroup(said, key, async () => {
      const done = await save();
      for (const p of off) removePlannedBet(p);
      notify(said);
      return done;
    });
  };
}

/** The picks matching the bets in a form, all ticked at first. `on`: the form is making a bet. */
export function useOffPlan(bets: Named[], day: string, on = true) {
  const { plannedBets } = useApp();
  const takeOff = useTakeOff();
  const [kept, setKept] = useState<string[]>([]);
  const matches = on ? planMatches(plannedBets, bets, day) : [];
  const off = matches.filter((p) => !kept.includes(p.id));
  return {
    /** The notice after saving: "Bet added · 'zion pts' off the plan"; undefined when nothing comes off. */
    said: (what: string) => (off.length ? `${what} · ${offPlanText(off)}` : undefined),
    /** Saves the bet and takes the ticked picks off; the next bet starts with every box ticked again. */
    async take<T>(what: string, save: () => Promise<T>, key?: string): Promise<T> {
      const done = await takeOff(off, `${what} · ${offPlanText(off)}`, save, key);
      setKept([]);
      return done;
    },
    lines: matches.length > 0 && (
      <div className="basis-full space-y-1 text-sm text-indigo-200" data-testid="off-plan">
        {matches.map((p) => (
          <label key={p.id} className="flex w-fit items-center gap-1.5" title="This bet looks like one you planned. Untick it to keep the pick on the Planned tab.">
            <input type="checkbox" checked={!kept.includes(p.id)} onChange={(e) => setKept((k) => (e.target.checked ? k.filter((x) => x !== p.id) : [...k, p.id]))} />
            <span className="[overflow-wrap:anywhere]">Takes &apos;{p.selection}&apos; off the plan</span>
          </label>
        ))}
      </div>
    ),
  };
}
