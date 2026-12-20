// BT-143: the bets inside a banked shot or ladder, for the card shown on hovering it in the Banked list: one line per
// leg (a dutch is one leg), oldest first.

import { betLabel } from './dutch';
import { dutchName, splitTexts } from './dutchName';
import { dutchLabel, type DutchNotes } from './dutchNotes';
import { bankableResult, baseStakeOf, chainLegs, legReturned, ridesOn } from './rollover';
import { tidyText, type NameCasing } from './tidy';
import { RESULT_LABEL, type Bet, type Money } from './types';

export interface BankedLine {
  /** Its (first) bet's id. */
  id: string;
  /** The pick, a combination's legs, or the dutch's name. */
  pick: string;
  /** A dutch: the split (or splits) that won; null for a bet, or when none did. */
  won: string | null;
  odds: number;
  stake: number;
  money: Money;
  /** What it paid, the amount that rode on, in `paidMoney`. */
  paid: number;
  paidMoney: Money;
  /** How it ended when it is not a plain win ("void", "cash-out"); null for a win or a dutch. */
  ended: string | null;
  /** Its game date, else the day it was placed. */
  date: string;
  label: string;
}

/** A combination's legs, every one of them (a void one marked); any other bet as the Bets page names it. */
function pickOf(b: Bet, names: NameCasing): string {
  const legs = b.type === 'combination' ? b.legs.filter((l) => l.selection.trim()) : [];
  if (legs.length >= 2) return legs.map((l) => tidyText(l.selection.trim(), names) + (l.result === 'void' && b.result !== 'void' ? ' (void)' : '')).join(' + ');
  return tidyText(b.betText || betLabel(b), names);
}

/** The lines of one chain, its legs found in `all` (with a dutch's other splits, when only one of them was banked). */
export function bankedLines(rolloverId: string, all: Bet[], notes: DutchNotes = {}, names: NameCasing = new Map()): BankedLine[] {
  return chainLegs(all.filter((b) => b.rolloverId === rolloverId)).map((leg) => {
    const b = leg[0]!;
    const date = b.gameDate || b.placedDate;
    const splits = b.dutchId ? all.filter((x) => x.dutchId === b.dutchId) : [];
    if (b.dutchId && splits.length >= 2) {
      // the whole dutch's stake against what rode on: the odds the Banked list counts it at (BT-39, BT-54)
      const stake = baseStakeOf(b, all);
      const paid = Math.round(legReturned(leg) * 100) / 100;
      const own = splitTexts(splits, names).own;
      const inLeg = new Set(leg.map((x) => x.id));
      const won = splits.flatMap((x, i) => (inLeg.has(x.id) && (bankableResult(x) || x.result === 'half-won') ? [own[i]!] : []));
      const note = notes[b.dutchId];
      return { id: b.id, pick: dutchName(note, splits, names), won: won.join(' and ') || null, odds: stake > 0 ? paid / stake : b.odds, stake, money: b.money, paid, paidMoney: b.money, ended: null, date, label: dutchLabel(note, splits) };
    }
    const { amount, money } = ridesOn(b);
    return { id: b.id, pick: pickOf(b, names), won: null, odds: b.odds, stake: b.stake, money: b.money, paid: amount, paidMoney: money, ended: b.result === 'won' ? null : RESULT_LABEL[b.result].toLowerCase(), date, label: b.label };
  });
}
