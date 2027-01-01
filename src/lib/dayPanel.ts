// BT-91: the Calendar's day panel. A day holds the rows the Bets table puts under it (`rowDate`: game day, a dutch on
// its earliest day, a rollover on its newest), as the calendar cell counts them; its cards are the ones "Copy cards"
// and the whiteboard's betkit draw for that day (`dayRows`, src/lib/dayCards.ts). Pure: the panel only draws this.

import { CARD_GAP, CARD_WIDTH } from './cardLayout';
import { drawnCards, gameOf, type BetCard, type CardOptions } from './cards';
import { dayRows, rowResult } from './dayCards';
import { gameGroups, orderRows, type DayOrder, type GameHead, type OrderContext } from './dayOrder';
import { chainDutchIds, dutchWithShots, groupRows, type BetRow } from './dutch';
import { formatDayMonth } from './dates';
import { rungNames } from './dutchName';
import { formatMoney, profitMoney } from './money';
import { bankedItems, chainLegs, chainsOf, chainSummary, isLadder, type BankedItem } from './rollover';
import { rowDate } from './table';
import type { Bet } from './types';
import { formatUnits } from './units';

export { dayRows };

// BT-119: the panel is a tall drawer on the right of the window, as wide as its card columns, never scrolling sideways.

/** Room around the cards inside the panel, and kept for its scrollbar (always reserved) and borders, in CSS px. */
export const PANEL_PAD = 12;
export const PANEL_GUTTER = 20;
/** How much of the calendar a 3-column panel must leave in view. */
const LEAVE = 400;

/** The panel's width for this many card columns. */
export const panelWidth = (columns: number) => columns * CARD_WIDTH + (columns - 1) * CARD_GAP + 2 * PANEL_PAD + PANEL_GUTTER;

/** As many columns as fit (2 or 3), never more than there are cards (at least 1; 2 for an empty day). */
export function panelColumns(windowWidth: number, cards: number): number {
  const fit = windowWidth >= panelWidth(3) + LEAVE ? 3 : 2;
  return cards === 0 ? 2 : Math.max(1, Math.min(fit, cards));
}

/** BT-314: the panel's two looks. */
export const PANEL_LOOKS = ['rows', 'cards'] as const;
export type PanelLook = (typeof PANEL_LOOKS)[number];
export const readLook = (v: unknown): PanelLook => (v === 'cards' ? 'cards' : 'rows');

/** The panel's width with rows: as wide as they read well, leaving the calendar in view where there is room for both. */
export const rowsWidth = (windowWidth: number) => Math.min(windowWidth, Math.max(880, Math.min(1040, windowWidth - LEAVE)));

export interface PanelRow {
  row: BetRow;
  settled: boolean;
  /** What it made or lost (the Bets table's profit, BT-99's rules); 0 while open. */
  net: number;
}

/** The day's rows for the panel, in the Bets page's order. `all` finds the rest of their groups. */
export function panelRows(bets: Bet[], date: string, all: Bet[]): PanelRow[] {
  return dayRows(bets, date).map((row) => ({ row, ...rowResult(row, all) }));
}

/** A settled card's net: "+H$ 560,00" / "-R$ 1.000,00" (a bonus card's winnings are real), units in the units view. */
export function netText(row: BetRow, net: number, unitsView: boolean): string {
  const bets = row.kind === 'bet' ? [row.bet] : row.bets;
  const size = bets[0]!.unitSize;
  if (unitsView && size && size > 0 && bets.every((b) => b.unitSize === size)) return formatUnits(net / size, true);
  return formatMoney(net, profitMoney(bets[0]!.money), true);
}

/** What a card says at the right of its stake: what it made or lost, and what is banked for its next bet. */
export interface CardAmounts {
  /** `note` (BT-366): where that money is counted, when it is not on this row; `title`: on its hover. */
  net?: { value: number; text: string; note?: { text: string; title: string } };
  /** "3,4u banked": the money waiting, stake included, so never signed. */
  banked?: string;
}

/** BT-366: under the net of a shot that started from a dutch split. */
const IN_DUTCH = { text: 'in its dutch', title: 'Counted in the dutch it started from' };

const bankedText = (items: BankedItem[], unitsView: boolean) =>
  items.map((it) => (unitsView && it.unitSize ? formatUnits(it.amount / it.unitSize) : formatMoney(it.amount, it.money))).join(' + ') + ' banked';

/**
 * A card's amounts. Settled: its net; a closed shot that started from a dutch split has its own net too, and says where
 * that money is counted (its dutch's card: `rowResult`, whose 0 is what every total adds). An open shot: what is banked. A dutch whose own bets are all settled but whose shot is not:
 * the net of the splits that did not roll, as the day's net counts them, and what the shot has banked. A bet, dutch or shot
 * still to settle, and a ladder between two rungs: nothing. `times` (BT-364): two identical bets drawn as one: both added up.
 */
