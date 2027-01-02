// BT-169: what the rail at the right of the bets table says: the app's day in money, its games with the bets on each, and
// one bet's row in full. Pure; src/components/DayRail.tsx draws it, from what the page already loaded.

import { findNbaGame, markGameKey, teamOf, type NbaGame, type NbaSchedule } from './boxScore';
import { countRows, type BetRow } from './dutch';
import { gameMatchKey } from './gamesInvolved';
import { ownProfit, ownStake, profit, winReturn } from './money';
import { matchOf, type SlateMatch } from './mySlate';
import { addDays, formatGameDay } from './dates';
import { appDay, rambleDay } from './ramble';
import { chainAsBet, chainLegs, chainsOf, chainSummary, isLadder } from './rollover';
import { ownResult, singlesOf } from './rungParts';
import { onlyBet } from './shotRow';
import { displayGame } from './table';
import { teamNights, slateTv, type TeamNights } from './teamNights';
import { gameSeparator, gameTeams, isFootball, splitGames, type NameCasing } from './tidy';
import { MONEY, type Bet, type Leg, type Money } from './types';
import { asUnitBets, perUnit } from './units';
import { tabBets, tabDays } from './view';

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * What a chain with a bet in play makes if that bet wins and the money is taken: its payout less the money put in. BT-186:
 * of a ladder's dutch one side wins, the one that pays most.
 */
export function chainIfWon(raw: Bet[], all: Bet[] = raw): number {
  const misses = chainMisses(raw);
  const won = raw.map((b): Bet => (misses.has(b.id) ? { ...b, result: 'lost' } : b.result === 'pending' ? { ...b, result: 'won', banked: false, ...(b.ladder ? { ladder: { ...b.ladder, taken: true } } : {}) } : b));
  return chainSummary(won, all).profit;
}

/** The splits of a ladder's dutch that `chainIfWon` counts as lost (their ids). */
export function chainMisses(raw: Bet[]): Set<string> {
  const misses = new Set<string>();
  if (isLadder(raw))
    for (const leg of chainLegs(raw)) {
      // BT-197: one whose own part is in already waits for the single legs only: it pays too
      const singles = singlesOf(leg).length > 0;
      const waiting = leg.filter((b) => b.result === 'pending' && !(singles && ownResult(b, leg) !== 'pending')).sort((a, b) => winReturn(b) - winReturn(a));
      for (const b of waiting.slice(1)) misses.add(b.id);
    }
  return misses;
}

export interface MoneyAmounts {
  /** What the pending bets have on them; a rollover or ladder counts its own first stake, as everywhere. */
  stake: number;
  /** What they make if every one of them wins (a bonus bet: its winnings only). */
  ifAllWin: number;
  /** What the settled bets made so far. */
  soFar: number;
}

export interface DayMoney extends MoneyAmounts {
  money: Money;
  pending: boolean;
  settled: boolean;
  /** The same in units, when every bet of this money has a unit size. */
  units: MoneyAmounts | null;
}

/** What the day's money counts as one: a bet (a dutch's split is one), or a whole rollover or ladder. */
export interface MoneyItem extends MoneyAmounts {
  bets: Bet[];
  pending: boolean;
}

/** The items a day's money is the sum of, always in the same order for the same bets: the figures and the lists behind them (BT-323) both read it. */
export function moneyItems(bets: Bet[]): MoneyItem[] {
  const out: MoneyItem[] = [];
  const add = (of: Bet[], one: Bet, ifWon: () => number) => {
    const pending = one.result === 'pending';
    out.push({ bets: of, pending, stake: pending ? ownStake(one) : 0, ifAllWin: pending ? ifWon() : 0, soFar: pending ? 0 : profit(one) });
  };
  for (const b of bets) if (!b.rolloverId) add([b], b, () => profit({ ...b, result: 'won' }));
  for (const chain of chainsOf(bets).values()) {
    // money banked, waiting for its next bet: nothing of it is in play today
    if (chainSummary(chain, bets).outcome === 'open') continue;
    add(chain, chainAsBet(chain, bets), () => chainIfWon(chain, bets));
  }
  return out;
}

