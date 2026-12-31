// The words a row or a card has beside its name, for every bet at once (BT-339's beside NO BRAINER, BT-340's AGAIN): worked out from all the bets, kept while they are the same.

import { againText, goneBack, type GoneBack } from './goingBack';
import type { SameNames } from './sameNames';
import { stackMarks } from './stacked';
import type { Bet, Leg } from './types';

export interface PickMarks {
  /** Of these bets' picks, each once: "Double no brainer", "Stacked". */
  of(bets: { legs: Pick<Leg, 'id'>[] }[]): string[];
  /** BT-340: "Again", "Again ×2": the most any of these bets has. */
  again(bets: { id: string }[]): string[];
  gone: GoneBack;
}

const kept = new WeakMap<Bet[], { teams: unknown; same: unknown; marks: PickMarks }>();

export function pickMarks(all: Bet[], teams: Map<string, string>, same: SameNames = {}): PickMarks {
  const had = kept.get(all);
  if (had && had.teams === teams && had.same === same) return had.marks;
  const stack = stackMarks(all, teams, same);
  const gone = goneBack(all, teams, same);
  const marks: PickMarks = {
    gone,
    again: (bets) => {
      const n = gone.times.size ? Math.max(0, ...bets.map((b) => gone.times.get(b.id) ?? 0)) : 0;
      return n ? [againText(n)] : [];
    },
    of: (bets) => (stack.size ? [...new Set(bets.flatMap((b) => b.legs.flatMap((l) => stack.get(l.id) ?? [])))].sort() : []),
  };
  kept.set(all, { teams, same, marks });
  return marks;
}
