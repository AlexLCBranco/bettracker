// BT-247: what a player really had in an NBA game, from ESPN's free box score (read by src/lib/server/boxScores.ts), for the
// results that come in by themselves (src/lib/results.ts). Pure.
//
// ESPN's box score has whole-game numbers only. The quarters are counted here from its play-by-play, and a player's stat is
// used by quarter only when its quarters add up to the box score's own number (checked on 12 games, 2026-12-27: 1858 of 1862 do).
// Anything not sure is said, never guessed: a name two players share, a line with other words in it, a 2H in overtime.

import { inferLeg } from './actuals';
import { statIn } from './bigSwings';
import { countsOf } from './had';
import { normalize } from './normalize';
import { guessPart, PART_LABEL, readPart, type GamePart } from './part';
import { addsUp, clockOf, gameClock, minutesOn, startOf, stintsOf } from './stints';
import type { Leg, MinutesFact } from './types';

/** The stats read, in the order a sum is said, with his words for them (the keys are `statIn`'s). */
const sum = (ns: number[]) => ns.reduce((s, n) => s + n, 0);

const STATS = ['pts', 'reb', 'ast', 'stl', 'blk', 'tov', '3pm'] as const;
type Stat = (typeof STATS)[number];
const WORD: Record<Stat, string> = { pts: 'pts', reb: 'reb', ast: 'ass', stl: 'stl', blk: 'blk', tov: 'tov', '3pm': '3pm' };
/** Where each one is in ESPN's box score. */
const ESPN_KEY: Record<Stat, string> = { pts: 'points', reb: 'rebounds', ast: 'assists', stl: 'steals', blk: 'blocks', tov: 'turnovers', '3pm': 'threePointFieldGoalsMade-threePointFieldGoalsAttempted' };

/** BT-257: what is said beside them ("9-17 FG · 53%"), never read as a pick's number: the count, and where ESPN has it ("9-17": made, then tried). */
const MORE = ['fgm', 'fga', '3pa', 'ftm', 'fta', 'oreb', 'dreb', 'min'] as const;
type More = (typeof MORE)[number];
const MORE_KEY: Record<More, [key: string, at: 0 | 1]> = {
  fgm: ['fieldGoalsMade-fieldGoalsAttempted', 0],
  fga: ['fieldGoalsMade-fieldGoalsAttempted', 1],
  '3pa': ['threePointFieldGoalsMade-threePointFieldGoalsAttempted', 1],
  ftm: ['freeThrowsMade-freeThrowsAttempted', 0],
  fta: ['freeThrowsMade-freeThrowsAttempted', 1],
  oreb: ['offensiveRebounds', 0],
  dreb: ['defensiveRebounds', 0],
  min: ['minutes', 0],
};

export interface BoxPlayer {
  name: string;
  /** In the order of STATS; null: he did not play. */
  game: number[] | null;
  /** Each stat's count per period (overtimes last); null for one whose plays do not add up to `game`. */
  periods: (number[] | null)[];
  /** BT-257: the same two for MORE; a null is a number ESPN does not have (minutes by quarter never are). */
  more?: { game: (number | null)[]; periods: (number[] | null)[] };
  /** BT-281: his minutes, and when he was on the floor, in seconds played (src/lib/stints.ts); missing = not sure. */
  min?: number;
  on?: [from: number, to: number][];
  /** BT-331: the side he was on: 0 away, 1 home; missing for one who was out, who is in no team's list. */
  side?: 0 | 1;
}
/** Raised when more is kept of a game: one saved before is asked for again. */
export const BOX_VERSION = 5;
/** What is kept of a team's game. */
export interface BoxTeam {
  /** BT-256: its biggest lead, in points; null when ESPN does not say. */
  lead: number | null;
  /** BT-257: "40-88 FG · 45% · 12-30 3P · 15-18 FT · 12 TO · 44 REB"; '' when ESPN has none of it. */
  line: string;
}
export interface BoxScore {
  v: number;
  /** The away team, then the home team; null when ESPN has no team numbers. */
  teams: [away: BoxTeam, home: BoxTeam] | null;
  /** 4, or more with overtime. */
  periods: number;
  players: BoxPlayer[];
  /** BT-281: the time of day, in seconds, against the seconds played. */
  clock?: [at: number, played: number][];
  /** BT-342: of a game being played: how many periods are over, and that none is being played this moment. */
  now?: { over: number; rest: boolean };
  /** BT-343: when it was read from ESPN: a number can be corrected after the game. */
  read?: number;
}
/** By NBA game id. */
export type BoxScores = Record<string, BoxScore>;