function amounts(bets: Bet[]): MoneyAmounts & { pending: boolean; settled: boolean } {
  const items = moneyItems(bets);
  const sum = (k: keyof MoneyAmounts) => round2(items.reduce((s, x) => s + x[k], 0));
  return { stake: sum('stake'), ifAllWin: sum('ifAllWin'), soFar: sum('soFar'), pending: items.some((x) => x.pending), settled: items.some((x) => !x.pending) };
}

/** The bets under a day on the All tab, each once. */
export const betsOfDay = (bets: Bet[], date: string): Bet[] => tabBets(tabDays(bets, 'all', date).filter((d) => d.date === date));

/** The bets of a day counted under each kind of money: a ladder that began on bonus money goes on in real money, but it is one bet, of its first bet's kind. */
export function byKind(bets: Bet[]): (money: Money) => Bet[] {
  const kindOf = new Map<string, Money>([...chainsOf(bets)].map(([id, chain]) => [id, chainSummary(chain).bets[0]!.money]));
  return (money) => bets.filter((b) => (b.rolloverId ? kindOf.get(b.rolloverId) : b.money) === money);
}

/** A day's money, one entry per kind in use, never added together. `bets`: the day's (betsOfDay). */
export function dayMoney(bets: Bet[]): DayMoney[] {
  const kind = byKind(bets);
  return MONEY.flatMap((money) => {
    const mine = kind(money);
    const a = amounts(mine);
    if (!a.pending && !a.settled) return [];
    const u = asUnitBets(mine);
    return [{ money, ...a, units: u && perUnit<MoneyAmounts>(amounts(u.bets), u.per, ['stake', 'ifAllWin', 'soFar']) }];
  });
}

export interface RailSide extends TeamNights {
  name: string;
  tricode: string;
}

/** BT-179: an NBA game's two teams as its name has them, each with its nights, and its national TV ('' = none). */
export interface RailNba {
  /** The NBA's id of the game. */
  id: string;
  sides: [RailSide, RailSide];
  tv: string;
}

/** BT-191: the sports the list has games of with no bet on them, each hidden with its chip. */
export const RAIL_SPORTS = ['NBA', 'Football'] as const;
export type RailSport = (typeof RAIL_SPORTS)[number];

export interface RailGame {
  key: string;
  name: string;
  /** The start (UTC ISO); '' when it is not known. */
  start: string;
  /** Bets on it, a dutch or a rollover counted once. */
  bets: number;
  /** Null for another sport: its games are listed only with a bet. */
  sport: RailSport | null;
  /** Null for a game that is not in the NBA schedule. */
  nba: RailNba | null;
  /** footykit's id of a starred match. */
  match?: string;
}

const startOf = (g: NbaGame | null, schedule: NbaSchedule) => (g && schedule.games.find((x) => x[0] === g.id)?.[4]) || '';

function nbaOf(g: NbaGame | null, name: string, schedule: NbaSchedule, index: Map<string, string>): RailNba | null {
  if (!g) return null;
  const side = (team: string): RailSide => {
    const tricode = teamOf(index, team)!;
    return { name: team, tricode, ...teamNights(schedule, g.id, tricode) };
  };
  const [a, b] = gameTeams(name) as [string, string];
  return { id: g.id, sides: [side(a), side(b)], tv: slateTv(schedule.games.find((x) => x[0] === g.id)?.[5]) };
}

/**
 * Every game of a day: the ones with a bet, the rest of the NBA's, and the rest of footykit's My Slate (BT-191: never the
 * whole football day), by start time; a start not known goes last.
 */
