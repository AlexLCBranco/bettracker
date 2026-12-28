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

/** The words of the "all" case. */
export const allWinText = (x: DutchIf) => (x.wins.length === 2 ? 'Both win' : `All ${x.wins.length} win`);

/**
 * BT-286: the odds the whole dutch is at if they all win, where there is such a case: all it pays over its whole stake.
 * As the combined odds beside it, at the books' prices: a bonus stake counts as if it came back.
 */
export function allWinOdds(bets: Bet[]): { label: string; odds: number } | null {
  const x = dutchIfs(bets.map((b) => ({ ...b, money: 'real' }))).find((i) => i.all);
  const stake = bets.reduce((s, b) => s + b.stake, 0);
  if (!x || !(stake > 0)) return null;
  return { label: x.wins.length === 2 ? 'both' : `all ${x.wins.length}`, odds: (stake + x.profit) / stake };
}

export function dutchIfs(bets: Bet[]): DutchIf[] {
  const pending = bets.filter((b) => b.result === 'pending');
  if (!pending.length) return [];
  const net = (wins: Set<string>) =>
    round2(bets.reduce((s, b) => s + ownProfit({ ...b, result: (b.result !== 'pending' ? b.result : wins.has(b.id) ? 'won' : 'lost') as Result }), 0));
  const out: DutchIf[] = pending.map((b) => ({ wins: [b.id], all: false, profit: net(new Set([b.id])) }));
  if (pending.length >= 2) out.push({ wins: pending.map((b) => b.id), all: true, profit: net(new Set(pending.map((b) => b.id))) });
  return out;
}
