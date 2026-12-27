// BT-260: one closing bet added to several banked shots at once ("Add to 3 banked bets"). Each shot gets a bet of its
// own, with all it has banked, in its own money: no pair, nothing shared, each counted by itself.

import type { BetSource } from './betSource';
import { again } from './secondCopy';
import type { BetInput, Money } from './types';

export interface ShotAdd {
  rolloverId: string;
  /** All it has banked. */
  stake: number;
  money: Money;
  /** The book its money is at. */
  book?: string;
  source?: BetSource | null;
}

/** The book of a shot's copy: its own, until another one is typed in the form (`filled`: what the form opened with). */
export const bookOf = (shot: Pick<ShotAdd, 'book'>, typed: string, filled: string) => (typed.trim() === filled.trim() ? shot.book || typed : typed);

/** The bet as it is saved on each shot, in their order. A cash-out follows each one's stake. */
export function onEachShot(input: BetInput, shots: ShotAdd[], filled: string): BetInput[] {
  if (new Set(shots.map((s) => s.rolloverId)).size !== shots.length) throw new Error('A banked win can take this bet once only');
  return shots.map((s) => ({ ...again(input, s.stake, s.money), book: bookOf(s, input.book, filled), rolloverId: s.rolloverId, bankOnWin: false, ...(s.source ? { source: s.source } : {}) }));
}
