// BT-97: a bet's swing, the full distance between winning it and losing it (owner, 2026-12-13: "profit if it wins +
// stake if it loses"). Shown signed by what happened: 1,000 at 1.89 is +1,890 when won and −1,890 when lost. In general
// it is what the bet made minus what the other outcome would have made, so:
// - a bonus bet (a loss costs no real stake) swings by its profit only;
// - a cash-out marked "would have won" (BT-37): what it got minus the full payout (negative: money left behind);
//   "would have lost": what it got back (positive: money saved); a cash-out without the mark cannot be told ("?");
// - half-won / half-lost swing against the other half result; void and pending have none.

import { profit } from './money';
import type { Bet, Money } from './types';

const round2 = (n: number) => Math.round(n * 100) / 100;

type SwingBet = Pick<Bet, 'stake' | 'odds' | 'result' | 'cashout' | 'money' | 'wouldHave'>;

/** A number; 'void' (shown "–"); 'unmarked' (a cash-out without its would-have mark, shown "?"); null while pending. */
export type Swing = number | 'void' | 'unmarked' | null;

export function swingOf(b: SwingBet): Swing {
  const p = (result: Bet['result']) => profit({ ...b, result });
  switch (b.result) {
    case 'pending':
      return null;
    case 'void':
      return 'void';
    case 'won':
      return round2(p('won') - p('lost'));
    case 'lost':
      return round2(p('lost') - p('won'));
    case 'half-won':
      return round2(p('half-won') - p('half-lost'));
    case 'half-lost':
      return round2(p('half-lost') - p('half-won'));
    case 'cash-out':
      if (!b.wouldHave) return 'unmarked';
      return round2(profit(b) - p(b.wouldHave));
  }
}

export interface SwingTotals {
  /** Summed swing per kind of money (each its own total), in the order real, bonus, hypothetical; only kinds present. */
  totals: { money: Money; total: number }[];
  /** Cash-outs left out because they have no would-have mark. */
  unmarked: number;
}

const ORDER: Money[] = ['real', 'bonus', 'hypothetical'];

export function swingTotals(bets: SwingBet[]): SwingTotals {
  const sums = new Map<Money, number>();
  let unmarked = 0;
  for (const b of bets) {
    const s = swingOf(b);
    if (s === 'unmarked') unmarked++;
    if (typeof s !== 'number') continue;
    sums.set(b.money, (sums.get(b.money) ?? 0) + s);
  }
  return { totals: ORDER.filter((m) => sums.has(m)).map((money) => ({ money, total: round2(sums.get(money)!) })), unmarked };
}

/** "2 cash-outs not marked". */
export const unmarkedText = (n: number) => (n ? `${n} cash-out${n === 1 ? '' : 's'} not marked` : '');