interface EspnPlay {
  type?: { text?: string };
  text?: string;
  period?: { number?: number };
  clock?: { displayValue?: string };
  wallclock?: string;
  scoringPlay?: boolean;
  shootingPlay?: boolean;
  scoreValue?: number;
  pointsAttempted?: number;
  participants?: { athlete?: { id?: string } }[];
}
interface EspnAthlete {
  athlete?: { id?: string; displayName?: string };
  stats?: string[];
}

/** "9-17 FG", "53%". */
const shot = (made: number, tried: number, word: string, pct = false) => [`${made}-${tried} ${word}`, ...(pct && tried ? [`${Math.round((made / tried) * 100)}%`] : [])];

interface EspnTeam {
  homeAway?: string;
  team?: { abbreviation?: string };
  statistics?: { name?: string; displayValue?: string }[];
}

function teamsOf(all: EspnTeam[]): BoxScore['teams'] {
  const [away, home] = ['away', 'home'].map((side): BoxTeam | null => {
    const t = all.find((x) => x.homeAway === side);
    const number = (name: string) => {
      const said = t?.statistics?.find((s) => s.name === name)?.displayValue;
      return said && /^\d+$/.test(said) ? Number(said) : null;
    };
    const pair = (name: string) => /^(\d+)-(\d+)$/.exec(t?.statistics?.find((s) => s.name === name)?.displayValue ?? '')?.slice(1).map(Number);
    const [fg, three, ft] = [MORE_KEY.fgm[0], MORE_KEY['3pa'][0], MORE_KEY.ftm[0]].map(pair);
    const [to, reb] = [number('totalTurnovers') ?? number('turnovers'), number('totalRebounds')];
    const line = [...(fg ? shot(fg[0]!, fg[1]!, 'FG', true) : []), ...(three ? shot(three[0]!, three[1]!, '3P') : []), ...(ft ? shot(ft[0]!, ft[1]!, 'FT') : []), ...(to == null ? [] : [`${to} TO`]), ...(reb == null ? [] : [`${reb} REB`])].join(' · ');
    return t ? { lead: number('largestLead'), line } : null;
  });
  return away && home ? [away, home] : null;
}

/** What a play counts for: whose, and which stat. In ESPN's plays the player who assists, blocks or steals is the second one. */
function countsIn(p: EspnPlay): [who: string | undefined, stat: Stat | More, n: number][] {
  const [first, second] = (p.participants ?? []).map((x) => x.athlete?.id);
  const [type, text] = [p.type?.text ?? '', p.text ?? ''];
  const out: [string | undefined, Stat | More, number][] = [];
  if (/rebound/i.test(type)) out.push([first, 'reb', 1], [first, /offensive/i.test(type) ? 'oreb' : 'dreb', 1]);
  if (p.shootingPlay) {
    const free = /free throw/i.test(type);
    out.push([first, free ? 'fta' : 'fga', 1]);
    if (p.scoringPlay) out.push([first, free ? 'ftm' : 'fgm', 1]);
    if (!free && (p.pointsAttempted === 3 || p.scoreValue === 3)) out.push([first, '3pa', 1]);
  }
  if (p.shootingPlay && p.scoringPlay && p.scoreValue) {
    out.push([first, 'pts', p.scoreValue]);
    if (p.scoreValue === 3) out.push([first, '3pm', 1]);
    if (/ assists\)/.test(text)) out.push([second, 'ast', 1]);
  }
  if (/ blocks /.test(text)) out.push([second, 'blk', 1]);
  if (/turnover|traveling/i.test(type)) out.push([first, 'tov', 1]);
  if (/ steals\)/.test(text)) out.push([second, 'stl', 1]);
  return out;
}

