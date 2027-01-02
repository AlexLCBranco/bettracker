// BT-380: a pending bet, or a whole pending dutch, already in the log is put on a banked win as that rollover's next bet:
// all that is banked becomes its stake, in the shot's money and at its book; its odds stay. A dutch keeps its splits' shares.

import { shareOut } from './missionCopy';
import { chainSummary, isLadder } from './rollover';
import type { Bet, Money } from './types';
import type { UnitSizes } from './units';

/** Is "Put on a banked win…" in the row's menu: something on it is still to play, and it is in no rollover and no ladder. */
export const offersBank = (bets: Bet[]): boolean => bets.some((b) => b.result === 'pending') && !bets.some((b) => b.rolloverId || b.ladder);

/** Why these bets (one, or a dutch's splits) cannot go on a banked win; null when they can. */
export function whyNotOnBank(bets: Bet[]): string | null {
  const what = bets.length > 1 ? 'dutch' : 'bet';
  if (!bets.length) return 'That bet is not in the log any more';
  if (bets.some((b) => b.ladder)) return `This ${what} is in a ladder already`;
  if (bets.some((b) => b.rolloverId)) return `This ${what} is in a rollover already`;
  if (bets.some((b) => b.hypoBonus)) return `This ${what} is on hypothetical bonus: a banked win takes no bonus bet`;
  if (bets.some((b) => b.money === 'bonus')) return `This ${what} is on bonus money: a banked win takes no bonus bet`;
  if (bets.every((b) => b.result !== 'pending')) return `This ${what} is settled already: only a pending one can go on a banked win`;
  if (bets.some((b) => b.result !== 'pending')) return 'A split of this dutch is settled already: only a dutch that is all pending can go on a banked win';
  return null;
}

export interface BankPlace {
  rolloverId: string;
  /** All it has banked. */
  stake: number;
  money: Money;
  book: string;
  /** When its last bet went on it. */
  last: string;
}

/** A shot waiting for its next bet, as what that bet takes from it; null when it waits no more. */
export function bankPlace(chain: Bet[], all: Bet[]): BankPlace | null {
  if (!chain[0]?.rolloverId || isLadder(chain)) return null;
  const s = chainSummary(chain, all);
  if (s.outcome !== 'open') return null;
  const last = s.bets.at(-1)!;
  return { rolloverId: chain[0].rolloverId, stake: s.banked, money: s.bankedMoney, book: last.book, last: last.joinedAt ?? last.createdAt };
}

/**
 * What each bet changes to be the shot's next bet. `joinedAt`: the bet may be older than the win it goes on, and a chain is
 * read in the order its bets went on it; never before the shot's last one, whatever this computer's clock says.
 */
export function onBank(bets: Bet[], to: BankPlace, sizes: UnitSizes, now = new Date()): { id: string; patch: Partial<Bet> }[] {
  const stakes = shareOut(to.stake, bets.map((b) => b.stake));
  if (stakes.some((s) => !(s > 0))) throw new Error('What is banked there is too little to split over this dutch');
  const joinedAt = new Date(Math.max(now.getTime(), (Date.parse(to.last) || 0) + 1)).toISOString();
  return bets.map((b, i) => ({
    id: b.id,
    patch: {
      rolloverId: to.rolloverId,
      joinedAt,
      stake: stakes[i]!,
      book: to.book || b.book,
      bankOnWin: false,
      ...(b.money === to.money ? {} : { money: to.money, unitSize: sizes[to.money] }),
    },
  }));
}

/** What the window is open for: the bet or dutch by its bets' ids, and its "×2" twin's when both copies go on a banked win (one each, BT-237). */
export interface BankAsk {
  bets: string[];
  twins: string[] | null;
}
