// BT-336: Won, Lost or Void set on a pick is set on every other bet and leg on that same pick still open: the same player or
// team, stat, game, part of the game and LINE (BT-224, src/lib/sameActual.ts, shares the typed number whatever the line).
// A cash-out or a half belongs to one ticket and never travels, nor does a win by an early lead (BT-256: the book's own rule).
// What cannot be read is the same pick only when it is written the same, on the same game.

import { readLeg, sidesOf, statIn } from './bigSwings';
import { shiftOf } from './badInfo';
import { pickText } from './had';
import { partLine, STAT } from './line';
import { whoId } from './marketRecord';
import { normalize } from './normalize';
import { guessPart, readPart } from './part';
import type { SameNames } from './sameNames';
import { applyChange, betResultChanges, legResultChanges, type SettleChange } from './settle';
import { goalsPick } from './teamGoals';
import { isFootball } from './tidy';
import type { Bet, Leg, Result } from './types';
import { legsGames } from './watched';

export interface ReadPick {
  key: string;
  /** BT-339: all of the key but the number: whose, which stat, over or under, part of the game and day. */
  on: string;
  /** BT-340: the player or team and the stat alone, on that day, whatever the part, the line or the side. */
  about: string;
  /** The number it needs (a team's result: by how much it may miss, a win being 0); null when only its words are known. */
  line: number | null;
  under: boolean;
  /** "Maxey", as typed; '' when only its words are known. */
  who: string;
  games: string[];
  /** Only its words are known: both must name the game. */
  strict: boolean;
}

const sportKey = (sport: string) => (isFootball(sport) ? 'football' : /^(?:nba|basketball)$/.test(normalize(sport)) ? 'nba' : normalize(sport));
/** Words of a line that say nothing more about what it needs. */
const PLAIN = /^(?:over|under|o|u|or|more|to|score|have|record|get|make|total|alt|live|in|the|at|least|q|h|\d.*|[ou]\d.*|[1-4]q|[12]h|ot|et)$/;
const numbers = (text: string) => text.match(/(?<![\w.,])\d+(?:[.,]\d+)?(?![\w.,]*[a-z])/gi)?.length ?? 0;
/** "over 24", "under 24": 24 itself gives the stake back, unlike "24.5". */
const hasPush = (text: string) => /\b(?:over|under|o|u)\s*\d+(?![\d.,]*\d)/i.test(text) && !/\d\s*\+/.test(text);

/** A bet or one not saved yet. */
export type PickBet = Pick<Bet, 'type' | 'betText' | 'part' | 'timeLeft' | 'had' | 'gameDate' | 'placedDate' | 'pair'> & { legs: PickLeg[]; id?: string };
export type PickLeg = Omit<Leg, 'id'> & { id?: string };

/** What a leg is a bet on. Null when it says nothing. */
export function readPick(b: PickBet, l: PickLeg, teams: Map<string, string>, sides: Set<string>, same: SameNames): ReadPick | null {
  const solo = b.type === 'solo';
  const text = (solo ? pickText(l.selection, b.betText) : l.selection).trim();
  if (!text) return null;
  const on = solo ? { part: b.part, timeLeft: b.timeLeft, had: b.had, facts: l.facts } : l;
  const typed = readPart(on.part);
  const said = typed === 'full' ? guessPart(`${text} ${l.market}`) : null;
  const part = said?.part ?? (typed === 'full' && /\bmore\b/i.test(text) ? 'more' : typed);
  // "More" counts from the moment it was placed: the same pick only from the same moment
  const left = on.timeLeft?.trim() || said?.timeLeft;
  const from = part !== 'more' ? '' : left ? normalize(left) : on.had != null ? `had ${on.had}` : l.scoreIn ? `at ${l.scoreIn}` : b.pair ? `pair ${b.pair.id} ${b.legs.indexOf(l)}` : l.id;
  const day = b.gameDate || b.placedDate;
  const games = legsGames([l], day).map((g) => g.key);
  const sport = sportKey(l.sport);
  const as = (who: string, what: unknown[], line: { needed: number; under?: boolean; more?: unknown[] } | null, name = ''): ReadPick => {
    const on = JSON.stringify([sport, day, part, from, who, ...what, !!line?.under]);
    return { key: JSON.stringify([on, line?.needed, ...(line?.more ?? [])]), on, about: JSON.stringify([sport, day, who, ...what]), line: line?.needed ?? null, under: !!line?.under, who: name, games, strict: !line };
  };

  const goals = goalsPick({ ...l, selection: text });
  if (goals) return as(normalize(goals.who), ['goals'], { needed: goals.line.needed, under: goals.line.side === 'under', more: [goals.push] }, goals.who);
  const read = readLeg(b, l, 'pending', teams, sides, new Map());
  if (read) {
    const typedId = whoId(l.sport, read.who.key);
    const who = (same[typedId] ?? typedId).split('|').slice(1).join('|');
    if (read.stat === 'result') {
      const by = read.pick.split('|')[0]!;
      return as(who, ['result'], { needed: by === 'win' ? 0 : -Number(by.replace('spread', '').replace('−', '-')), more: [by] }, read.who.name);
    }
    const line = partLine(text);
    if (line && numbers(text) <= 1) {
      const rest = normalize(text.slice(read.who.name.length)).split(/[^\p{L}\p{N}]+/u).filter((w) => w && !STAT.test(w) && !PLAIN.test(w));
      return as(who, [(statIn(text) ?? statIn(l.market))?.key ?? normalize(l.market), rest.sort().join(' ')], { needed: line.needed + shiftOf(on), under: line.side === 'under', more: [hasPush(text)] }, read.who.name);
    }
  }
  return as('', ['text', normalize(text).replace(/\s+/g, ' '), normalize(l.market)], null);
}

