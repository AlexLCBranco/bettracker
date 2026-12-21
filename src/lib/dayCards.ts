// BT-81: one day's bet cards as one small answer, for the gauntlet whiteboard's widget. The cards are the ones "Copy
// cards" (BT-75) builds for that day: the All tab's rows of the day (view.ts) through betCards (cards.ts). Pure: the
// server reads only what this needs (readDay in server/db.ts) and the route answers it.

import { DAY_CARDS_API } from '../betkit/api';
import { betCards, isBankedWin, type BetCard } from './cards';
import { chainDutchIds, dutchSummary, dutchWithShots, type BetRow } from './dutch';
import type { DutchNotes } from './dutchNotes';
import { labelKey, type LabelTones } from './labelTone';
import { withLadderWins } from './ladderMoney';
import type { LadderSeed } from './ladderSeed';
import { profit, type MoneyScope } from './money';
import { bankedItems, chainPending, chainsOf, chainSummary } from './rollover';
import { byMoney } from './scope';
import type { NameCasing } from './tidy';
import type { Bet } from './types';
import { tabDays } from './view';

/** Changes when the answer's shape changes in a way an older reader cannot draw (kept with the betkit's own version). */
export { DAY_CARDS_API };

/**
 * BT-99: a card of the day's answer: what "Copy cards" draws, plus how it came out (gauntlet's daily plus / minus).
 * BT-145: its `kind` says what it is (a ladder's rungs are the lines of a "ladder" card), and each of its `lines` is a
 * piece with its own `text`, `game` and `result`; a single bet has no lines (the card's own title and game).
 */
export interface DayCard extends BetCard {
  /** False while the card is pending: a bet still to settle, a rollover or ladder still open. */
  settled: boolean;
  /**
   * What it won (+) or lost (−), in the card's `money`, as the Bets table's profit; 0 while not settled. A bonus card's
   * net is its real winnings (BT-33: a loss costs no real money). A dutch whose splits started rollover shots carries
   * the whole block (dutch + shots, the table's "one bet" row); those shots' own cards carry 0, so the day adds up once.
   */
  net: number;
  /**
   * BT-145: won, and the money is banked, waiting for its next bet: an open shot, as on the Banked tab (never a ladder),
   * or a won dutch with a split in one. A shot whose next bet is being played is not banked any more.
   */
  banked: boolean;
}

export interface DayCards {
  api: number;
  /** The day asked for, "YYYY-MM-DD" (the bets' game date, as the Bets table's day headers). */
  date: string;
  /** Whether the stakes are written in units ("1u"), as the app's units view. */
  unitsView: boolean;
  /** The money shown, as the app's Real / Bonus / Hypothetical / All switch: "real" unless asked otherwise. */
  money: MoneyScope;
  cards: DayCard[];
  /** The green / grey labels among these cards' labels, by label key; every other label is red (labelTone.ts). */
  labelTones: LabelTones;
  /** Changes only when something above changed: the same stamp means nothing to redraw. */
  stamp: string;
}

export interface DayCardsInput {
  /** The day's bets and every bet of their dutches, rollovers and ladders (every bet works too). */
  bets: Bet[];
  /** The ladders with no bet yet: one from a double dutch has its win's money already. */
  ladderSeeds?: LadderSeed[];
  dutchNotes?: DutchNotes;
  names?: NameCasing;
  labelTones?: LabelTones;
  unitsView?: boolean;
  money?: MoneyScope;
}

/** The Bets table's rows under this day on the All tab, in its order: what the day header's "Copy cards" copies. */
export const dayRows = (bets: Bet[], date: string): BetRow[] => tabDays(bets, 'all', date).find((d) => d.date === date)?.rows ?? [];

/** BT-99: how one row came out, by the app's own money rules (money.ts, dutch.ts, rollover.ts); `all` finds the rest of its groups. */
export function rowResult(r: BetRow, all: Bet[]): { settled: boolean; net: number } {
  if (r.kind === 'bet') return r.bet.result === 'pending' ? { settled: false, net: 0 } : { settled: true, net: profit(r.bet) };
  if (r.kind === 'dutch') {
    const shots = [...chainsOf(all).values()].filter((c) => c.some((b) => b.dutchId === r.dutchId));
    const s = dutchWithShots(r.bets, shots);
    return s.outcome === 'pending' ? { settled: false, net: 0 } : { settled: true, net: s.profit };
  }
  const s = chainSummary(r.bets, all);
  const settled = !chainPending(s.outcome);
  // a shot started from a dutch split counts in its dutch's card (dutch + shot are one bet)
  const fromDutch = r.bets.some((b) => b.dutchId && !chainDutchIds(all).has(b.dutchId));
  return { settled, net: settled && !fromDutch ? s.profit : 0 };
}

/** BT-145: whether a row is a banked win (`DayCard.banked`); `banked`: the shots on the Banked tab. */
function rowBanked(r: BetRow, banked: ReadonlySet<string>): boolean {
  if (r.kind === 'rollover') return banked.has(r.rolloverId);
  return r.kind === 'dutch' && dutchSummary(r.bets).outcome === 'won' && r.bets.some((b) => isBankedWin(b, banked));
}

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

export function dayCards(date: string, input: DayCardsInput): DayCards {
  // BT-138: a dutch's win that went to a ladder is the ladder's, as on the Bets page
  const o = { ...input, bets: withLadderWins(input.bets, input.ladderSeeds) };
  const unitsView = !!o.unitsView;
  const money = o.money ?? 'real';
  // as the Bets page: the rows are those of the money shown, a shot's dutch is looked up among every bet
  const rows = dayRows(byMoney(o.bets, money), date);
  const bankedChains = new Set(bankedItems(o.bets).map((it) => it.rolloverId));
  const cards: DayCard[] = betCards(rows, { unitsView, names: o.names, dutchNotes: o.dutchNotes, all: o.bets, bankedChains }).map((c, i) => ({ ...c, ...rowResult(rows[i]!, o.bets), banked: rowBanked(rows[i]!, bankedChains) }));
  const labelTones: LabelTones = {};
  for (const key of cards.flatMap((c) => (c.label ? [labelKey(c.label)] : [])).sort()) {
    const tone = o.labelTones?.[key];
    if (tone) labelTones[key] = tone;
  }
  const body = { api: DAY_CARDS_API, date, unitsView, money, cards, labelTones };
  return { ...body, stamp: hash(JSON.stringify(body)) };
}
