// BT-372: what the whiteboard's Slate (calendarkit CK-206, gauntlet GT-173) asks of the watched games: a day's games, each watched,
// not watched or not said. The answer lives in this app only; the Slate's finer marks (planned, recorded, a half) never come here. Pure.

import type { NbaSchedule } from './boxScore';
import { nbaGameDay } from './ramble';
import { watchKey, type Watched } from './watched';

/** Raised only when a field below is taken away or changes meaning. */
export const WATCHED_API = 1;

export interface WatchedGame {
  /** The NBA's game id; '' for a mark on a game the schedule does not have on this day (a football match). */
  id: string;
  /** What a change is sent with: PUT { [key]: true | false | null }. */
  key: string;
  /** Tricodes; '' with no id. */
  away: string;
  home: string;
  /** null: not said. */
  watched: boolean | null;
}

export interface WatchedDay {
  api: number;
  /** The NBA (US Eastern) date, as the Slate's days go. */
  date: string;
  /** 'missing': the schedule could not be read, so only the marks are here, by their keys ("2026-12-25|BOS vs UTA": the tricodes in alphabetical order). */
  nbaSchedule: 'ok' | 'missing';
  games: WatchedGame[];
}

/** The day's NBA games in the schedule's order, then the day's other marks. */
export function watchedDay(date: string, schedule: NbaSchedule, watched: Watched): WatchedDay {
  const games: WatchedGame[] = schedule.games
    .filter(([, et]) => et === date)
    .map(([id, et, away, home, start]) => {
      // the key a bet and the Games list have for it goes by the app's day
      const key = watchKey(`${away} vs ${home}`, 'NBA', nbaGameDay(start, et));
      return { id, key, away, home, watched: watched[key] ?? null };
    });
  const listed = new Set(games.map((g) => g.key));
  const others = Object.entries(watched).filter(([key]) => key.startsWith(`${date}|`) && !listed.has(key));
  return { api: WATCHED_API, date, nbaSchedule: schedule.games.length ? 'ok' : 'missing', games: [...games, ...others.map(([key, is]) => ({ id: '', key, away: '', home: '', watched: is }))] };
}
