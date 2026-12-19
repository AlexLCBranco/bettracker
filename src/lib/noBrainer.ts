// The "no brainer" mark (BT-44) goes on each pick. A bet with several legs (a combination, a ladder's rung) is a no
// brainer only when every leg is one: its own mark follows its legs. A ladder or rollover is one when all its bets are.
// A dutch is marked as a whole (its bets are sides of one idea).

import type { Bet, BetInput, Leg } from './types';

type Marked = { noBrainer?: boolean };

/** The mark as a leg carries it: only when on. */
export const nbMark = (on: unknown): Marked => (on === true || on === 1 ? { noBrainer: true } : {});

const withMark = <T extends Marked>(l: T, on: boolean): T => {
  const { noBrainer: _n, ...rest } = l;
  void _n;
  return { ...rest, ...nbMark(on) } as T;
};

export const everyLeg = (legs: Marked[]) => legs.length > 0 && legs.every((l) => l.noBrainer);

/**
 * A bet's mark and its legs', agreeing. Legs with no mark under a marked bet (saved before legs had one, or marked as a
 * whole) all take it; a bet unmarked as a whole clears them; marked on some legs only, the bet is not one.
 */
export function settleMarks<T extends Marked>(type: Bet['type'], on: boolean, legs: T[]): { noBrainer: boolean; legs: T[] } {
  if (type !== 'combination' || !legs.length) return { noBrainer: on, legs: legs.map((l) => withMark(l, false)) };
  const n = legs.filter((l) => l.noBrainer).length;
  if (n === 0 || n === legs.length) return { noBrainer: on, legs: legs.map((l) => withMark(l, on)) };
  return { noBrainer: false, legs: legs.map((l) => withMark(l, !!l.noBrainer)) };
}

const bare = ({ id: _id, ...l }: Leg): Omit<Leg, 'id'> => {
  void _id;
  return l;
};

/** Marks a whole bet, every leg with it. */
export const markBet = (b: Bet, on: boolean): Partial<BetInput> => ({ noBrainer: on, ...(b.type === 'combination' && b.legs.length ? { legs: b.legs.map((l) => withMark(bare(l), on)) } : {}) });

/** Marks one leg; the bet follows. */
export function markLeg(b: Bet, index: number, on: boolean): Partial<BetInput> {
  const legs = b.legs.map((l, i) => (i === index ? withMark(bare(l), on) : bare(l)));
  return { legs, noBrainer: everyLeg(legs) };
}

/** A group's mark: a dutch's when any of its bets has it (they are marked together), a chain's when all do. */
export const groupNoBrainer = (bets: Pick<Bet, 'noBrainer' | 'rolloverId'>[], chain = false) => (chain ? bets.length > 0 && bets.every((b) => b.noBrainer) : bets.some((b) => b.noBrainer));
