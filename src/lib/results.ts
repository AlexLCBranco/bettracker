// BT-246: results that come in by themselves. Once an NBA game is final, what happened on a bet on it is filled in, a bet
// not settled is settled, and one marked the other way is corrected, all with the app's own settle rules
// (src/lib/settle.ts). Pure: AppProvider plans it when the bets and the schedule are loaded, /api/results saves it, and
// src/components/ResultsIn.tsx says it ("Results are in"), until he has seen it.
//
// Every change is kept as a note (table `auto_results`): what each bet was and became, so Undo puts it back. A pick with a
// note is never looked at again, and a bet he undid is not either. What he typed in "What happened" is never written over.

import { findNbaGame, type NbaSchedule } from './boxScore';
import { nameOf } from './cards';
import { chainDutchIds, groupOutcome, rowKeyOf } from './dutch';
import { dutchName } from './dutchName';
import type { DutchNotes } from './dutchNotes';
import { marginText, moneylineTeam, pickOf, scoreMargin } from './margin';
import { findGame } from './ppBoard';
import type { SameNames } from './sameNames';
import { applyChange, betResultChanges, legResultChanges } from './settle';
import { splitGames, tidyText, type NameCasing } from './tidy';
import { RESULT_LABEL, RESULTS, type Bet, type BetInput, type Result } from './types';

/** Only games from this NBA day on: the bets from before it stay as he left them. */
export const RESULTS_SINCE = '2026-12-25';
/** A bet's own date can be a day off its game's (src/lib/boxScore.ts, findNbaGame). */
const FIRST_BET_DAY = '2026-12-24';

/** What of a bet a note can put back. `legs`: only the ones that changed. */
export interface BetState {
  result: Result;
  cashout: number | null;
  odds: number;
  fullOdds: number | null;
  legs: { i: number; selection: string; actual: string; result: Result }[];
}

export interface NoteBet {
  id: string;
  /** The picks read ("0022600437|BOS"): never read again on this bet. */
  picks: string[];
  /** The bet's `updatedAt` when this was planned: changed since, nothing is done. */
  stamp: string;
  /** Gone once the note was seen. */
  was?: BetState;
  now?: BetState;
}

export const NOTE_KINDS = ['filled', 'settled', 'corrected'] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

/** One line of the notice: a bet, or a dutch as the one bet it is (its twin with it, BT-212). */
export interface ResultNote {
  id: string;
  at: string;
  kind: NoteKind;
  /** Its row in the Bets log. */
  key: string;
  name: string;
  /** "Settled: Won", "Corrected: Lost → Won", "Filled in". */
  said: string;
  /** "Celtics ML → 118-112 · won by 6". */
  lines: string[];
  bets: NoteBet[];
  seen?: boolean;
  undone?: boolean;
}

export interface ResultsContext {
  schedule: NbaSchedule;
  teams: Map<string, string>;
  notes: ResultNote[];
  names?: NameCasing;
  sameNames?: SameNames;
  dutchNotes?: DutchNotes;
}

export interface Final {
  id: string;
  date: string;
  away: string;
  home: string;
  score: [away: number, home: number];
  overtime: boolean;
}

/** A game's final score from the schedule (the one Tonight's squares show); null while it has none. */
export function finalOf(schedule: NbaSchedule, id: string): Final | null {
  const g = schedule.games.find((x) => x[0] === id);
  const s = /^(\d+)-(\d+)$/.exec(g?.[6] ?? '');
  return g && s ? { id, date: g[1], away: g[2], home: g[3], score: [Number(s[1]), Number(s[2])], overtime: !!g[7] } : null;
}

/** What a pick came to. */
interface Read {
  /** The game and what in it: the pick's name in a note. */
  pick: string;
  actual: string;
  result: 'won' | 'lost' | 'void';
  /** What the notice says after the pick. */
  text: string;
}

const isBasketball = (sport: string) => !sport.trim() || /nba|bask|basq/i.test(sport);

/** The final of the game a team's pick is on: the leg's own game, or that day's only one when it names none. */
function teamFinal(b: Bet, i: number, team: string, c: ResultsContext): Final | null {
  const leg = b.legs[i]!;
  const day = b.gameDate || b.placedDate;
  const typed = splitGames(leg.game);
  if (!typed.length && !isBasketball(leg.sport)) return null;
  const games = typed.length ? typed : [findGame(pickOf(b, i).text, day, c, { sport: 'NBA', teams: new Map() }, {})];
  for (const text of games) {
    const g = text ? findNbaGame(c.schedule, c.teams, text, day) : null;
    if (g && (g.away === team || g.home === team)) return finalOf(c.schedule, g.id);
  }
  return null;
}

