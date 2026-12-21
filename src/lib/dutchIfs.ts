// What a dutch still playing would make: if each pending split wins alone (the other pending ones lose), and if they
// all win (a dutch-ish one, picks that can both hit). Splits already settled count at their own result. Net of the
// whole dutch's stake, each bet at its own money (a bonus split pays its winnings only), never saved.
import { ownProfit } from './money';
import type { Bet, Result } from './types';

export interface DutchIf {
  /** The splits that win in this case (ids). */
  wins: string[];
  /** "all": every pending split wins. */
  all: boolean;
  profit: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function dutchIfs(bets: Bet[]): DutchIf[] {
  const pending = bets.filter((b) => b.result === 'pending');
  if (!pending.length) return [];
  const net = (wins: Set<string>) =>
    round2(bets.reduce((s, b) => s + ownProfit({ ...b, result: (b.result !== 'pending' ? b.result : wins.has(b.id) ? 'won' : 'lost') as Result }), 0));
  const out: DutchIf[] = pending.map((b) => ({ wins: [b.id], all: false, profit: net(new Set([b.id])) }));
  if (pending.length >= 2) out.push({ wins: pending.map((b) => b.id), all: true, profit: net(new Set(pending.map((b) => b.id))) });
  return out;
}
