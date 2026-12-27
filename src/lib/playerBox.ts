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
import type { Leg } from './types';

/** The stats read, in the order a sum is said, with his words for them (the keys are `statIn`'s). */
const STATS = ['pts', 'reb', 'ast', 'stl', 'blk', 'tov', '3pm'] as const;
type Stat = (typeof STATS)[number];
const WORD: Record<Stat, string> = { pts: 'pts', reb: 'reb', ast: 'ass', stl: 'stl', blk: 'blk', tov: 'tov', '3pm': '3pm' };
/** Where each one is in ESPN's box score. */
const ESPN_KEY: Record<Stat, string> = { pts: 'points', reb: 'rebounds', ast: 'assists', stl: 'steals', blk: 'blocks', tov: 'turnovers', '3pm': 'threePointFieldGoalsMade-threePointFieldGoalsAttempted' };

export interface BoxPlayer {
  name: string;
  /** In the order of STATS; null: he did not play. */
  game: number[] | null;
  /** Each stat's count per period (overtimes last); null for one whose plays do not add up to `game`. */
  periods: (number[] | null)[];
}
/** Raised when more is kept of a game: one saved before is asked for again. */
export const BOX_VERSION = 2;
/** What is kept of a team's game. */
export interface BoxTeam {
  /** BT-256: its biggest lead, in points; null when ESPN does not say. */
  lead: number | null;
}
export interface BoxScore {
  v: number;
  /** The away team, then the home team; null when ESPN has no team numbers. */
  teams: [away: BoxTeam, home: BoxTeam] | null;
  /** 4, or more with overtime. */
  periods: number;
  players: BoxPlayer[];
}
/** By NBA game id. */
export type BoxScores = Record<string, BoxScore>;

interface EspnPlay {
  type?: { text?: string };
  text?: string;
  period?: { number?: number };
  scoringPlay?: boolean;
  shootingPlay?: boolean;
  scoreValue?: number;
  participants?: { athlete?: { id?: string } }[];
}
interface EspnAthlete {
  athlete?: { id?: string; displayName?: string };
  stats?: string[];
}

interface EspnTeam {
  homeAway?: string;
  statistics?: { name?: string; displayValue?: string }[];
}

function teamsOf(all: EspnTeam[]): BoxScore['teams'] {
  const [away, home] = ['away', 'home'].map((side): BoxTeam | null => {
    const t = all.find((x) => x.homeAway === side);
    const number = (name: string) => {
      const said = t?.statistics?.find((s) => s.name === name)?.displayValue;
      return said && /^\d+$/.test(said) ? Number(said) : null;
    };
    return t ? { lead: number('largestLead') } : null;
  });
  return away && home ? [away, home] : null;
}