function readMoneyline(b: Bet, i: number, c: ResultsContext): Read | null {
  const team = moneylineTeam(pickOf(b, i));
  const f = team ? teamFinal(b, i, team, c) : null;
  if (!f || f.date < RESULTS_SINCE) return null;
  const [own, other] = f.home === team ? [f.score[1], f.score[0]] : f.score;
  if (own === other) return null;
  const actual = `${own}-${other}${f.overtime ? ' OT' : ''}`;
  return { pick: `${f.id}|${team}`, actual, result: own > other ? 'won' : 'lost', text: `${actual} · ${marginText(scoreMargin(actual, 'pending')!)}` };
}

/** The results the app may settle or correct; a cash-out, a void or a half is his own word. */
const OPEN: Result[] = ['pending', 'won', 'lost'];
const stateOf = (b: Bet, legs: number[]): BetState => ({
  result: b.result,
  cashout: b.cashout,
  odds: b.odds,
  fullOdds: b.fullOdds ?? null,
  legs: legs.map((i) => ({ i, selection: b.legs[i]!.selection, actual: b.legs[i]!.actual, result: b.legs[i]!.result })),
});

/** Bets that are one line: a dutch's, and two identical ones (BT-212). */
function unitsOf(bets: Bet[]): Bet[][] {
  const units: { ids: Set<string>; bets: Bet[] }[] = [];
  for (const b of bets) {
    const ids = [b.id, ...(b.dutchId ? [`dutch:${b.dutchId}`] : []), ...(b.pair ? [`pair:${b.pair.id}`] : [])];
    const on = units.filter((u) => ids.some((id) => u.ids.has(id)));
    const unit = { ids: new Set([...on.flatMap((u) => [...u.ids]), ...ids]), bets: [...on.flatMap((u) => u.bets), b] };
    for (const u of on) units.splice(units.indexOf(u), 1);
    units.push(unit);
  }
  return units.map((u) => u.bets);
}

const OUTCOME = { ...RESULT_LABEL, even: 'Even' };
const outcomeOf = (bets: Bet[]) => OUTCOME[bets[0]!.dutchId ? groupOutcome(bets) : bets[0]!.result];

/** What to change now that games are over, a note per bet (or dutch); [] when there is nothing. `bets`: every bet, as stored. */
export function planResults(bets: Bet[], c: ResultsContext): ResultNote[] {
  const undone = new Set(c.notes.flatMap((n) => (n.undone ? n.bets.map((b) => b.id) : [])));
  const done = new Set(c.notes.flatMap((n) => n.bets.flatMap((b) => b.picks.map((p) => `${b.id}|${p}`))));
  const now = new Map(bets.map((b) => [b.id, b]));
  const touched = new Map<string, { picks: Set<string>; lines: Set<string> }>();
  const touch = (id: string, read: Read, line: string) => {
    const t = touched.get(id) ?? { picks: new Set<string>(), lines: new Set<string>() };
    t.picks.add(read.pick);
    t.lines.add(line);
    touched.set(id, t);
  };
  for (const { id, gameDate, placedDate, legs } of bets) {
    if (undone.has(id) || (gameDate || placedDate) < FIRST_BET_DAY) continue;
    legs.forEach((_, i) => {
      const b = now.get(id)!;
      const read = readMoneyline(b, i, c);
      if (!read || done.has(`${id}|${read.pick}`)) return;
      const line = `${tidyText(pickOf(b, i).text, c.names)} → ${read.text}`;
      if (!b.legs[i]!.actual.trim()) {
        now.set(id, { ...b, legs: b.legs.map((l, j) => (j === i ? { ...l, actual: read.actual } : l)) });
        touch(id, read, line);
      }
      const is = b.type === 'solo' ? b.result : b.legs[i]!.result;
      if (is === read.result || !OPEN.includes(is) || !OPEN.includes(b.result)) return;
      const cur = now.get(id)!;
      const group = cur.dutchId ? [...now.values()].filter((x) => x.dutchId === cur.dutchId) : [cur];
      for (const change of cur.type === 'solo' ? betResultChanges(group, cur, read.result) : legResultChanges(group, id, i, read.result)) {
        now.set(change.id, applyChange(now.get(change.id)!, change));
        touch(change.id, read, line);
      }
    });
  }

  const inChain = chainDutchIds(bets);
  const at = new Date().toISOString();
  return unitsOf(bets.filter((b) => touched.has(b.id))).map((unit): ResultNote => {
    // a dutch is named and judged by all its splits, the ones not touched too
    const { dutchId } = unit[0]!;
    const all = dutchId ? bets.filter((b) => b.dutchId === dutchId) : [unit[0]!];
    const [before, after] = [outcomeOf(all), outcomeOf(all.map((b) => now.get(b.id)!))];
    const moved = unit.filter((b) => now.get(b.id)!.result !== b.result);
    const kind: NoteKind = moved.some((b) => b.result !== 'pending') ? 'corrected' : moved.length ? 'settled' : 'filled';
    const twins = unit.some((b) => b.pair && unit.some((x) => x !== b && x.pair?.id === b.pair!.id));
    return {
      id: crypto.randomUUID(),
      at,
      kind,
      key: rowKeyOf(unit[0]!, inChain),
      name: `${dutchId ? dutchName(c.dutchNotes?.[dutchId], all, c.names) : nameOf(all[0]!, c.names) || 'Bet'}${twins ? ' ×2' : ''}`,
      said: kind === 'filled' ? 'Filled in' : kind === 'settled' ? (after === OUTCOME.pending ? 'Partly settled' : `Settled: ${after}`) : before === after ? 'Corrected' : `Corrected: ${before} → ${after}`,
      lines: [...new Set(unit.flatMap((b) => [...touched.get(b.id)!.lines]))],
      bets: unit.map((b) => {
        const next = now.get(b.id)!;
        const changed = b.legs.flatMap((l, i) => (l.actual !== next.legs[i]!.actual || l.result !== next.legs[i]!.result ? [i] : []));
        return { id: b.id, picks: [...touched.get(b.id)!.picks], stamp: b.updatedAt, was: stateOf(b, changed), now: stateOf(next, changed) };
      }),
    };
  });
}

