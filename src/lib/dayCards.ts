// BT-81: one day's bet cards as one small answer, for the gauntlet whiteboard's widget. The cards are the ones "Copy
// cards" (BT-75) builds for that day, but a bet logged twice is two of them here (BT-278): the All tab's rows of the day (view.ts) through betCards (cards.ts). Pure: the
// server reads only what this needs (readDay in server/db.ts) and the route answers it.

import { DAY_CARDS_API } from '../betkit/api';
import { teamIndex, type NbaSchedule } from './boxScore';
import { withNotes, type WithNotes } from './cardNotes';
import { gameOf, isBankedWin, rowCards, type BetCard } from './cards';
import { chainDutchIds, dutchSummary, dutchWithShots, type BetRow } from './dutch';
import type { DutchNotes } from './dutchNotes';
import { gameFinder, plannedOn, rowLegs, type DayPlan, type GameLeg, type PlannedOnDay } from './gameLegs';
import { tonesFor, type LabelTones } from './labelTone';
import { withLadderWins } from './ladderMoney';
import type { LadderSeed } from './ladderSeed';
import { ladderStatus, type LadderStatus } from './ladderStatus';
import { profit, type MoneyScope } from './money';
import { pickMarks } from './pickMarks';
import { bankedItems, chainPending, chainsOf, chainSummary, isLadder } from './rollover';
import type { SameNames } from './sameNames';
import { byMoney } from './scope';
import { stampOf } from './stamp';
import type { NameCasing } from './tidy';
import type { Bet } from './types';
import { tabDays } from './view';

/** Changes when the answer's shape changes in a way an older reader cannot draw (kept with the betkit's own version). */
export { DAY_CARDS_API };

/**
 * BT-99: a card of the day's answer: what "Copy cards" draws, plus how it came out (gauntlet's daily plus / minus).
 * BT-145: its `kind` says what it is (a ladder's rungs are the lines of a "ladder" card), and each of its `lines` is a
 * piece with its own `text`, `game` and `result`; a single bet has no lines (the card's own title and game).
 * BT-158: and its Pre and Post notes and confidence, with what saves a note back (cardNotes.ts).
 */
export interface DayCard extends WithNotes {
  /** False while the card is pending: a bet still to settle, a rollover or ladder still open. */
  settled: boolean;
  /**
   * What it won (+) or lost (−), in the card's `money`, as the Bets table's profit; 0 while not settled. A bonus card's
   * net is its real winnings (BT-33: a loss costs no real money). A dutch whose splits started rollover shots carries
   * the whole block (dutch + shots, the table's "one bet" row); those shots' own cards carry 0, so the day adds up once.
   * BT-278: a bet logged twice is two cards (`twice`), each with its own.
   */
  net: number;
  /** BT-239: a ladder's own status and, per game, its bet there; absent on every other card. The card's `pill` says the status too, for a reader from before it. */
  ladder?: LadderStatus;
  /**
   * BT-145: won, and the money is banked, waiting for its next bet: an open shot, as on the Banked tab (never a ladder),
   * or a won dutch with a split in one. A shot whose next bet is being played is not banked any more.
   */
  banked: boolean;
  /** BT-244: every leg of it apart, each with its own game and result: which part is on which game. */
  legs: GameLeg[];
}

/**
 * A ladder, rollover or dutch that had a bet on the day asked but is listed under a later one (it sits where its newest bet
 * is, `rowDate`): as it is now, its `game` only the games of that day's bets. It is not one of the day's cards: nothing
 * adds it up, and it has no net. For gauntlet's Slate, which marks a game's bets on the game's own day (GT-106).
 */
export interface MovedCard extends BetCard {
  settled: boolean;
  banked: boolean;
  /** BT-239: as `DayCard.ladder`. */
  ladder?: LadderStatus;
  /** BT-244: as `DayCard.legs`: all of them, the other days' too (each says its `day`). */
  legs: GameLeg[];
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
  /** What had a bet on this day and is a card of a later day. */
  movedOn: MovedCard[];
  /** BT-244: the picks on the plan for this day, whatever the money asked for: no card, and nothing adds them up. */
  planned: PlannedOnDay[];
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
  /** BT-244: the plan, and the schedule its games and the legs' are found in; left out = none. */
  plan?: DayPlan;
  schedule?: NbaSchedule;
  /** The names he joined, for BT-339's marks. */
  sameNames?: SameNames;
}

/** The Bets table's rows under this day on the All tab, in its order: what the day header's "Copy cards" copies. */
export const dayRows = (bets: Bet[], date: string): BetRow[] => tabDays(bets, 'all', date).find((d) => d.date === date)?.rows ?? [];

/** The rows with a bet on this day that sit under another day (a ladder that went on). */
export const movedRows = (bets: Bet[], date: string): BetRow[] =>
  tabDays(bets, 'all', date).filter((d) => d.date !== date).flatMap((d) => d.rows).filter((r) => onDay(r, date).length > 0);
const onDay = (r: BetRow, date: string): Bet[] => (r.kind === 'bet' ? [r.bet] : r.bets).filter((b) => (b.gameDate || b.placedDate) === date);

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

export function dayCards(date: string, input: DayCardsInput): DayCards {
  // BT-138: a dutch's win that went to a ladder is the ladder's, as on the Bets page
  const o = { ...input, bets: withLadderWins(input.bets, input.ladderSeeds) };
  const unitsView = !!o.unitsView;
  const money = o.money ?? 'real';
  // as the Bets page: the rows are those of the money shown, a shot's dutch is looked up among every bet
  const shown = byMoney(o.bets, money);
  const rows = dayRows(shown, date);
  const bankedChains = new Set(bankedItems(o.bets).map((it) => it.rolloverId));
  // BT-339: of the day's own bets only: the server reads no other day whole
  const marks = pickMarks(o.bets.filter((b) => (b.gameDate || b.placedDate) === date), teamIndex(o.schedule?.teams), o.sameNames);
  const options = { unitsView, names: o.names, dutchNotes: o.dutchNotes, all: o.bets, bankedChains, marks };
  const ladderOf = (r: BetRow): { ladder?: LadderStatus } => (r.kind === 'rollover' && isLadder(r.bets) ? { ladder: ladderStatus(chainSummary(r.bets, o.bets), o.names, unitsView) } : {});
  const nba = gameFinder(o.schedule);
  const cards: DayCard[] = rowCards(rows, options).map(({ card, row }) => ({ ...withNotes(card, row, o.bets, o.dutchNotes), ...rowResult(row, o.bets), banked: rowBanked(row, bankedChains), ...ladderOf(row), legs: rowLegs(row, nba, o.names) }));
  const moved = movedRows(shown, date);
  const movedOn: MovedCard[] = rowCards(moved, options).map(({ card, row }) => ({ ...card, game: gameOf(onDay(row, date), o.names), settled: rowResult(row, o.bets).settled, banked: rowBanked(row, bankedChains), ...ladderOf(row), legs: rowLegs(row, nba, o.names) }));
  const labelTones = tonesFor(cards.map((c) => c.label), o.labelTones);
  const planned = o.plan ? plannedOn(date, o.plan, nba, o.names) : [];
  const body = { api: DAY_CARDS_API, date, unitsView, money, cards, movedOn, planned, labelTones };
  return { ...body, stamp: stampOf(JSON.stringify(body)) };
}