export function railGames(date: string, bets: Bet[], schedule: NbaSchedule, index: Map<string, string>, names?: NameCasing, slate: SlateMatch[] = []): RailGame[] {
  const mine = bets.filter((b) => (b.gameDate || b.placedDate) === date);
  const listed = new Set<SlateMatch>();
  const games = rambleDay(date, { bets: mine, schedule, names }).games.map((g): RailGame => {
    const football = isFootball(g.sport);
    const nba = football ? null : findNbaGame(schedule, index, g.name, date);
    const match = football || (!nba && !g.sport) ? matchOf(g.name, slate) : undefined;
    if (match) listed.add(match);
    return {
      key: g.key,
      name: g.name,
      start: match?.start ?? startOf(nba, schedule),
      sport: football || match ? 'Football' : nba ? 'NBA' : null,
      bets: g.hasBet ? countRows(mine.filter((b) => b.legs.some((l) => gameMatchKey(l.game) === g.key))).count : 0,
      nba: nbaOf(nba, g.name, schedule, index),
      ...(match && { match: match.id }),
    };
  });
  const rest = slate.filter((m) => !listed.has(m)).map((m): RailGame => ({ key: m.key, name: m.name, start: m.start, sport: 'Football', bets: 0, nba: null, match: m.id }));
  return [...games, ...rest].sort((a, b) => (a.start && b.start ? a.start.localeCompare(b.start) : a.start ? -1 : b.start ? 1 : 0));
}

/** BT-192: a team's line in the list, with that team's own marks. */
export interface RailLine extends RailSide {
  /** The NBA's id of the game ('' = not an NBA game), for its marks' pop-ups. */
  game: string;
  /** What stands before the name: "@" ("x" in football) on the second line. */
  before: string;
}

/** BT-192: a game's two lines, in the order of its name; none when it does not name two teams. */
export function railLines(g: Pick<RailGame, 'name' | 'sport' | 'nba'>): RailLine[] {
  const sides = g.nba?.sides ?? gameTeams(g.name).map((name): RailSide => ({ name, tricode: '', b2b: [], threeInFour: null, rest: null }));
  return sides.map((s, i) => ({ ...s, game: g.nba?.id ?? '', before: i ? gameSeparator(g.sport ?? '').trim() : '' }));
}

export interface RailChip {
  sport: RailSport;
  on: boolean;
  /** The games it takes away now. */
  hidden: number;
}

/** BT-191: the list without the hidden sports, and a chip per sport in it. A game with a bet is never hidden. */
export function shownGames(games: RailGame[], hidden: RailSport[]): { games: RailGame[]; chips: RailChip[] } {
  const gone = (g: RailGame) => !g.bets && !!g.sport && hidden.includes(g.sport);
  return {
    games: games.filter((g) => !gone(g)),
    chips: RAIL_SPORTS.filter((s) => games.some((g) => g.sport === s)).map((sport) => ({ sport, on: !hidden.includes(sport), hidden: games.filter((g) => g.sport === sport && gone(g)).length })),
  };
}

export interface BetGame {
  /** What its marks go by (`GameMark.game`). */
  key: string;
  name: string;
  start: string;
  /** Its game day: the app's day of its start, else the bet's game date. */
  day: string;
  /** The NBA's id, when it is in the schedule. */
  id: string | null;
}

/** What a bet says of when its games are; a skipped bet says it too. */
export type Dated = Pick<Bet, 'gameDate' | 'placedDate'> & { legs: Pick<Leg, 'game' | 'sport'>[] };

/** The games a row's bets are on, each once. */
export function betGames(bets: Dated[], schedule: NbaSchedule, index: Map<string, string>, names?: NameCasing): BetGame[] {
  const out = new Map<string, BetGame>();
  for (const b of bets)
    for (const l of b.legs)
      for (const game of splitGames(l.game)) {
        const key = markGameKey(game);
        if (!key || out.has(key)) continue;
        const nba = gameTeams(game).length === 2 ? findNbaGame(schedule, index, game, b.gameDate) : null;
        const start = startOf(nba, schedule);
        out.set(key, { key, name: displayGame(game, l.sport, names), start, day: gameDayOf(start, b.gameDate || b.placedDate), id: nba?.id ?? null });
      }
  return [...out.values()];
}

