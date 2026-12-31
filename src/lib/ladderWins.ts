// The wins that start a ladder besides a double dutch win and a PP: a finished rollover that won, and a dutch won on one
// side. Their payout is his own money already counted where it was won, so the ladder only links to it (like a PP's):
// its first stake is a stake like any other. A won single bet or combination needs none of this: it becomes rung 1.
// BT-250: unless only its winnings start the ladder: then it stays a plain bet, and they are moved (src/lib/ladderMoney.ts).

import type { BetWinSource } from './betSource';
import { betWinnings, dutchExtra } from './ladderMoney';
import { ownProfit, paidByBonus } from './money';
import { bankableResult, chainLegs, chainSummary, isLadder, ridesOn } from './rollover';
import type { Bet, Money } from './types';

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface BetWin {
  /** What it paid back. */
  amount: number;
  money: Money;
  book: string;
}

/** What a finished rollover that won paid back; null for any other chain. */
export function rolloverWin(chain: Bet[]): BetWin | null {
  if (!chain.length || isLadder(chain)) return null;
  const s = chainSummary(chain);
  const money = s.bets[0]!.money;
  if (s.outcome !== 'won' || paidByBonus(s.bets[0]!)) return null;
  const leg = chainLegs(s.bets).at(-1)!;
  return { amount: round2(s.stake + s.profit), money, book: (leg.find((b) => b.result !== 'lost') ?? leg[0]!).book };
}

/** What a settled dutch that made a profit paid on its one winning side; null for a double win (`dutchExtra`) or one in a rollover. */
export function dutchOneWin(dutch: Bet[]): BetWin | null {
  if (!dutch.length || dutch.some((b) => b.result === 'pending' || b.rolloverId) || dutchExtra(dutch)) return null;
  const won = dutch.filter(bankableResult);
  if (won.length !== 1 || !(Math.round(dutch.reduce((s, b) => s + ownProfit(b), 0) * 100) > 0)) return null;
  const { amount, money } = ridesOn(won[0]!);
  return amount > 0 ? { amount, money, book: won[0]!.book } : null;
}

/** The bets a source of this kind points at. */
export const betsOfWin = (s: BetWinSource, bets: Bet[]) => bets.filter((b) => (s.of === 'bet' ? b.id : s.of === 'rollover' ? b.rolloverId : b.dutchId) === s.id);

/** The win as it is now; null when it is gone. */
export const betWin = (s: BetWinSource, bets: Bet[]): BetWin | null => s.of === 'bet' ? betWinnings(betsOfWin(s, bets)[0]) : (s.of === 'rollover' ? rolloverWin : dutchOneWin)(betsOfWin(s, bets));
