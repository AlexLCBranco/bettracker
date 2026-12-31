// BT-224: the final number of a player or a team, typed on one bet, for every other bet on the same thing: the same stat in
// the same game and part of it, whatever the line. Only the number travels, never a result, and never over another number.

import { countsOf, pickText } from './had';
import { readLeg, sidesOf } from './bigSwings';
import { finalNumber } from './line';
import { readScore } from './margin';
import { whoId } from './marketRecord';
import { normalize } from './normalize';
import { readPart } from './part';
import type { SameNames } from './sameNames';
import type { Bet, Leg } from './types';
import { legsGames } from './watched';

/** What a leg's number is about. */
interface Subject {
  bet: Bet;
  leg: Leg;
  /** Player or team, stat, day and part. */
  key: string;
  games: string[];
}

function subjectsOf(bets: Bet[], all: Bet[], teams: Map<string, string>, same: SameNames): Subject[] {
  const sides = sidesOf(all);
  return bets.flatMap((bet) =>
    bet.legs.flatMap((l) => {
      const solo = bet.type === 'solo';
      const leg: Leg = solo ? { ...l, selection: pickText(l.selection, bet.betText), part: bet.part, timeLeft: bet.timeLeft, had: bet.had, result: bet.result } : l;
      const said = readLeg(bet, l, leg.result, teams, sides, new Map());
      if (!said) return [];
      const part = readPart(leg.part);
      // "More" counts from the moment it was placed: the same number only from the same moment
      const from = part !== 'more' ? '' : leg.timeLeft?.trim() ? normalize(leg.timeLeft) : leg.had != null ? `had ${leg.had}` : l.id;
      const id = whoId(l.sport, said.who.key);
      const day = bet.gameDate || bet.placedDate;
      return [{ bet, leg, key: [same[id] ?? id, said.stat, day, part, from].join('|'), games: legsGames([l], day).map((g) => g.key) }];
    }),
  );
}

/** A leg that names no game is on the one its player had that day. */
const sameGame = (a: Subject, b: Subject) => a.key === b.key && (!a.games.length || !b.games.length || a.games.some((g) => b.games.includes(g)));

/** The leg a pick is, and every other leg on the same thing with the same number typed (whatever its line). */
export function sameTyped(bets: Bet[], betId: string, index: number, teams: Map<string, string>, same: SameNames = {}): { bet: Bet; index: number }[] {
  const at = bets.find((b) => b.id === betId);
  const id = at?.legs[index]?.id;
  if (!at || !id) return [];
  const all = subjectsOf(bets.filter((b) => b === at || b.legs.some((l) => l.actual.trim())), bets, teams, same);
  const own = all.find((s) => s.leg.id === id);
  const typed = own && countsOf(own.leg)?.part;
  if (!own || typed == null) return [{ bet: at, index }];
  return all.filter((s) => s.leg.id === id || (sameGame(s, own) && countsOf(s.leg)?.part === typed)).map((s) => ({ bet: s.bet, index: s.bet.legs.findIndex((l) => l.id === s.leg.id) }));
}

/** The number as another bet on the same part takes it: "28 total" is this bet's own way to say it. Null when only the whole game's is known. */
export function carried(leg: Leg): string | null {
  const text = leg.actual.trim();
  const counts = countsOf(leg);
  if (!counts || counts.part === finalNumber(text)) return text;
  return counts.part == null ? null : String(counts.part);
}

export interface ActualFill {
  bet: string;
  /** The leg's place in its bet. */
  index: number;
  actual: string;
}

/** The legs that take a number typed since `was`: the ones on the same thing with none. `now`: every bet as it is after the save. */
export function actualFills(was: Bet[], now: Bet[], teams: Map<string, string>, same: SameNames = {}): ActualFill[] {
  const before = new Map(was.map((b) => [b.id, b]));
  const typed = new Set(now.flatMap((b) => (before.get(b.id) === b ? [] : b.legs.flatMap((l, i) => (l.actual.trim() && l.actual !== before.get(b.id)?.legs[i]?.actual ? [l.id] : [])))));
  if (!typed.size) return [];
  const all = subjectsOf(now, now, teams, same);
  const from = all.filter((s) => typed.has(s.leg.id));
  return all.flatMap((s) => {
    if (s.leg.actual.trim()) return [];
    const actual = from.filter((f) => sameGame(f, s)).map((f) => carried(f.leg)).find(Boolean);
    return actual ? [{ bet: s.bet.id, index: s.bet.legs.findIndex((l) => l.id === s.leg.id), actual }] : [];
  });
}

/** The legs whose number is not what another bet on the same thing has, each with that other number as typed. */
export function otherActuals(bets: Bet[], teams: Map<string, string>, same: SameNames = {}): Map<string, string> {
  const out = new Map<string, string>();
  const by = new Map<string, Subject[]>();
  for (const s of subjectsOf(bets.filter((b) => b.legs.some((l) => l.actual.trim())), bets, teams, same)) if (s.leg.actual.trim()) by.set(s.key, [...(by.get(s.key) ?? []), s]);
  // "118-115" and "118-115 OT" are one score
  const score = (s: Subject) => readScore(s.leg.actual);
  const said = (s: Subject) => countsOf(s.leg)?.part ?? (score(s) ? `${score(s)!.own}-${score(s)!.other}` : normalize(s.leg.actual));
  for (const group of by.values())
    for (const s of group) {
      const other = group.find((o) => sameGame(s, o) && said(o) !== said(s) && carried(o.leg) && carried(s.leg));
      if (other) out.set(s.leg.id, other.leg.actual.trim());
    }
  return out;
}