export function cardAmounts({ row, settled, net }: PanelRow, all: Bet[], unitsView: boolean, times = 1): CardAmounts {
  if (settled) {
    const inDutch = row.kind === 'rollover' && row.bets.some((b) => b.dutchId && !chainDutchIds(all).has(b.dutchId));
    const value = (inDutch ? chainSummary(row.bets, all).profit : net) * times;
    return { net: { value, text: netText(row, value, unitsView), ...(inDutch ? { note: IN_DUTCH } : {}) } };
  }
  if (row.kind === 'bet' || row.bets.some((b) => b.result === 'pending')) return {};
  const shots = row.kind === 'rollover' ? [row.bets] : [...chainsOf(all).values()].filter((c) => c.some((b) => b.dutchId === row.dutchId));
  const items = bankedItems(shots.flat()).map((it) => ({ ...it, amount: it.amount * times }));
  const out: CardAmounts = items.length ? { banked: bankedText(items, unitsView) } : {};
  if (row.kind === 'dutch' && row.bets.some((b) => !b.rolloverId)) {
    const value = dutchWithShots(row.bets, shots).profit * times;
    out.net = { value, text: netText(row, value, unitsView) };
  }
  return out;
}

/** BT-348: a piece of a rollover's name or games. `day`: it is of another day than the panel's, that one ("18 Dec"): drawn muted. */
export interface DayPart {
  text: string;
  day?: string;
}
export interface DayWords {
  /** Absent when he named the rollover himself: that name stands. */
  title?: DayPart[];
  game: DayPart[];
}

/**
 * BT-348: a rollover on the panel of `date`: its bets played that day first, then the others, each with its day. Null when
 * there is nothing to put first: any other row (a ladder too), or every bet on that day. Its lines, and the Bets page, keep
 * the order the bets were made in (BT-89).
 */
export function dayWords(row: BetRow, date: string, o: CardOptions = {}): DayWords | null {
  if (row.kind !== 'rollover' || isLadder(row.bets)) return null;
  const names = rungNames(row.bets, o.dutchNotes, o.names);
  const legs = chainLegs(row.bets).map((bets, i) => ({ bets, name: names[i]!, days: bets.map((b) => b.gameDate || b.placedDate).sort() }));
  const here = legs.filter((l) => l.days.includes(date));
  const rest = legs.filter((l) => !here.includes(l));
  if (!here.length || !rest.length) return null;
  const game: DayPart[] = [];
  const add = (p: DayPart) => p.text && !game.some((g) => g.text === p.text && g.day === p.day) && game.push(p);
  add({ text: gameOf(here.flatMap((l) => l.bets), o.names) });
  for (const l of rest) add({ text: gameOf(l.bets, o.names), day: formatDayMonth(l.days[0]!) });
  if (o.dutchNotes?.[row.rolloverId]?.name?.trim()) return { game };
  return { title: [...here.map((l) => ({ text: l.name })), ...rest.map((l) => ({ text: l.name, day: formatDayMonth(l.days[0]!) }))], game };
}

/** BT-314: a bet as a row of the panel: what its card says and the card's amounts. */
export interface PanelLine {
  row: PanelRow;
  card: BetCard;
  amounts: CardAmounts;
  /** BT-348: a rollover's words with this day's bets first; null: the card's own. */
  words: DayWords | null;
  /** The line over a game's first bet, with the order on "By game". */
  head?: GameHead;
}

/** The day's rows in the order picked, two identical bets as one. */
export function panelLines(rows: PanelRow[], date: string, all: Bet[], order: DayOrder, ctx: OrderContext, o: CardOptions = {}): PanelLine[] {
  const own = rows.map((r) => r.row);
  const groups: { head?: GameHead; rows: BetRow[] }[] = order === 'game' ? gameGroups(own, ctx) : [{ rows: orderRows(own, order, date, ctx) }];
  return groups.flatMap((g) =>
    drawnCards(g.rows, { ...o, all }).map(({ row: drawn, card }, i) => {
      const row = rows.find((r) => r.row === drawn)!;
      return { row, card, words: dayWords(drawn, date, o), amounts: cardAmounts(row, all, !!o.unitsView, card.times), ...(i === 0 && g.head ? { head: g.head } : {}) };
    }),
  );
}

/** Every day that has a bet, oldest first ("YYYY-MM-DD"). */
export function betDays(bets: Bet[]): string[] {
  return [...new Set(groupRows(bets).map(rowDate))].sort();
}

/** The day with bets before (-1) or after (+1) this one; null when there is none. `date` need not have bets. */
export function stepDay(days: string[], date: string, delta: -1 | 1): string | null {
  if (delta < 0) {
    for (let i = days.length - 1; i >= 0; i--) if (days[i]! < date) return days[i]!;
    return null;
  }
  return days.find((d) => d > date) ?? null;
}

/** The Bets page with this day's bets and one card's row selected (a card's key is its row key). */
export const cardHref = (date: string, key: string) => `/?day=${date}&sel=${encodeURIComponent(key)}`;

/** BT-92: the small buttons at the bottom of a calendar day. */
export type DayButton = 'nba' | 'football' | 'board' | 'note' | 'bets';

/**
 * Which buttons a day gets: a day with bets has its Slate (NBA and football, BT-48's two targets), its whiteboard page
 * (BT-46; bettracker cannot see gauntlet's pages, so it is offered on every day with bets) and its bet count (opens the
 * panel); a day with a note (BT-93) has the Note button, with or without bets.
 */
export function dayButtons(bets: number, hasNote: boolean): DayButton[] {
  const out: DayButton[] = bets > 0 ? ['nba', 'football', 'board'] : [];
  if (hasNote) out.push('note');
  if (bets > 0) out.push('bets');
  return out;
}

/** "3 bets"; a day with nothing but ladders says those (BT-251: a ladder is not in the count). */
export const betCountText = (n: number, ladders = 0) => (n || !ladders ? `${n} ${n === 1 ? 'bet' : 'bets'}` : `${ladders} ${ladders === 1 ? 'ladder' : 'ladders'}`);
