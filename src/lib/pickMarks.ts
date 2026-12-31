// BT-339: the words a row or a card has beside NO BRAINER, for every bet at once: worked out from all the bets, kept while they are the same.

import type { SameNames } from './sameNames';
import { stackMarks } from './stacked';
import type { Bet, Leg } from './types';

export interface PickMarks {
  /** Of these bets' picks, each once: "Double no brainer", "Stacked". */
  of(bets: { legs: Pick<Leg, 'id'>[] }[]): string[];
}

const kept = new WeakMap<Bet[], { teams: unknown; same: unknown; marks: PickMarks }>();

export function pickMarks(all: Bet[], teams: Map<string, string>, same: SameNames = {}): PickMarks {
  const had = kept.get(all);
  if (had && had.teams === teams && had.same === same) return had.marks;
  const stack = stackMarks(all, teams, same);
  const marks: PickMarks = {
    of: (bets) => (stack.size ? [...new Set(bets.flatMap((b) => b.legs.flatMap((l) => stack.get(l.id) ?? [])))].sort() : []),
  };
  kept.set(all, { teams, same, marks });
  return marks;
}