/** What a play counts for: whose, and which stat. In ESPN's plays the player who assists, blocks or steals is the second one. */
function countsIn(p: EspnPlay): [who: string | undefined, stat: Stat, n: number][] {
  const [first, second] = (p.participants ?? []).map((x) => x.athlete?.id);
  const [type, text] = [p.type?.text ?? '', p.text ?? ''];
  const out: [string | undefined, Stat, number][] = [];
  if (/rebound/i.test(type)) out.push([first, 'reb', 1]);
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

/** ESPN's game summary → what is kept of it; null when the game is not over or it has no box score. */
export function slimBox(raw: unknown): BoxScore | null {
  const s = raw as {
    header?: { competitions?: { status?: { type?: { completed?: boolean } } }[] };
    boxscore?: { teams?: EspnTeam[]; players?: { statistics?: { keys?: string[]; athletes?: EspnAthlete[] }[] }[] };
    plays?: EspnPlay[];
    injuries?: { injuries?: EspnAthlete[] }[];
  } | null;
  const teams = s?.boxscore?.players ?? [];
  if (!s?.header?.competitions?.[0]?.status?.type?.completed || teams.length !== 2) return null;
  const plays = s.plays ?? [];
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
  const players = new Map<string, BoxPlayer>();
  for (const t of teams) {
    const { keys = [], athletes = [] } = t.statistics?.[0] ?? {};
    for (const a of athletes) {
      const { id, displayName: name } = a.athlete ?? {};
      if (!id || !name) continue;
      // "2-6" made of tried: the first number is the one that counts
      const game = STATS.map((k) => Number.parseInt(a.stats?.[keys.indexOf(ESPN_KEY[k])] ?? '', 10));
      if (!a.stats?.length || game.some(Number.isNaN)) players.set(id, { name, game: null, periods: [] });
      else
        players.set(id, {
          name,
          game,
          periods: STATS.map((k, i) => {
            const by = counted.get(`${id}|${k}`) ?? Array<number>(periods).fill(0);
            return by.reduce((x, n) => x + n, 0) === game[i] ? by : null;
          }),
        });
    }
  }
  if (![...players.values()].some((p) => p.game)) return null;
  // the injured are not in the box score, and "Williams" can be the one who was out
  for (const a of (s.injuries ?? []).flatMap((t) => t.injuries ?? [])) {
    const { id, displayName: name } = a.athlete ?? {};
    if (id && name && !players.has(id)) players.set(id, { name, game: null, periods: [] });
  }
  return { v: BOX_VERSION, teams: teamsOf(s.boxscore?.teams ?? []), periods, players: [...players.values()] };
}

const wordsOf = (name: string) =>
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
export function playersNamed(players: BoxPlayer[], names: string[]): BoxPlayer[] {
  const typed = names.map(wordsOf);
  const full = players.filter((p) => typed.some((t) => t.join(' ') === wordsOf(p.name).join(' ')));
  return full.length ? full : players.filter((p) => typed.some((t) => fits(t, wordsOf(p.name))));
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

const sum = (ns: number[]) => ns.reduce((s, n) => s + n, 0);

export type PlayerRead = { actual: string; result: 'won' | 'lost' | 'void'; text: string; value: number } | { why: string };

/** What a player's line came to, or why it cannot be said. `boxes`: the game it is on (or every one it can be). */
export function readPlayer(line: PlayerLine, boxes: BoxScore[]): PlayerRead {
  const found = boxes.flatMap((box) => playersNamed(box.players, line.names).map((player) => ({ box, player })));
  if (!found.length) return { why: 'no such name in the box score' };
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
  if (part === 'full') value = game;
  else if (part === 'more') value = line.had == null ? null : game - line.had;
  else if (part === 'ot') value = box.periods > 4 ? inPeriods(5, box.periods) : null;
  else value = part === '1h' ? inPeriods(1, 2) : part === '2h' ? inPeriods(3, 4) : inPeriods(Number(part[0]), Number(part[0]));
  if (value == null || value < 0) return { why: `no sure number for ${part === 'more' ? 'after the bet' : `the ${PART_LABEL[part]}`}` };
  // some books count overtime in the 2H, some do not
  if (part === '2h' && box.periods > 4 && inPeriods(5, box.periods) !== 0) return { why: 'the game went to overtime: whether it counts in a 2H is the book’s rule' };

  // "28 total": on a "More" bet the app takes what he had off it (src/lib/had.ts)
  const actual = part === 'more' ? `${game} total` : `${value} ${words}`;
  const result = inferLeg({ selection: line.text, part, ...(line.had == null ? {} : { had: line.had }) }, actual);
  if (result !== 'won' && result !== 'lost' && result !== 'void') return { why: 'the pick says no line the app can settle' };
  return { actual, result, value, text: part === 'full' ? actual : part === 'more' ? `${value} ${words} after the bet, ${game} in the game` : `${actual} in the ${PART_LABEL[part]}` };
}

/** The number he typed himself is not the box score's. */
export function typedOther(leg: Pick<Leg, 'selection' | 'actual' | 'part' | 'had' | 'result'>, value: number): boolean {
  const typed = countsOf(leg)?.part;
  return typed != null && typed !== value;
}
