// BT-237: a no brainer is two bets (BT-212), but a banked win feeds one bet only. Saved as the next bet of a rollover, one
// copy takes that win and the site asks where the other goes: on another banked shot, or a solo of its own.

import { autoBankable } from './autoBank';
import { bankChoices, type BankChoice } from './bankInto';
import type { Bet, BetInput, Money } from './types';

/** What the question is about: the copy that was saved, as it was sent, on the rollover `input.rolloverId`. */
export interface SecondCopy {
  input: BetInput;
}

/** The banked shots the other copy can go on, newest first: never the one the first copy is on. */
export const secondShots = (bets: Bet[], { input }: SecondCopy): BankChoice[] => bankChoices(bets, input.odds).filter((c) => c.item.rolloverId !== input.rolloverId);

/** The same bet with another stake: a cash-out follows it. Tied to nothing: the two go different ways from the start. */
export function again({ pair: _p, source: _s, hypoBonus: _h, ...input }: BetInput, stake: number, money: Money): BetInput {
  void [_p, _s, _h];
  const cashout = input.cashout == null || !(input.stake > 0) ? input.cashout : Math.round((input.cashout * stake * 100) / input.stake) / 100;
  return { ...input, legs: input.legs.map((l) => ({ ...l })), stake, money, cashout, banked: false, ladder: null };
}

/** The other copy as the next bet of `shot`, with all that shot has banked. */
export function onShot({ input }: SecondCopy, { item }: BankChoice): BetInput {
  if (item.rolloverId === input.rolloverId) throw new Error('That banked win already has this bet');
  return { ...again(input, item.amount, item.money), rolloverId: item.rolloverId, bankOnWin: false };
}

/** The other copy as a bet of its own, banked if it wins (under shot odds only, as every bet). */
export function asSolo({ input }: SecondCopy, stake: number, money: Money): BetInput {
  const bet = { ...again(input, stake, money), rolloverId: null };
  return { ...bet, bankOnWin: autoBankable(bet) };
}
