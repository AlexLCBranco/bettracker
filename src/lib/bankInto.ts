// BT-124: "Add to a banked bet" in the top bar's odds box. The odds typed there, put on each banked shot as its next
// leg: what the shot is, its banked amount and odds, and the total it would reach (banked odds × typed odds) with that
// total's tier, the same numbers Banked's "what if" gives (`whatIf`). Ladders are left out: their next bet is a rung,
// not a leg with odds of its own (Banked's "what if" leaves them out too). It only reads: nothing here touches a bet.

import { betLabel } from './dutch';
import { bankedItems, chainOrder, whatIf, type BankedItem, type WhatIf } from './rollover';
import type { Bet } from './types';

export interface BankChoice {
  item: BankedItem;
  /** What the shot is: its last bet's text (a dutch split's selection). */
  label: string;
  /** The shot with the typed odds as its next leg won: total odds, tier, payout, profit. */
  result: WhatIf;
}

/** The banked shots the typed odds can go on, newest first (the latest banked on top). */
export function bankChoices(bets: Bet[], next: number): BankChoice[] {
  const byId = new Map<string, Bet[]>();
  for (const b of bets) if (b.rolloverId) byId.set(b.rolloverId, [...(byId.get(b.rolloverId) ?? []), b]);
  return bankedItems(bets)
    .filter((it) => !it.ladder)
    .reverse()
    .map((item) => {
      const chain = byId.get(item.rolloverId) ?? [];
      const last = chainOrder(chain).at(-1);
      return { item, label: last ? last.betText || betLabel(last) : '', result: whatIf({ odds: item.odds, banked: item.amount, stake: item.stake }, next) };
    });
}
