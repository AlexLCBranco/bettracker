// BT-246: by how much a moneyline's game was won or lost, read from the score in "What happened" ("118-112", his team
// first). NBA teams only; a moneyline on part of a game has none: the final score says nothing of it. Drawn by src/components/BetTable.tsx,
// split by in Analytics' Market breakdown, filled in by src/lib/results.ts.

import { teamIndex, teamOf } from './boxScore';
import { pickText } from './had';
import { isMoneyline } from './labelStarters';
import { normalize } from './normalize';
import { guessPart, readPart } from './part';
import { isFootball } from './tidy';
import type { Bet, Leg, Result } from './types';

/** A game decided by this many points or fewer was close (owner, 2026-12-26). */
export const CLOSE_BY = 8;

const WINS = new Set(['ml', 'moneyline', 'money line', 'w', 'win', 'wins', 'to win']);
/** The words after a team's name say that it wins: "ML", "to win", or nothing at all on a moneyline market. */
export function saysWin(rest: string, market: string): boolean {
  const words = normalize(rest).replace(/\s+/g, ' ');
  return WINS.has(words) || (!words && isMoneyline(market));
}

// the 30 teams never change with the schedule
const TEAMS = teamIndex();

type PickText = { text: string; market: string; sport: string; part?: Leg['part'] };
/** A leg's own words and part; a solo's are its bet's. */
export function pickOf(b: Pick<Bet, 'type' | 'legs' | 'betText' | 'part'>, i: number): PickText {
  const l = b.legs[i]!;
  return b.type === 'solo' ? { text: pickText(l.selection, b.betText), market: l.market, sport: l.sport, part: b.part } : { text: l.selection, market: l.market, sport: l.sport, part: l.part };
}

/** The NBA team a pick has winning its whole game, by its three letters; null for anything else. */
export function moneylineTeam({ text, market, sport, part }: PickText): string | null {
  if (isFootball(sport) || readPart(part) !== 'full' || guessPart(`${text} ${market}`)) return null;
  const words = text.trim().split(/\s+/);
  for (let n = Math.min(3, words.length); n > 0; n--) {
    const name = words.slice(0, n).join(' ');
    // two letters are too often a plain word
    const team = name.length > 2 ? teamOf(TEAMS, name) : null;
    if (team) return saysWin(words.slice(n).join(' '), market) ? team : null;
  }
  return null;
}

export interface Margin {
  won: boolean;
  by: number;
  overtime: boolean;
  close: boolean;
}

/** An NBA score as typed: "118-112", "118-115 OT"; null for anything else. */
export function readScore(actual: string): { own: number; other: number; overtime: boolean } | null {
  const m = /(?<!\d)(\d{2,3})\s*[-–x:]\s*(\d{2,3})(?!\d)/i.exec(actual);
  return m ? { own: Number(m[1]), other: Number(m[2]), overtime: /\bot\d?\b/i.test(actual) } : null;
}

/** The margin of a score; who won is the pick's own result when it has one (a score typed the other way round reads the same). */
export function scoreMargin(actual: string, result: Result): Margin | null {
  const s = readScore(actual);
  if (!s || s.own === s.other) return null;
  const by = Math.abs(s.own - s.other);
  return { won: result === 'won' || result === 'lost' ? result === 'won' : s.own > s.other, by, overtime: s.overtime, close: by <= CLOSE_BY };
}

/** "won by 6", "lost by 1", "won by 3 in OT". */
export const marginText = (m: Margin) => `${m.won ? 'won' : 'lost'} by ${m.by}${m.overtime ? ' in OT' : ''}`;

/** The margin of a leg that is an NBA moneyline with a score. Won by an early lead (BT-256), the score alone says who won the game. */
export function legMargin(leg: PickText & { actual: string; result: Result; facts?: Leg['facts'] }): Margin | null {
  return leg.actual && moneylineTeam(leg) ? scoreMargin(leg.actual, leg.facts?.lead ? 'pending' : leg.result) : null;
}

export const CLOSENESS = ['close', 'clear', 'none'] as const;
export type Closeness = (typeof CLOSENESS)[number];
export const CLOSENESS_LABEL: Record<Closeness, string> = { close: `Close (${CLOSE_BY} or less)`, clear: `Not close`, none: 'No score' };

/** What a bet counts as: close when any of its moneylines was. */
export function closeness(b: Bet): Closeness {
  const all = b.legs.flatMap((l, i) => legMargin({ ...pickOf(b, i), actual: l.actual, facts: l.facts, result: b.type === 'solo' ? b.result : l.result }) ?? []);
  return !all.length ? 'none' : all.some((m) => m.close) ? 'close' : 'clear';
}
