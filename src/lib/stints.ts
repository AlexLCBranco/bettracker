// BT-281: when each player was on the floor, from the plays of ESPN's game summary (src/lib/playerBox.ts). Its box score has no
// minutes by quarter, but every substitution is a play, and every play has the game clock and the time of day. Who starts a
// quarter is not said: it is whoever does something in it, or goes out, before coming in. Checked on 14 games (2026-12-28):
// five a side in every quarter, and 308 of 309 players' stretches round to the box score's own minutes (the other is under a
// minute off). A player whose stretches do not add up has none kept. Pure.

import type { BoxPlayer, BoxScore } from './playerBox';
import { readPart, type GamePart } from './part';
import type { MinutesFact } from './types';

export interface TimedPlay {
  type?: { text?: string };
  text?: string;
  period?: { number?: number };
  clock?: { displayValue?: string };
  wallclock?: string;
  participants?: { athlete?: { id?: string } }[];
}

const QUARTER = 720;
/** Seconds played when a period begins (1 up; the fifth is the first overtime). */
export const startOf = (period: number) => (period <= 4 ? (period - 1) * QUARTER : 4 * QUARTER + (period - 5) * 300);

/** "Q3 4:12", "OT 2:10", "2OT 0:30": the game clock at so many seconds played. `end`: between two periods it is the end of the first ("Q1 0:00"). */
export function gameClock(played: number, end = false): string {
  const at = end ? played - 1 : played;
  const period = at < 4 * QUARTER ? Math.floor(at / QUARTER) + 1 : 5 + Math.floor((at - 4 * QUARTER) / 300);
  const left = startOf(period + 1) - played;
  return `${period <= 4 ? `Q${period}` : period === 5 ? 'OT' : `${period - 4}OT`} ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}

/** Seconds played at a play; null when its clock does not read. */
function playedAt(p: TimedPlay): number | null {
  const period = p.period?.number;
  const m = /^(?:(\d+):)?(\d+(?:\.\d+)?)$/.exec(p.clock?.displayValue ?? '');
  if (!period || !m) return null;
  return Math.max(startOf(period), Math.round(startOf(period + 1) - (Number(m[1] ?? 0) * 60 + Number(m[2]))));
}

/** Said of a player who can be on the bench. */
const NOT_ON_FLOOR = /technical|ejection|ejected|challenge|timeout|delay/i;

/** Each player's stretches on the floor, in seconds played from the tip-off, by ESPN's id. `ids`: the players of the box score. */
export function stintsOf(plays: TimedPlay[], ids: ReadonlySet<string>): Map<string, [from: number, to: number][]> {
  const out = new Map<string, [number, number][]>();
  const add = (id: string, from: number, to: number) => {
    if (to <= from) return;
    const all = out.get(id) ?? [];
    const last = all.at(-1);
    // on at the end of a quarter and at the start of the next: one stretch
    if (last && last[1] === from) last[1] = to;
    else all.push([from, to]);
    out.set(id, all);
  };
  const periods = Math.max(0, ...plays.map((p) => p.period?.number ?? 0));
  for (let n = 1; n <= periods; n++) {
    const [start, end] = [startOf(n), startOf(n + 1)];
    const on = new Map<string, number>();
    const seen = new Set<string>();
    const first = (id: string) => {
      if (seen.has(id)) return;
      seen.add(id);
      on.set(id, start);
    };
    for (const p of plays) {
      const at = p.period?.number === n ? playedAt(p) : null;
      if (at == null) continue;
      const who = (p.participants ?? []).flatMap((x) => (x.athlete?.id && ids.has(x.athlete.id) ? [x.athlete.id] : []));
      if (p.type?.text === 'Substitution') {
        // "A enters the game for B"
        const [a, b] = who;
        if (!a || !b) continue;
        first(b);
        const from = on.get(b);
        if (from != null) add(b, from, at);
        on.delete(b);
        seen.add(a);
        on.set(a, at);
      } else if (!NOT_ON_FLOOR.test(`${p.type?.text} ${p.text}`)) who.forEach(first);
    }
    for (const [id, from] of on) add(id, from, end);
  }
  return out;
}

const lengthOf = (stints: [number, number][], from = 0, to = Infinity) => stints.reduce((s, [a, b]) => s + Math.max(0, Math.min(b, to) - Math.max(a, from)), 0);
/** They are the box score's minutes, which are whole ones. */
export const addsUp = (stints: [number, number][], minutes: number) => Math.abs(lengthOf(stints) / 60 - minutes) < 1;

const STEP = 15;
/** The time of day (in seconds) against the seconds played: enough points to tell one from the other. */
export function clockOf(plays: TimedPlay[]): [at: number, played: number][] {
  const all = plays.flatMap((p) => {
    const [at, played] = [Date.parse(p.wallclock ?? '') / 1000, playedAt(p)];
    return Number.isFinite(at) && played != null ? [{ at: Math.round(at), played, period: p.period!.number! }] : [];
  });
  const out: [number, number][] = [];
  all.forEach((x, i) => {
    const last = out.at(-1);
    // a play corrected later has a later time of day: time only goes on
    if (last && (x.at < last[0] || x.played < last[1])) return;
    if (!last || x.played - last[1] >= STEP || x.period !== all[i - 1]!.period || x.period !== all[i + 1]?.period) out.push([x.at, x.played]);
  });
  return out;
}

/** Seconds played at a time of day; null before the tip-off, and once the game is over. */
function playedBy(clock: [number, number][], at: number): number | null {
  const next = clock.findIndex(([t]) => t > at);
  if (next < 1) return null;
  const [[t0, p0], [t1, p1]] = [clock[next - 1]!, clock[next]!];
  return p0 + ((at - t0) / (t1 - t0)) * (p1 - p0);
}

/**
 * What the box score says of the player's minutes for a bet on part of the game. `saved`: when the bet was saved, in
 * seconds; null when that says nothing of when the pick was placed.
 */
export function minutesOn(box: BoxScore, player: BoxPlayer, on: GamePart | undefined, saved: number | null): MinutesFact | null {
  const part = readPart(on);
  if (player.min == null || part === 'full') return null;
  const game = { game: player.min };
  if (!player.on) return game;
  const by = saved == null || !box.clock ? null : playedBy(box.clock, saved);
  const mins = (from: number, to?: number) => Math.round(lengthOf(player.on!, from, to) / 60);
  // BT-290: never the end of the game, which is no moment of it
  const at = by == null ? null : Math.min(Math.round(by), startOf(box.periods + 1) - 1);
  if (part === 'more') return by == null ? game : { ...game, in: mins(0, by), at };
  if ((part === 'ot' && box.periods < 5) || part === 'et') return game;
  const [first, last] = part === 'ot' ? [5, box.periods] : part === '1h' ? [1, 2] : part === '2h' ? [3, 4] : [Number(part[0]), Number(part[0])];
  const [from, to] = [startOf(first), startOf(last + 1)];
  // saved while that part was on; after it, it was only written down late
  const during = by != null && by > from && by < to;
  return { ...game, after: mins(during ? by : from, to), ...(during ? { est: true as const } : {}), at: by != null && by < to ? at : null };
}
