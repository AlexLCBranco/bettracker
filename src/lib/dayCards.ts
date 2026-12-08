// BT-81: one day's bet cards as one small answer, for the gauntlet whiteboard's widget. The cards are the ones "Copy
// cards" (BT-75) builds for that day: the All tab's rows of the day (view.ts) through betCards (cards.ts). Pure: the
// server reads only what this needs (readDay in server/db.ts) and the route answers it.

import { DAY_CARDS_API } from '../betkit/api';
import { betCards, type BetCard } from './cards';
import type { BetRow } from './dutch';
import type { DutchNotes } from './dutchNotes';
import { labelKey, type LabelTones } from './labelTone';
import type { MoneyScope } from './money';
import { byMoney } from './scope';
import type { NameCasing } from './tidy';
import type { Bet } from './types';
import { tabDays } from './view';

/** Changes when the answer's shape changes in a way an older reader cannot draw (kept with the betkit's own version). */
export { DAY_CARDS_API };

export interface DayCards {
  api: number;
  /** The day asked for, "YYYY-MM-DD" (the bets' game date, as the Bets table's day headers). */
  date: string;
  /** Whether the stakes are written in units ("1u"), as the app's units view. */
  unitsView: boolean;
  /** The money shown, as the app's Real / Bonus / Hypothetical / All switch: "real" unless asked otherwise. */
  money: MoneyScope;
  cards: BetCard[];
  /** The green / grey labels among these cards' labels, by label key; every other label is red (labelTone.ts). */
  labelTones: LabelTones;
  /** Changes only when something above changed: the same stamp means nothing to redraw. */
  stamp: string;
}

export interface DayCardsInput {
  /** The day's bets and every bet of their dutches, rollovers and ladders (every bet works too). */
  bets: Bet[];
  dutchNotes?: DutchNotes;
  names?: NameCasing;
  labelTones?: LabelTones;
  unitsView?: boolean;
  money?: MoneyScope;
}

/** The Bets table's rows under this day on the All tab, in its order: what the day header's "Copy cards" copies. */
export const dayRows = (bets: Bet[], date: string): BetRow[] => tabDays(bets, 'all', date).find((d) => d.date === date)?.rows ?? [];

/** 53-bit string hash (cyrb53), as hex: enough to tell two answers apart. */
function hash(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(16).padStart(14, '0');
}

export function dayCards(date: string, o: DayCardsInput): DayCards {
  const unitsView = !!o.unitsView;
  const money = o.money ?? 'real';
  // as the Bets page: the rows are those of the money shown, a shot's dutch is looked up among every bet
  const cards = betCards(dayRows(byMoney(o.bets, money), date), { unitsView, names: o.names, dutchNotes: o.dutchNotes, all: o.bets });
  const labelTones: LabelTones = {};
  for (const key of cards.flatMap((c) => (c.label ? [labelKey(c.label)] : [])).sort()) {
    const tone = o.labelTones?.[key];
    if (tone) labelTones[key] = tone;
  }
  const body = { api: DAY_CARDS_API, date, unitsView, money, cards, labelTones };
  return { ...body, stamp: hash(JSON.stringify(body)) };
}
