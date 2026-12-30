// BT-326: which meeting of the season an NBA game is ("G2/4") and the two teams' other ones, for the chip of the "Tonight"
// list and its pop-up. What counts as a meeting is the private calendarkit's rule (its src/data/series.ts): regular-season
// games only, the NBA Cup's too but for its final; change it there first. Pure, from the schedule already loaded.

import type { NbaSchedule } from './boxScore';
import { gameDayOf } from './dayRail';
import type { Bet } from './types';
import { legsGames, watchKey } from './watched';

export interface Meeting {
  /** The NBA's id of the game. */
  id: string;
  /** The app's day it is on. */
  day: string;
  /** Tricodes. */
  away: string;
  home: string;
  /** "110-118", away first, once it is final. */
  score: string;
  /** The game's key on that day (watched.ts), which finds the bets on it however they were typed. */
  key: string;
}

export interface Meetings {
  /** This game is meeting `n` of `of`. */
  n: number;
  of: number;
  /** Newest first. */
  earlier: Meeting[];
  /** The next one first. */
  later: Meeting[];
}

/** The NBA's ids of the regular season; the Cup's final (006), play-in, playoffs and preseason have others. */
const counts = (id: string) => id.startsWith('002');

/** Null for a game that is in no season series, or not in the schedule. */
export function meetingsOf(schedule: NbaSchedule, gameId: string): Meetings | null {
  const game = schedule.games.find((g) => g[0] === gameId);
  if (!game || !counts(gameId)) return null;
  const [, , a, b] = game;
  const order = (g: NbaSchedule['games'][number]) => `${g[1]} ${g[4] ?? ''} ${g[0]}`;
  const all = schedule.games
    .filter(([id, , away, home]) => counts(id) && ((away === a && home === b) || (away === b && home === a)))
    .sort((x, y) => order(x).localeCompare(order(y)))
    .map(([id, date, away, home, start, , score]): Meeting => {
      const day = gameDayOf(start ?? '', date);
      return { id, day, away, home, score: score ?? '', key: watchKey(`${away} vs ${home}`, '', day) };
    });
  const at = all.findIndex((m) => m.id === gameId);
  return { n: at + 1, of: all.length, earlier: all.slice(0, at).reverse(), later: all.slice(at + 1) };
}

/** The meetings with a bet on them, by their keys. `bets`: each on its game's night (onTheirNights). */
export function betOn(meetings: Meeting[], bets: Pick<Bet, 'legs' | 'gameDate' | 'placedDate'>[]): Set<string> {
  const keys = new Set(meetings.map((m) => m.key));
  const days = new Set(meetings.map((m) => m.day));
  const out = new Set<string>();
  for (const b of bets) {
    const day = b.gameDate || b.placedDate;
    if (days.has(day)) for (const g of legsGames(b.legs, day)) if (keys.has(g.key)) out.add(g.key);
  }
  return out;
}
