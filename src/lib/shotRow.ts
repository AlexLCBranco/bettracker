// BT-148: how a rollover is drawn in the Bets table: one with a single bet is that bet's row with the rollover's state
// under it; from two legs on, a header row with its bets under it.
import { formatMoney, formatOdds } from './money';
import { bankAgainNeeds, chainLegs, chainSummary, isLadder, needsText } from './rollover';
import type { Bet } from './types';

/** The rollover's state in words: what is banked, or what a finished one under 1.80 would need; '' when neither. */
export function shotLine(chain: Bet[], all: Bet[] = chain): { kind: 'shot' | 'again' | ''; text: string } {
  if (isLadder(chain)) return { kind: '', text: '' };
  const s = chainSummary(chain, all);
  if (s.outcome === 'open') return { kind: 'shot', text: `Banked ${formatMoney(s.banked, s.bankedMoney)} @ ${formatOdds(s.odds, 2)} · ${needsText(s)}` };
  // BT-53: finished under 1.80 and bankable again
  const again = bankAgainNeeds(chain, all);
  return again == null ? { kind: '', text: '' } : { kind: 'again', text: `Finished @ ${formatOdds(s.odds, 2)} · ${needsText({ needs: again })}` };
}

/** The only bet of a rollover that has one; null for a ladder, two legs or more, or a dutch as its one leg (several bets). */
export function onlyBet(chain: Bet[]): Bet | null {
  const legs = isLadder(chain) ? [] : chainLegs(chain);
  return legs.length === 1 && legs[0]!.length === 1 ? legs[0]![0]! : null;
}

/** BT-149: two halves of a split shot drawn as one: what the shot was, and what each half has banked. `was`: "H$ 2.000,00 @ 1.70 → H$ 3.400,00". */
export function halvesLine(was: string, one: Bet[], two: Bet[], all: Bet[]): string {
  const [a, b] = [chainSummary(one, all), chainSummary(two, all)];
  const [x, y] = [a, b].map((s) => formatMoney(s.banked, s.bankedMoney));
  const now = a.outcome === 'open' ? `${x === y ? `each half banked ${x}` : `the halves banked ${x} and ${y}`}, ${needsText(a)}` : shotLine(one, all).text;
  return [`Split shot ${was}`, now].filter(Boolean).join(' · ');
}

export type ShotRows = { rows: 1; bet: Bet; line: string } | { rows: 2; legs: Bet[][] };

/** One row, or a header over the legs. */
export function shotRows(chain: Bet[], all: Bet[] = chain): ShotRows {
  const bet = onlyBet(chain);
  // one with nothing banked (its bet still pending, or lost) says what it is
  return bet ? { rows: 1, bet, line: shotLine(chain, all).text || 'Rollover' } : { rows: 2, legs: chainLegs(chain) };
}
