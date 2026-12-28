// BT-277: a game belongs to the app's day of its start (`appDay`: it ends at 05:00), so 00:30 is the night before's. What a
// form's Game date is set to, what stands under the box, and the bets saved a day late. Pure.

import { findNbaGame, type NbaSchedule } from './boxScore';
import { formatDayMonth, todayISO } from './dates';
import { linksFor, type GameLink } from './gameLinks';
import type { SlateMatch } from './mySlate';
import { normalize } from './normalize';
import { APP_TIME_ZONE, appDay, localDay } from './ramble';
import { gameTeams, isFootball, splitGames } from './tidy';
import type { Bet } from './types';
import { watchGames, type Watched, type WatchedChanges } from './watched';

export interface Night {
  /** The app's day of the start. */
  day: string;
  /** UTC ISO. */
  start: string;
}

interface Found {
  schedule: NbaSchedule;
  teams: Map<string, string>;
  /** The starred football matches of the days around, nearest day first. */
  matches?: SlateMatch[];
}

const HOUR = new Intl.DateTimeFormat('en-GB', { timeZone: APP_TIME_ZONE, hour: '2-digit', minute: '2-digit' });

/** The start of a game near a day; '' when it is not found, or its hour is not known. */
function startNear(game: string, sport: string, date: string, { schedule, teams, matches = [] }: Found): string {
  if (isFootball(sport)) {
    // both teams: over several days one is not enough to know the match by
    const sides = gameTeams(game).map(normalize);
    return (sides.length === 2 && matches.find((m) => m.start && sides.every((s) => m.teams.includes(s)))?.start) || '';
  }
  const id = findNbaGame(schedule, teams, game, date)?.id;
  return (id && schedule.games.find((g) => g[0] === id)?.[4]) || '';
}

/** The night some games are on: the last one's, when they are on several (a combination is played when its last leg is). */
export function nightOf(games: { game: string; sport: string }[], date: string, found: Found): Night | null {
  const nights = games
    .flatMap((g) => splitGames(g.game).map((game) => startNear(game, g.sport, date, found)))
    .filter((s) => s && !Number.isNaN(Date.parse(s)))
    .map((start): Night => ({ day: appDay(Date.parse(start)), start }));
  const day = nights.map((n) => n.day).sort().at(-1);
  // the latest of that night: the one the line under the box is about
  return nights.filter((n) => n.day === day).sort((a, b) => a.start.localeCompare(b.start)).at(-1) ?? null;
}

/** "starts 00:30 on 27 Dec, counts as 26 Dec"; '' for a game that starts before midnight. */
export function nightText(n: Night | null, today: string = todayISO()): string {
  if (!n) return '';
  const t = Date.parse(n.start);
  const on = localDay(t);
  return on === n.day ? '' : `starts ${HOUR.format(new Date(t))} on ${formatDayMonth(on, today)}, counts as ${formatDayMonth(n.day, today)}`;
}

export interface LateBet<T> {
  bet: T;
  night: Night;
}

/**
 * The bets saved a day late: the Game date is the calendar day of a game that belongs to the night before. Only when every
 * game the bet names is in the NBA schedule, and none is on a later night.
 */
export function lateBets<T extends Pick<Bet, 'legs' | 'gameDate'>>(bets: T[], schedule: NbaSchedule, teams: Map<string, string>): LateBet<T>[] {
  // the calendar days with such a game: every other bet is passed over at once
  const days = new Set<string>();
  for (const [, , , , start] of schedule.games) {
    const t = start ? Date.parse(start) : NaN;
    if (!Number.isNaN(t) && appDay(t) !== localDay(t)) days.add(localDay(t));
  }
  if (!days.size) return [];
  return bets.flatMap((bet) => {
    if (!days.has(bet.gameDate)) return [];
    const games = bet.legs.flatMap((l) => splitGames(l.game).map((game) => ({ game, sport: l.sport })));
    if (!games.every((g) => startNear(g.game, g.sport, bet.gameDate, { schedule, teams }))) return [];
    const night = nightOf(games, bet.gameDate, { schedule, teams });
    return night && night.day < bet.gameDate && localDay(Date.parse(night.start)) === bet.gameDate ? [{ bet, night }] : [];
  });
}

/** The bets as the "Tonight" panel counts them: one saved a day late is on its game's night. Never saved. */
export function onTheirNights(bets: Bet[], schedule: NbaSchedule, teams: Map<string, string>): Bet[] {
  const late = new Map(lateBets(bets, schedule, teams).map((l) => [l.bet.id, l.night.day]));
  return late.size ? bets.map((b) => (late.has(b.id) ? { ...b, gameDate: late.get(b.id)! } : b)) : bets;
}

/** What is kept by game and day goes with the bets moved: the "watched" marks and the pasted links their nights do not have. */
export function movedMarks(late: LateBet<Bet>[], watched: Watched, links: GameLink[]): { watched: WatchedChanges; links: GameLink[] } {
  const marks: WatchedChanges = {};
  const moved = new Map<string, GameLink>();
  for (const { bet, night } of late) {
    const there = watchGames([{ ...bet, gameDate: night.day }]);
    watchGames([bet]).forEach((g, i) => {
      const to = there[i]?.key;
      if (to && watched[g.key] !== undefined && watched[to] === undefined) marks[to] = watched[g.key]!;
    });
    for (const game of bet.legs.flatMap((l) => [l.game, ...splitGames(l.game)])) {
      const has = linksFor(links, game, night.day);
      for (const l of linksFor(links, game, bet.gameDate)) if (!has.some((h) => h.site === l.site)) moved.set(`${l.game}|${night.day}|${l.site}`, { ...l, date: night.day });
    }
  }
  return { watched: marks, links: [...moved.values()] };
}