/** The patch that takes a bet from one state to the other, leaving alone whatever is not as `from` says any more (he changed it since); null when nothing is left. */
export function movePatch(b: Bet, from: BetState, to: BetState): Partial<BetInput> | null {
  const patch: Partial<BetInput> = {};
  const legs = b.legs.map(({ id: _id, ...l }, i) => {
    void _id;
    const f = from.legs.find((x) => x.i === i && x.selection === l.selection);
    const t = to.legs.find((x) => x.i === i);
    if (!f || !t) return l;
    return { ...l, actual: l.actual === f.actual ? t.actual : l.actual, result: l.result === f.result ? t.result : l.result };
  });
  if (legs.some((l, i) => l.actual !== b.legs[i]!.actual || l.result !== b.legs[i]!.result)) patch.legs = legs;
  if (from.result !== to.result && b.result === from.result) Object.assign(patch, { result: to.result, cashout: to.cashout });
  if ((from.odds !== to.odds || from.fullOdds !== to.fullOdds) && b.odds === from.odds && (b.fullOdds ?? null) === from.fullOdds) Object.assign(patch, { odds: to.odds, fullOdds: to.fullOdds });
  return Object.keys(patch).length ? patch : null;
}

/** A note once he has seen it: only what must never be done again. */
export const seenNote = (n: ResultNote): ResultNote => ({ ...n, seen: true, lines: [], bets: n.bets.map(({ id, picks, stamp }) => ({ id, picks, stamp })) });

/** The notes the notice shows, newest first. */
export const unseen = (notes: ResultNote[]) => notes.filter((n) => !n.seen).sort((a, b) => b.at.localeCompare(a.at));

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const amount = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const isResult = (v: unknown): v is Result => RESULTS.includes(v as Result);

function readState(raw: unknown): BetState | undefined {
  const s = raw as Partial<BetState> | null | undefined;
  const odds = amount(s?.odds);
  if (!s || odds == null || !isResult(s.result) || !Array.isArray(s.legs)) return undefined;
  const legs = s.legs.flatMap((l) => (l && Number.isInteger(l.i) && typeof l.selection === 'string' && typeof l.actual === 'string' && isResult(l.result) ? [{ i: l.i, selection: l.selection, actual: l.actual, result: l.result }] : []));
  return legs.length === s.legs.length ? { result: s.result, cashout: amount(s.cashout), odds, fullOdds: amount(s.fullOdds), legs } : undefined;
}

/** A note as sent or stored; null when it is not one. */
export function readNote(raw: unknown): ResultNote | null {
  const n = raw as Partial<ResultNote> | null;
  if (!n || typeof n !== 'object' || !text(n.id, 100) || !text(n.at, 40) || !NOTE_KINDS.includes(n.kind as NoteKind) || !Array.isArray(n.bets) || !n.bets.length) return null;
  const bets = n.bets.flatMap((b): NoteBet[] => {
    if (!b || typeof b.id !== 'string' || typeof b.stamp !== 'string' || !Array.isArray(b.picks)) return [];
    const [was, now] = [readState(b.was), readState(b.now)];
    return [{ id: b.id, picks: b.picks.filter((p) => typeof p === 'string'), stamp: b.stamp, ...(was && now ? { was, now } : {}) }];
  });
  if (bets.length !== n.bets.length) return null;
  return {
    id: text(n.id, 100),
    at: text(n.at, 40),
    kind: n.kind!,
    key: text(n.key, 200),
    name: text(n.name, 300),
    said: text(n.said, 100),
    lines: Array.isArray(n.lines) ? n.lines.map((l) => text(l, 400)).filter(Boolean) : [],
    bets,
    ...(n.seen === true ? { seen: true } : {}),
    ...(n.undone === true ? { undone: true } : {}),
  };
}
