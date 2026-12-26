// BT-226: what the pop-up of a mark in the "Tonight" list says (B2B, 3in4 and longer stretches, breaks, TV), and (BT-243)
// a team's seven games, shown over its name. Its rules and words are the private calendarkit's (its src/data/fatigue.ts,
// rest.ts, dayRow.ts, scheduleTags.ts, teamAround.ts, src/slate/tooltip.tsx and teamAround.tsx): change them there first. Worked out when a pop-up opens, from the schedule already loaded.

import { hoopsJunkieUrl, type NbaSchedule } from './boxScore';
import { addDays } from './dates';
import { daysBetween, restWords, slateTv, stretchDays, stretchLabel, teamGames, teamNights, type TeamNights } from './teamNights';

type Game = NbaSchedule['games'][number];

export interface TipGame {
  home: boolean;
  /** The other team's tricode. */
  opponent: string;
  /** The game on Hoops Junkie: where calendarkit's squares lead, and the "HJ" mark of a bet's games in the panel. */
  url: string;
  /** From the team's side, once played. */
  result: 'win' | 'loss' | null;
  score: string;
  tv: string;
}

export interface TipDay {
  date: string;
  /** "tonight" is the game the mark is on; "cut": `off` days off left out, this one the first. */
  kind: 'game' | 'tonight' | 'rest' | 'cut';
  off: number;
  /** A night of the back-to-back the mark's game is in. */
  b2b: boolean;
  game: TipGame | null;
}

export interface MarkTip {
  lines: string[];
  days: TipDay[];
}