/** ESPN's game summary → what is kept of it; null when the game is not over or it has no box score. `live` (BT-342): of a game being played, and none once it is over. */
export function slimBox(raw: unknown, live = false): BoxScore | null {
  const s = raw as {
    header?: { competitions?: { status?: { type?: { completed?: boolean; state?: string; name?: string }; period?: number } }[] };
    boxscore?: { teams?: EspnTeam[]; players?: { team?: { abbreviation?: string }; statistics?: { keys?: string[]; athletes?: EspnAthlete[] }[] }[] };
    plays?: EspnPlay[];
    injuries?: { injuries?: EspnAthlete[] }[];
  } | null;
  const teams = s?.boxscore?.players ?? [];
  const status = s?.header?.competitions?.[0]?.status;
  if ((live ? status?.type?.state !== 'in' : !status?.type?.completed) || teams.length !== 2) return null;
  const plays = s!.plays ?? [];
  const periods = Math.max(4, ...plays.map((p) => p.period?.number ?? 0));
  const counted = new Map<string, number[]>();
  for (const p of plays)
    for (const [who, stat, n] of countsIn(p)) {
      if (!who || !p.period?.number) continue;
      const key = `${who}|${stat}`;
      const by = counted.get(key) ?? Array<number>(periods).fill(0);
      by[p.period.number - 1]! += n;
      counted.set(key, by);
    }
  const stints = stintsOf(plays, new Set(teams.flatMap((t) => (t.statistics?.[0]?.athletes ?? []).flatMap((a) => a.athlete?.id ?? []))));
  const players = new Map<string, BoxPlayer>();
  for (const t of teams) {
    const { keys = [], athletes = [] } = t.statistics?.[0] ?? {};
    const at = (s!.boxscore?.teams ?? []).find((x) => x.team?.abbreviation && x.team.abbreviation === t.team?.abbreviation)?.homeAway;
    const side: Pick<BoxPlayer, 'side'> = at === 'away' ? { side: 0 } : at === 'home' ? { side: 1 } : {};
    for (const a of athletes) {
      const { id, displayName: name } = a.athlete ?? {};
      if (!id || !name) continue;
      // "2-6" made of tried: the first number is the one that counts
      const game = STATS.map((k) => Number.parseInt(a.stats?.[keys.indexOf(ESPN_KEY[k])] ?? '', 10));
      if (!a.stats?.length || game.some(Number.isNaN)) players.set(id, { name, ...side, game: null, periods: [] });
      else {
        const byPeriod = (k: Stat | More, all: number | null) => {
          const by = counted.get(`${id}|${k}`) ?? Array<number>(periods).fill(0);
          return all != null && sum(by) === all ? by : null;
        };
        const more = MORE.map((k) => {
          const n = Number.parseInt(a.stats?.[keys.indexOf(MORE_KEY[k][0])]?.split('-')[MORE_KEY[k][1]] ?? '', 10);
          return Number.isNaN(n) ? null : n;
        });
        const min = more[MORE.indexOf('min')];
        const on = stints.get(id);
        players.set(id, { name, ...side, game, ...(min == null ? {} : { min, ...(on && addsUp(on, min) ? { on } : {}) }), periods: STATS.map((k, i) => byPeriod(k, game[i]!)), more: { game: more, periods: MORE.map((k, i) => (k === 'min' ? null : byPeriod(k, more[i]!))) } });
      }
    }
  }
  if (![...players.values()].some((p) => p.game)) return null;
  // the injured are not in the box score, and "Williams" can be the one who was out
  for (const a of (s!.injuries ?? []).flatMap((t) => t.injuries ?? [])) {
    const { id, displayName: name } = a.athlete ?? {};
    if (id && name && !players.has(id)) players.set(id, { name, game: null, periods: [] });
  }
  const now = live && status?.period ? { over: atBreak(status.type?.name, plays.at(-1)) ? status.period : status.period - 1, rest: atBreak(status.type?.name, plays.at(-1)) } : null;
  return { v: BOX_VERSION, ...(now ? { now } : {}), teams: teamsOf(s!.boxscore?.teams ?? []), periods, players: [...players.values()], clock: clockOf(plays) };
}

