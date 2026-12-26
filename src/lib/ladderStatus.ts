// BT-239: how a ladder stands, for the gauntlet whiteboard, next to the pill it reads since BT-228: the ladder's own
// status ("Alive" and what rides), and apart, for each game it has a bet on, how that bet stands ("Lives" once it won
// while the ladder goes on). The words are the app's (chainPill, rungWord).

import { knownLegResults } from './actuals';
import { chainPill, rungWord } from './cards';
import { dutchPart, ownIndexes, singlesOf } from './rungParts';
import { chainLegs, chainPending, isDead, ridesNow, type ChainSummary } from './rollover';
import { legGames } from './table';
import type { NameCasing } from './tidy';
import { RESULT_LABEL, type Bet, type Leg, type Money, type Result } from './types';

export interface LadderGame {
  /** "A @ B", as the card writes it. */
  game: string;
  /** The ladder's bet on it: `pending` while any of it is still to settle. */
  result: Result;
  /** "Alive" while it waits on this game, "Lives" once that bet won and the ladder goes on, else the result's own word. */
  label: string;
}

export interface LadderStatus {
  /** `waiting`: no bet in it yet; `over`: ended with the money taken. */
  state: 'waiting' | 'alive' | 'dead' | 'cashed' | 'over';
  /** "Alive H$ 15.337,14", "Dead", "Cashed H$ 850,00". */
  label: string;
  /** The money in it now; absent once it is over. */
  amount?: number;
  money?: Money;
  games: LadderGame[];
}

/** Every leg of a rung with its result: a dutch's own legs have what became of the dutch. */
function rungLegResults(rung: Bet[]): { leg: Leg; result: Result }[] {
  const b = rung[0]!;
  if (rung.length === 1) {
    const known = knownLegResults(b);
    return b.legs.map((leg, i) => ({ leg, result: b.type === 'solo' || (known[i] === 'pending' && b.result === 'won') ? b.result : known[i]! }));
  }
  const singles = singlesOf(rung);
  const part = dutchPart(rung);
  return [...rung.flatMap((s) => ownIndexes(s, singles).map((i) => ({ leg: s.legs[i]!, result: part }))), ...singles.map((leg) => ({ leg, result: leg.result }))];
}

const ORDER: Result[] = ['pending', 'lost', 'half-lost'];

export function ladderStatus(s: ChainSummary, names?: NameCasing, unitsView = false): LadderStatus {
  const goesOn = chainPending(s.outcome);
  const by = new Map<string, Result[]>();
  for (const { leg, result } of chainLegs(s.bets).flatMap(rungLegResults)) for (const game of legGames([leg], names)) by.set(game, [...(by.get(game) ?? []), result]);
  const games = [...by].map(([game, all]): LadderGame => {
    const result = ORDER.find((r) => all.includes(r)) ?? all.find((r) => r !== 'void') ?? all[0]!;
    return { game, result, label: goesOn && result === 'pending' ? 'Alive' : rungWord(RESULT_LABEL[result], result === 'won', goesOn) };
  });
  return { state: goesOn ? 'alive' : isDead(s) ? 'dead' : s.cashed ? 'cashed' : 'over', label: chainPill(s, unitsView).label, ...ridesNow(s), games };
}