/** The most squares a row has: what is over it is taken out of the middle of its longest run of days off. */
const ROW_MAX = 9;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Oct 21". */
export const shortDate = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`;
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;

function gameOf([id, date, away, home, , tv, score]: Game, team: string): TipGame {
  const atHome = home === team;
  const [a, h] = (score ?? '').split('-').map(Number) as [number, number?];
  const [mine, theirs] = atHome ? [h ?? 0, a] : [a, h ?? 0];
  return {
    home: atHome,
    opponent: atHome ? away : home,
    url: hoopsJunkieUrl({ id, date, away, home }),
    result: score ? (mine > theirs ? 'win' : 'loss') : null,
    score: score ? `${mine}-${theirs}` : '',
    tv: slateTv(tv).replaceAll(', ', ' · '),
  };
}

/** The days from the team's game before `at` to the one after it, and over the whole stretch it is in. */
function dayRow(games: Game[], at: number, team: string, stretch: string[] | null, nights: string[]): TipDay[] {
  let a = Math.max(0, at - 1);
  let b = Math.min(games.length - 1, at + 1);
  if (stretch) {
    while (a > 0 && games[a - 1]![1] >= stretch[0]!) a--;
    while (b + 1 < games.length && games[b + 1]![1] <= stretch.at(-1)!) b++;
  }
  if (a === b) return [];
  const shown = games.slice(a, b + 1);
  // the days off before each game, and how many of them are left out
  const off = shown.map((g, i) => (i ? Math.max(0, daysBetween(shown[i - 1]![1], g[1]) - 1) : 0));
  const out = off.map(() => 0);
  let over = shown.length + off.reduce((x, y) => x + y, 0) - ROW_MAX;
  for (const i of off.map((_, i) => i).sort((x, y) => off[y]! - off[x]!)) {
    if (over <= 0 || off[i]! < 3) break;
    out[i] = Math.min(Math.max(2, over), off[i]! - 1);
    over -= out[i]!;
  }
  const free = (date: string, cut = 0): TipDay => ({ date, kind: cut ? 'cut' : 'rest', off: cut, b2b: false, game: null });
  return shown.flatMap((g, i) => {
    const first = addDays(g[1], -off[i]!);
    const before = Math.ceil((off[i]! - out[i]!) / 2);
    const cells: TipDay[] = [];
    for (let d = 0; d < off[i]!; d++) {
      if (out[i] && d === before) {
        cells.push(free(addDays(first, d), out[i]));
        d += out[i]! - 1;
      } else cells.push(free(addDays(first, d)));
    }
    return [...cells, { date: g[1], kind: g === games[at] ? 'tonight' : 'game', off: 0, b2b: nights.includes(g[1]), game: gameOf(g, team) }];
  });
}

/** The team's record going into a game, or after it once it is final ("Record going in: 12-8"); regular season only, '' once a game before it has no score. */
function recordLine(games: Game[], at: number, team: string): string {
  const season = ([id]: Game) => id.startsWith('002');
  if (!season(games[at]!)) return '';
  const final = !!games[at]![6];
  const counted = games.slice(0, final ? at + 1 : at).filter(season).map((g) => gameOf(g, team).result);
  if (counted.includes(null)) return '';
  const wins = counted.filter((r) => r === 'win').length;
  return `${final ? 'Record after the game' : 'Record going in'}: ${wins}-${counted.length - wins}`;
}

/** The pop-up of a team's B2B or 3in4 mark in a game (`mark`: "rest" for its break's): its words, then the team's days as squares; null when the game is gone. */
export function nightsTip(schedule: NbaSchedule, gameId: string, team: string, mark: 'nights' | 'rest' = 'nights'): MarkTip | null {
  const games = teamGames(schedule, team);
  const at = games.findIndex((g) => g[0] === gameId);
  if (at < 0) return null;
  const { b2b, threeInFour, rest } = teamNights(schedule, gameId, team);
  const side = (i: number) => (games[i]![3] === team ? 'H' : 'A');
  const words = b2b.map((night) => {
    const first = night === 2 ? at - 1 : at;
    return `${team} — ${night}/2 · ${side(first)}${side(first + 1)} (${ordinal(night)} night of a back-to-back)`;
  });
  if (threeInFour) {
    const place = ordinal(threeInFour.indexOf(games[at]![1]) + 1);
    const chip = `${stretchLabel(threeInFour)} · ${place}`;
    if (!words.length) words.push(`${team} — ${chip}`);
    words.push(`${chip}: ${threeInFour.length} games in ${stretchDays(threeInFour)} days (${shortDate(threeInFour[0]!)} – ${shortDate(threeInFour.at(-1)!)}), tonight the ${place}`);
  }
  const record = recordLine(games, at, team);
  if (record) words.push(record);
  const lines = mark === 'rest' ? restWords(rest) : words;
  const nights = b2b.flatMap((night) => (night === 2 ? [games[at - 1]![1], games[at]![1]] : [games[at]![1], games[at + 1]![1]]));
  return { lines, days: dayRow(games, at, team, threeInFour, nights) };
}

/** One of a team's games around the one its name was pointed at. */
export interface AroundGame extends TipGame {
  id: string;
  date: string;
  /** The start (UTC ISO); '' while it is not known. */
  start: string;
  current: boolean;
  /** Days without a game since the one before it in the row. */
  restBefore: number;
  nights: TeamNights;
}

/** BT-243 (calendarkit CK-170): three of a team's games before this one, this one, three after; [] when the game is gone. */
export function gamesAround(schedule: NbaSchedule, gameId: string, team: string, each = 3): AroundGame[] {
  const games = teamGames(schedule, team);
  const at = games.findIndex((g) => g[0] === gameId);
  if (at < 0) return [];
  return games.slice(Math.max(0, at - each), at + each + 1).map((g, i, shown) => ({
    ...gameOf(g, team),
    id: g[0],
    date: g[1],
    start: g[4] ?? '',
    current: g[0] === gameId,
    restBefore: i ? Math.max(0, daysBetween(shown[i - 1]![1], g[1]) - 1) : 0,
    nights: teamNights(schedule, g[0], team),
  }));
}

/** The pop-up of a game's TV mark: who shows it. */
export function tvTip(schedule: NbaSchedule, gameId: string): MarkTip | null {
  const tv = slateTv(schedule.games.find((g) => g[0] === gameId)?.[5]);
  return tv ? { lines: [`National TV: ${tv.replaceAll(', ', ' · ')}`], days: [] } : null;
}
