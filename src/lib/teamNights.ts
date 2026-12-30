// BT-179: the slate's marks for a game, by calendarkit's rules (its src/data/scheduleTags.ts, model.ts): a team on a
// back-to-back, a team on 3 games in 4 nights (or a longer stretch of them), a break of 2 days or more, a game on national TV. What a mark's pop-up
// says is src/lib/markTip.ts. Worked out from the NBA schedule the app already
// has, which is the whole season; dates are the NBA's own (US Eastern).

import type { NbaSchedule } from './boxScore';
import { formatDate } from './dates';

export interface TeamNights {
  /** 2: it played yesterday; 1: it plays again tomorrow; both on the middle of three days in a row. */
  b2b: (1 | 2)[];
  /** The dates of the 3-in-4 stretch this game is in, oldest first: sets that share a game are one stretch ("4in6"); null = none. */
  threeInFour: string[] | null;
  /** BT-325: which game of that stretch this one is: 2 = the 2nd; absent with no stretch. */
  nth?: number;
  /** BT-243: the days since the team's last game and until its next one, where that is a break of 2 or more; null = none. */
  rest: { after: number | null; before: number | null } | null;
}

/** The one break a game's chip shows (calendarkit's src/data/rest.ts): the one it comes off, unless only the one after it is 3 days or more. */
export function shownRest(rest: TeamNights['rest']): { days: number; side: 'after' | 'before' } | null {
  if (!rest) return null;
  const { after, before } = rest;
  if (after && (!before || after >= 3 || before < 3)) return { days: after, side: 'after' };
  return before ? { days: before, side: 'before' } : null;
}
/** "4 days since the last game", "4 days until the next game". */
export const restWords = (rest: TeamNights['rest']): string[] => [...(rest?.after ? [`${rest.after} days since the last game`] : []), ...(rest?.before ? [`${rest.before} days until the next game`] : [])];

/** Preseason (001) and the All-Star game (003) are no part of a team's load. */
const counts = (id: string) => !/^00[13]/.test(id);
const DAY_MS = 24 * 60 * 60 * 1000;
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);

/** A team's games in date order. */
export const teamGames = (schedule: NbaSchedule, tricode: string) =>
  schedule.games.filter(([id, , away, home]) => counts(id) && (away === tricode || home === tricode)).sort((a, b) => a[1].localeCompare(b[1]));

/** The stretch `dates[at]` is in: the 3-in-4 sets (first and last game at most 3 days apart) that share a game, chained. */
function stretchOf(dates: string[], at: number): string[] | null {
  const starts = dates.flatMap((d, i) => (dates[i + 2] && daysBetween(d, dates[i + 2]!) <= 3 ? [i] : []));
  for (let a = 0; a < starts.length; ) {
    let b = a;
    while (b + 1 < starts.length && starts[b + 1]! - starts[b]! <= 2) b++;
    if (at >= starts[a]! && at <= starts[b]! + 2) return dates.slice(starts[a], starts[b]! + 3);
    a = b + 1;
  }
  return null;
}

export function teamNights(schedule: NbaSchedule, gameId: string, tricode: string): TeamNights {
  const none: TeamNights = { b2b: [], threeInFour: null, rest: null };
  if (!counts(gameId)) return none;
  const mine = teamGames(schedule, tricode);
  const at = mine.findIndex((g) => g[0] === gameId);
  if (at < 0) return none;
  const dates = mine.map((g) => g[1]);
  const apart = (i: number, j: number) => (dates[i] && dates[j] ? daysBetween(dates[i], dates[j]) : Infinity);
  const gap = (i: number, j: number) => (Number.isFinite(apart(i, j)) && apart(i, j) >= 2 ? apart(i, j) : null);
  const [after, before] = [gap(at - 1, at), gap(at, at + 1)];
  const stretch = stretchOf(dates, at);
  return {
    b2b: [...(apart(at - 1, at) === 1 ? [2 as const] : []), ...(apart(at, at + 1) === 1 ? [1 as const] : [])],
    threeInFour: stretch,
    ...(stretch ? { nth: stretch.indexOf(dates[at]!) + 1 } : {}),
    rest: after || before ? { after, before } : null,
  };
}

/** "Nuggets: back-to-back, 2nd night (played yesterday)". */
export function b2bTitle(team: string, b2b: (1 | 2)[]): string {
  if (b2b.length === 2) return `${team}: 3 days in a row (played yesterday, plays again tomorrow)`;
  return `${team}: back-to-back, ${b2b[0] === 2 ? '2nd night (played yesterday)' : '1st night (plays again tomorrow)'}`;
}

export const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;

/** The days a stretch takes, its first and last game included. */
export const stretchDays = (dates: string[]) => daysBetween(dates[0]!, dates.at(-1)!) + 1;
/** The chip: "3in4", "4in6". A set within 3 days is "3in3". */
export const stretchLabel = (dates: string[]) => `${dates.length}in${stretchDays(dates)}`;
/** BT-325: "2nd of 3 games in 4 days". */
export const stretchPlace = (dates: string[], nth: number) => `${ordinal(nth)} of ${dates.length} games in ${stretchDays(dates)} days`;
export const stretchTitle = (team: string, dates: string[], nth: number) => `${team}: ${stretchPlace(dates, nth)} (${dates.map((d) => formatDate(d).slice(0, 5)).join(', ')})`;

/** The national channels of a game as the slate counts them: NBA TV is not one. '' = none. */
export const slateTv = (channels = '') => channels.split(', ').filter((c) => c && c !== 'NBA TV').join(', ');