/** Between two periods. */
const atBreak = (name = '', last?: EspnPlay) => /HALFTIME|END_PERIOD/.test(name) || /^end period$/i.test(last?.type?.text ?? '');

export const wordsOf = (name: string) =>
  normalize(name)
    .replace(/['’.]/g, '')
    .split(/[\s-]+/)
    .filter((w) => w && !/^(?:jr|sr|ii|iii|iv)$/.test(w));

/** A typed name can be this player's: the start or the end of the name, its first and last words, "J Tatum", or initials ("SGA"). */
function fits(typed: string[], name: string[]): boolean {
  const n = typed.length;
  if (!n || n > name.length) return false;
  const same = (part: string[]) => part.every((w, i) => w === typed[i]);
  if (same(name.slice(0, n)) || same(name.slice(-n))) return true;
  if (n === 1) return typed[0]!.length > 2 && typed[0] === name.map((w) => w[0]).join('');
  const [first, last] = [typed[0]!, typed[n - 1]!];
  return last === name[name.length - 1] && (first === name[0] || (n === 2 && first.length === 1 && name[0]!.startsWith(first)));
}

/** The players a name (or any of the names he joined with it) can be: a full name is that player, whoever else it fits. */
export function playersNamed<P extends { name: string }>(players: P[], names: string[]): P[] {
  const typed = names.map(wordsOf);
  const full = players.filter((p) => typed.some((t) => t.join(' ') === wordsOf(p.name).join(' ')));
  return full.length ? full : players.filter((p) => typed.some((t) => fits(t, wordsOf(p.name))));
}

/**
 * BT-289: when a player left a game for good, by its substitutions: the last moment he was on the floor. Null when he was on it at the
 * end, when his stretches do not add up to his minutes, and when the name is not one player's.
 */
export function leftAt(names: string[], boxes: BoxScores): string | null {
  const found = Object.values(boxes).flatMap((box) => playersNamed(box.players, names).map((player) => ({ box, player })));
  const last = found.length === 1 ? found[0]!.player.on?.at(-1)?.[1] : undefined;
  return last == null || last >= startOf(found[0]!.box.periods + 1) ? null : gameClock(last, true);
}

/** A player's line as a leg says it. */
export interface PlayerLine {
  /** The name typed, and the names joined with it. */
  names: string[];
  /** The whole pick, and what follows the name in it. */
  text: string;
  rest: string;
  market: string;
  /** `statIn`'s key: "pts", "ast+pts+reb". */
  stat: string;
  part?: GamePart;
  had: number | null;
  /** BT-342: what he believed the player had (src/lib/badInfo.ts). */
  facts?: Leg['facts'];
  /** BT-281: when the bet was saved, in seconds; null when that says nothing of when this pick was placed. */
  saved?: number | null;
}

const OTHER_WORDS = /^(?:over|under|o|u|or|more|less|fewer|and|to|score|have|record|get|make|total|alt|live|[12]h|[1-4]q|ot|@(?:[12]h|[1-4]q|ot|more)?)$/i;
const NUMBER = /^[ou]?\d+(?:[.,]\d+)?$/i;

/** The words after the name are one number, its stat and nothing else: "25+ pts & Celtics ML" or "30 pts or 10 reb" is not for the app to read. */
function isPlain(rest: string): boolean {
  const words = rest
    .replace(/\([^()]*\b(?:min|mins|minutes|left)\b[^()]*\)/gi, ' ')
    .split(/[\s/&+()]+/)
    .map((w) => w.replace(/[.,;:]+$/, ''))
    .filter(Boolean);
  const others = words.filter((w) => !statIn(w));
  return others.filter((w) => NUMBER.test(w)).length === 1 && others.every((w) => NUMBER.test(w) || OTHER_WORDS.test(w));
}

/** `extras`: the numbers behind it (BT-257), '' for none. */
export type PlayerRead = { extras: string; actual: string; result: 'won' | 'lost' | 'void'; text: string; value: number } | { why: string };

/**
 * BT-257: the numbers behind a player's, by what the pick is on: his shots and turnovers for points, turnovers and minutes for
 * assists, the split of the rebounds, minutes for the rest. `periods`: only these, each number only where ESPN has it for them.
 */
function extrasOf(player: BoxPlayer, stats: string[], periods: [from: number, to: number] | null): string {
  const of = (all: (number | null)[], by: (number[] | null)[], i: number) => (!periods ? (all[i] ?? null) : by[i] ? sum(by[i]!.slice(periods[0] - 1, periods[1])) : null);
  const stat = (k: Stat) => of(player.game!, player.periods, STATS.indexOf(k));
  const more = (k: More) => (player.more ? of(player.more.game, player.more.periods, MORE.indexOf(k)) : null);
  const pair = (made: number | null, tried: number | null, word: string, pct = false) => (made == null || tried == null ? [] : shot(made, tried, word, pct));
  const one = (n: number | null, word: string) => (n == null ? [] : [`${n} ${word}`]);
  const scorer = stats.includes('pts') || stats.includes('3pm');
  const boards = stats.includes('reb');
  return [
    ...(scorer ? [...pair(more('fgm'), more('fga'), 'FG', true), ...pair(stat('3pm'), more('3pa'), '3P'), ...pair(more('ftm'), more('fta'), 'FT')] : []),
    ...(scorer || stats.includes('ast') ? one(stat('tov'), 'TO') : []),
    ...(!scorer || stats.length > 1 ? one(more('min'), 'min') : []),
    ...(boards ? [...one(more('oreb'), 'off'), ...one(more('dreb'), 'def')] : []),
  ].join(' · ');
}

/** BT-276: the one reason he can put right himself, by saying who it is. */
export const NO_NAME = 'no such name in the box score';

/** BT-281: the minutes of the one player a line is on; null when that is not sure, or he did not play. */
export function minutesOf(line: PlayerLine, boxes: BoxScore[]): MinutesFact | null {
  const found = boxes.flatMap((box) => playersNamed(box.players, line.names).map((player) => ({ box, player })));
  return found.length === 1 ? minutesOn(found[0]!.box, found[0]!.player, line.part, line.saved ?? null) : null;
}

/** What a player's line came to, or why it cannot be said. `boxes`: the game it is on (or every one it can be). */
export function readPlayer(line: PlayerLine, boxes: BoxScore[]): PlayerRead {
  const found = boxes.flatMap((box) => playersNamed(box.players, line.names).map((player) => ({ box, player })));
  if (!found.length) return { why: NO_NAME };
  if (found.length > 1) return { why: `it can be ${found.map((f) => f.player.name).join(' or ')}` };
  const { box, player } = found[0]!;
  if (!player.game) return { why: `${player.name} did not play` };
  const at = STATS.flatMap((k, i) => (line.stat.split('+').includes(k) ? [i] : []));
  if (!at.length || at.length !== line.stat.split('+').length) return { why: 'its stat is not one the box score has' };
  if (!isPlain(line.rest)) return { why: 'the pick says more than one line' };
  const part = readPart(line.part);
  const said = guessPart(`${line.text} ${line.market}`);
  if ((said && said.part !== part) || (part === 'full' && /\bmore\b/i.test(`${line.text} ${line.market}`.replace(/\bor more\b/gi, '')))) return { why: 'its words say another part of the game than the bet does' };

  const game = sum(at.map((i) => player.game![i]!));
  const inPeriods = (from: number, to: number) => {
    const by = at.map((i) => player.periods[i]?.slice(from - 1, to));
    return by.every((b) => !!b) ? sum(by.map((b) => sum(b!))) : null;
  };
  const words = at.map((i) => WORD[STATS[i]!]).join('+');
  let value: number | null;
  // the periods it counts; null: the whole game. After the bet ("More") nothing else is known
  const on: [number, number] | null = part === 'full' || part === 'more' || part === 'et' ? null : part === 'ot' ? [5, box.periods] : part === '1h' ? [1, 2] : part === '2h' ? [3, 4] : [Number(part[0]), Number(part[0])];
  if (part === 'full') value = game;
  else if (part === 'more') value = line.had == null ? null : game - line.had;
  else value = on && (part !== 'ot' || box.periods > 4) ? inPeriods(...on) : null;
  if (value == null || value < 0) return { why: `no sure number for ${part === 'more' ? 'after the bet' : `the ${PART_LABEL[part]}`}` };
  // some books count overtime in the 2H, some do not
  if (part === '2h' && box.periods > 4 && inPeriods(5, box.periods) !== 0) return { why: 'the game went to overtime: whether it counts in a 2H is the book’s rule' };

  // "28 total": on a "More" bet the app takes what he had off it (src/lib/had.ts)
  const actual = part === 'more' ? `${game} total` : `${value} ${words}`;
  const result = inferLeg({ selection: line.text, part, ...(line.had == null ? {} : { had: line.had }), facts: line.facts }, actual);
  if (result !== 'won' && result !== 'lost' && result !== 'void') return { why: 'the pick says no line the app can settle' };
  return { extras: part === 'more' ? '' : extrasOf(player, line.stat.split('+'), on), actual, result, value, text: part === 'full' ? actual : part === 'more' ? `${value} ${words} after the bet, ${game} in the game` : `${actual} in the ${PART_LABEL[part]}` };
}

/** BT-342: what the one player of a line had when so many periods were over; null when that is not sure. */
export function hadAfter(line: Pick<PlayerLine, 'names' | 'stat'>, box: BoxScore, periods: number): number | null {
  const found = playersNamed(box.players, line.names);
  const at = STATS.flatMap((k, i) => (line.stat.split('+').includes(k) ? [i] : []));
  if (found.length !== 1 || !found[0]!.game || !at.length || at.length !== line.stat.split('+').length) return null;
  const by = at.map((i) => found[0]!.periods[i]);
  return by.every((b) => !!b) ? sum(by.map((b) => sum(b!.slice(0, periods)))) : null;
}

/** BT-362: the score when so many periods were over, "48-52", away first: every player's points added up. Null when one's side or quarters are not sure. */
export function scoreAfter(box: BoxScore, periods: number): string | null {
  const played = box.players.filter((p) => p.game);
  const of = (side: 0 | 1) => played.filter((p) => p.side === side).map((p) => p.periods[0]);
  const [away, home] = [of(0), of(1)];
  if (!away.length || !home.length || away.length + home.length !== played.length || ![...away, ...home].every((by) => !!by)) return null;
  const points = (all: typeof away) => sum(all.map((by) => sum(by!.slice(0, periods))));
  return `${points(away)}-${points(home)}`;
}

/** The number he typed himself is not the box score's. */
export function typedOther(leg: Pick<Leg, 'selection' | 'actual' | 'part' | 'had' | 'result' | 'facts'>, value: number): boolean {
  const typed = countsOf(leg)?.part;
  return typed != null && typed !== value;
}