/**
 * BT-378: a bet with a game on this day: the day its row says (`gameDayOf`), so a bet over two nights is on both. With no game
 * named it goes by its game date, and with no game date by the day it was placed.
 */
export function isOnDay(b: Dated, date: string, schedule: NbaSchedule, index: Map<string, string>): boolean {
  const saved = b.gameDate || b.placedDate;
  // a game is looked for a day around the saved one at most (findNbaGame): every other bet is passed over at once
  if (saved < addDays(date, -1) || saved > addDays(date, 1)) return false;
  const games = betGames([b], schedule, index);
  return games.length ? games.some((g) => g.day === date) : saved === date;
}

/** The row a key of the table names ("bet:<id>", a dutch's split too, "dutch:<id>", "rollover:<id>"); null once it is gone. */
export function rowOfKey(key: string | null, bets: Bet[]): BetRow | null {
  if (!key) return null;
  const at = key.indexOf(':');
  const kind = key.slice(0, at);
  const id = key.slice(at + 1);
  if (kind === 'bet') {
    const bet = bets.find((b) => b.id === id);
    return bet ? { kind, bet } : null;
  }
  const mine = bets.filter((b) => (kind === 'dutch' ? b.dutchId : b.rolloverId) === id);
  if (!mine.length) return null;
  if (kind === 'dutch') return { kind, dutchId: id, bets: mine };
  // BT-148: a rollover with one bet is that bet's row
  const only = onlyBet(mine);
  return only ? { kind: 'bet', bet: only } : { kind: 'rollover', rolloverId: id, bets: mine };
}

/** What a bet or a chain still in play makes if it wins; null for a dutch (dutchIfs says it split by split) and once settled. */
export function toWin(r: BetRow, all: Bet[]): number | null {
  if (r.kind === 'bet') return r.bet.result === 'pending' ? ownProfit({ ...r.bet, result: 'won' }) : null;
  return r.kind === 'rollover' && chainSummary(r.bets, all).outcome === 'pending' ? chainIfWon(r.bets, all) : null;
}

/** "20:30" on this computer's clock; '' when not known. */
export const startTime = (iso: string) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '');

/** BT-177: has a game with this start begun (on or over); false when the start is not known. */
export const hasStarted = (iso: string, now: number) => !!iso && Date.parse(iso) <= now;

/** BT-177: a bet's line: "21:00" before its game, "started 14:15" once it is on or over; '' when the start is not known. */
export const startText = (iso: string, started: boolean) => (iso ? `${started ? 'started ' : ''}${startTime(iso)}` : '');

/** BT-271: the day a game is on: the app's day of its start (one at 00:30 is the night before's), else the game date typed. */
export const gameDayOf = (start: string, gameDate: string) => (start ? appDay(Date.parse(start)) : gameDate);

/** BT-271: "Sun 27 Dec · 17:30": a game's day, always, and what is known of its start. */
export const whenText = (day: string, start: string, today?: string) => [formatGameDay(day, today), start].filter(Boolean).join(' · ');

/** BT-177: when a row's first game starts, and each game's own start for the tooltip when there are several; null when none is known. */
export function firstStart(games: Pick<BetGame, 'name' | 'start'>[]): { start: string; title: string } | null {
  const known = games.filter((g) => g.start).sort((a, b) => a.start.localeCompare(b.start));
  if (!known.length) return null;
  return { start: known[0]!.start, title: known.length > 1 ? `The first game's start. ${known.map((g) => `${g.name} ${startTime(g.start)}`).join(', ')}` : "The game's start" };
}
