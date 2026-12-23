// BT-179: the slate's marks for a game, by calendarkit's rules (its src/data/scheduleTags.ts, model.ts): a team on a
// back-to-back, a team on 3 games in 4 nights, a game on national TV. Worked out from the NBA schedule the app already
// has, which is the whole season; dates are the NBA's own (US Eastern).

import type { NbaSchedule } from './boxScore';
import { formatDate } from './dates';

export interface TeamNights {
  /** 2: it played yesterday; 1: it plays again tomorrow; both on the middle of three days in a row. */
  b2b: (1 | 2)[];
  /** The dates of the 3-in-4 this game is in (the latest one when it is in several), oldest first; null = none. */
  threeInFour: string[] | null;
}

/** Preseason (001) and the All-Star game (003) are no part of a team's load. */
const counts = (id: string) => !/^00[13]/.test(id);
const DAY_MS = 24 * 60 * 60 * 1000;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);

export function teamNights(schedule: NbaSchedule, gameId: string, tricode: string): TeamNights {
  const none: TeamNights = { b2b: [], threeInFour: null };
  if (!counts(gameId)) return none;
  const mine = schedule.games.filter(([id, , away, home]) => counts(id) && (away === tricode || home === tricode)).sort((a, b) => a[1].localeCompare(b[1]));
  const at = mine.findIndex((g) => g[0] === gameId);
  if (at < 0) return none;
  const dates = mine.map((g) => g[1]);
  const apart = (i: number, j: number) => (dates[i] && dates[j] ? daysBetween(dates[i], dates[j]) : Infinity);
  const start = [at, at - 1, at - 2].find((i) => apart(i, i + 2) <= 3);
  return {
    b2b: [...(apart(at - 1, at) === 1 ? [2 as const] : []), ...(apart(at, at + 1) === 1 ? [1 as const] : [])],
    threeInFour: start === undefined ? null : dates.slice(start, start + 3),
  };
}

/** "Nuggets: back-to-back, 2nd night (played yesterday)". */
export function b2bTitle(team: string, b2b: (1 | 2)[]): string {
  if (b2b.length === 2) return `${team}: 3 days in a row (played yesterday, plays again tomorrow)`;
  return `${team}: back-to-back, ${b2b[0] === 2 ? '2nd night (played yesterday)' : '1st night (plays again tomorrow)'}`;
}

export const threeInFourTitle = (team: string, dates: string[]) => `${team}: 3 games in 4 days (${dates.map((d) => formatDate(d).slice(0, 5)).join(', ')})`;

/** The national channels of a game as the slate counts them: NBA TV is not one. '' = none. */
export const slateTv = (channels = '') => channels.split(', ').filter((c) => c && c !== 'NBA TV').join(', ');