/** A leg that names no game is on the one its player had that day. */
export const samePick = (a: ReadPick, b: ReadPick) => a.key === b.key && sameNight(a, b);
/** On the same game, as far as what they name says. */
export const sameNight = (a: ReadPick, b: ReadPick) => (a.games.some((g) => b.games.includes(g)) || (!a.strict && (!a.games.length || !b.games.length)));

export const resultOf = (b: Bet, l: Leg): Result => (b.type === 'solo' ? b.result : l.result);
export const TRAVELS: ReadonlySet<Result> = new Set(['won', 'lost', 'void']);

export interface ResultFill {
  bet: string;
  /** The leg's place in its bet. */
  index: number;
  result: Result;
}

/** The open legs that take a result set since `was`. `now`: every bet as it is after that. A bet that was not there before gives none. */
export function resultFills(was: Bet[], now: Bet[], teams: Map<string, string>, same: SameNames = {}): ResultFill[] {
  const before = new Map(was.map((b) => [b.id, b]));
  const set = now.flatMap((b) => {
    const old = before.get(b.id);
    if (!old || old === b) return [];
    return b.legs.flatMap((l, i) => {
      const [r, l0] = [resultOf(b, l), old.legs[i]];
      return TRAVELS.has(r) && !l.facts?.lead && l0 && resultOf(old, l0) !== r ? [{ b, l, r }] : [];
    });
  });
  if (!set.length) return [];
  const sides = sidesOf(now);
  const from = set.flatMap(({ b, l, r }) => {
    const pick = readPick(b, l, teams, sides, same);
    return pick ? [{ pick, r }] : [];
  });
  return now.flatMap((b) =>
    b.legs.flatMap((l, index) => {
      if (resultOf(b, l) !== 'pending') return [];
      const pick = readPick(b, l, teams, sides, same);
      const said = new Set(pick ? from.filter((f) => samePick(f.pick, pick)).map((f) => f.r) : []);
      return said.size === 1 ? [{ bet: b.id, index, result: [...said][0]! }] : [];
    }),
  );
}

/** What setting those results changes, by the rules of a click on each (src/lib/settle.ts): one change per bet. A bet that has its result keeps it. */
export function fillChanges(bets: Bet[], fills: ResultFill[]): SettleChange[] {
  const out = new Map<string, SettleChange>();
  const now = new Map(bets.map((b) => [b.id, b]));
  for (const f of fills) {
    const b = now.get(f.bet);
    if (!b) continue;
    const [c] = b.type === 'solo' ? betResultChanges([b], b, f.result) : legResultChanges([b], b.id, f.index, f.result);
    if (!c || (b.result !== 'pending' && c.result !== b.result)) continue;
    now.set(b.id, applyChange(b, c));
    out.set(b.id, { ...out.get(b.id), ...c });
  }
  return [...out.values()];
}

export const ALSO_SET = 'Also set on';
/** "Also set on 1 more: Morant 10 2h pts + Brighton G". */
export const alsoText = (names: string[]) => `${ALSO_SET} ${names.length} more: ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} other${names.length > 4 ? 's' : ''}` : ''}`;
