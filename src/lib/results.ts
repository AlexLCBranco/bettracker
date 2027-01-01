// BT-246: results that come in by themselves. Once an NBA game is final, what happened on a bet on it is filled in, a bet
// not settled is settled, and one marked the other way is corrected, all with the app's own settle rules
// (src/lib/settle.ts). Pure: AppProvider plans it when the bets and the schedule are loaded, /api/results saves it, and
// src/components/ResultsIn.tsx says it ("Results are in"), until he has seen it.
//
// BT-247: a player's number too, from the game's box score (src/lib/playerBox.ts, asked for by /api/box-scores for the games
// `boxesNeeded` names). What could not be read is a line of the notice too, once, and changes nothing.
//
// Every change is kept as a note (table `auto_results`): what each bet was and became, so Undo puts it back. A pick with a
// note is never looked at again, and a bet he undid is not either. What he typed in "What happened" is never written over.

import { inferLeg } from './actuals';
import { readLeg, sidesOf } from './bigSwings';
import { findNbaGame, nbaTeamName, teamOf, type NbaSchedule } from './boxScore';
import { earlyRule, leadOf } from './earlyLead';
import { boxCheck, checkText, ownLeg } from './extras';
import { partLine } from './line';
import { nameOf } from './cards';
import { chainDutchIds, groupOutcome, rowKeyOf } from './dutch';
import { dutchName } from './dutchName';
import type { DutchNotes } from './dutchNotes';
import { countsOf } from './had';
import { factsMark } from './facts';
import { namesOf } from './nicknames';
import { marginText, moneylineTeam, pickOf, scoreMargin } from './margin';
import { whoId } from './marketRecord';
import { normalize } from './normalize';
import { guessPart, readPart } from './part';
import { hadAfter, minutesOf, NO_NAME, readPlayer, typedOther, type BoxScores, type PlayerLine, type PlayerRead } from './playerBox';
import { findGame, learnTeams, pastLegs, type Known } from './ppBoard';
import type { RosterPlayer } from './playerBio';
import type { SameNames } from './sameNames';
import { sameTyped } from './sameActual';
import { applyChange, betResultChanges, leadChanges, legResultChanges, type SettleChange } from './settle';
import { teamIn } from './teamPick';
import { splitGames, tidyText, type NameCasing } from './tidy';
import { type HadFact, type LegFacts, type MinutesFact, RESULT_LABEL, RESULTS, type Bet, type Leg, type BetInput, type Result } from './types';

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
  legs: { i: number; selection: string; actual: string; result: Result; /** BT-256: won by an early lead. */ lead?: true }[];
}

/** BT-256: what the app could not read and asks: did the team that lost lead by enough. The answer settles these picks. */
export interface Ask {
  text: string;
  actual: string;
  legs: { bet: string; i: number }[];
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

/** 'unread' (BT-247): nothing changed, the bet is left to him. */
export const NOTE_KINDS = ['filled', 'settled', 'corrected', 'unread'] as const;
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
  asks?: Ask[];
  /** BT-257: picks whose typed number is not the box score's, and would be settled another way by it. */
  checks?: { bet: string; i: number }[];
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
  /** BT-361: every NBA player with his team, when it was asked for (`asksRoster`). */
  roster?: RosterPlayer[];
  /** The box scores at hand. */
  boxes?: BoxScores;
  /** The games whose box score was asked for just now: one of these not in `boxes` could not be read. */
  asked?: string[];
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
  /** BT-256: won by an early lead. */
  lead?: true;
}
/** One that is left to him, and why. */
type Unread = Pick<Read, 'pick' | 'text'> & { actual?: undefined; ask?: Pick<Ask, 'text' | 'actual'> };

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

/** The last day with a final score. */
const newestDay = (c: ResultsContext) => c.schedule.games.reduce((d, g) => (g[6] && g[1] > d ? g[1] : d), '');

/** What a pregame moneyline's pick ends with once its team lost: read again where BT-246 had it lost by the score alone. */
const LEAD = 'lead';

function readMoneyline(b: Bet, i: number, c: ResultsContext): Read | Unread | null {
  const team = moneylineTeam(pickOf(b, i));
  const f = team ? teamFinal(b, i, team, c) : null;
  if (!f || f.date < RESULTS_SINCE) return null;
  const [own, other] = f.home === team ? [f.score[1], f.score[0]] : f.score;
  if (own === other) return null;
  const actual = `${own}-${other}${f.overtime ? ' OT' : ''}`;
  const text = `${actual} · ${marginText(scoreMargin(actual, 'pending')!)}`;
  const pick = `${f.id}|${team}`;
  const rule = own > other || !OPEN.includes(resultOf(b, i)) ? null : earlyRule(b, i);
  if (!rule) return { pick, actual, result: own > other ? 'won' : 'lost', text };
  // BT-256: a pregame one is not lost until the biggest lead is known
  const box = c.boxes?.[f.id];
  const lead = box?.teams?.[f.away === team ? 0 : 1].lead;
  if (lead != null) return { pick: `${pick}|${LEAD}`, actual, result: lead >= rule.by ? 'won' : 'lost', text: `${text}, led by ${lead}`, ...(lead >= rule.by ? { lead: true as const } : {}) };
  // the box score comes a while after the game: asked only once it says nothing, or is still not there after a later day's games
  if (resultOf(b, i) !== 'pending' || !(box || (c.asked?.includes(f.id) && newestDay(c) > f.date))) return null;
  const ask = `Lost the game. Did they lead by ${rule.by}+?`;
  return { pick: `?${pick}|${LEAD}`, text: `${ask} (${actual})`, ask: { text: ask, actual } };
}

/** BT-256: the game of a pregame moneyline whose team lost: its biggest lead is needed. */
function leadGame(b: Bet, i: number, c: ResultsContext): { pick: string; unread: string; games: Final[] } | null {
  const team = OPEN.includes(resultOf(b, i)) && earlyRule(b, i) && moneylineTeam(pickOf(b, i));
  const f = team ? teamFinal(b, i, team, c) : null;
  if (!f || f.date < RESULTS_SINCE || (f.home === team ? f.score[1] >= f.score[0] : f.score[0] >= f.score[1])) return null;
  const pick = `${f.id}|${team}|${LEAD}`;
  return { pick, unread: `?${pick}`, games: [f] };
}

/** BT-257: the game of a moneyline, a spread, a team's total or a game's total, on the whole game: both teams' numbers are said under it. */
function teamsGame(b: Bet, i: number, c: ResultsContext, shared: Shared): Final | null {
  const { text, market, sport, part } = pickOf(b, i);
  const leg = b.legs[i]!;
  if (!isBasketball(sport) || readPart(part) !== 'full' || guessPart(`${text} ${market}`)) return null;
  const said = readLeg(b, leg, 'pending', c.teams, shared.sides, NO_NAMES);
  const team = moneylineTeam(pickOf(b, i)) ?? (said?.team ? said.who.key : null);
  if (team) {
    const f = teamFinal(b, i, team, c);
    return f && f.date >= RESULTS_SINCE ? f : null;
  }
  // no player and no team alone has a line this high
  const typed = splitGames(leg.game);
  if (typed.length !== 1 || (partLine(text)?.needed ?? 0) < GAME_TOTAL) return null;
  const g = findNbaGame(c.schedule, c.teams, typed[0]!, b.gameDate || b.placedDate);
  const f = g && finalOf(c.schedule, g.id);
  return f && f.date >= RESULTS_SINCE ? f : null;
}
export const GAME_TOTAL = 160;

/** BT-257: what the box scores say of a leg, to be kept on it once. */
export interface FactFound {
  bet: string;
  i: number;
  /** The leg's selection when it was read: another by now, nothing is kept. */
  selection: string;
  /** Missing on one that only says a correction. */
  box?: string[];
  says?: string;
  /** BT-343: `says` was read before, and the box score has another number now. */
  fixed?: true;
  /** BT-343: what he had coming in by the box score now; `offer`: it would turn a settled bet round, so he is asked. */
  had?: { now: number; offer?: true };
  /** BT-281: his minutes, for a bet on part of the game. */
  min?: MinutesFact;
}

/** BT-281: his minutes were read, and BT-290 when in the game the bet was saved, where they say anything of that. */
const hasClock = (l: Leg) => {
  const m = l.facts?.min;
  return !!m && (m.at !== undefined || (m.in == null && m.after == null));
};

/** The legs whose box score is here and not read yet. */
export function planFacts(bets: Bet[], c: ResultsContext, shared: Shared = sharedOf(bets, c)): FactFound[] {
  const { undone } = doneOf(c.notes);
  return bets.flatMap((b) =>
    undone.has(b.id) || (b.gameDate || b.placedDate) < FIRST_BET_DAY
      ? []
      : b.legs.flatMap((l, i): FactFound[] => {
          if (!c.boxes) return [];
          const min = hasClock(l) ? null : playerMinutes(b, i, c, shared);
          // read before BT-281 or BT-290: its minutes only
          if (l.facts?.box) return min ? [{ bet: b.id, i, selection: l.selection, box: l.facts.box, min }] : [];
          const of = { bet: b.id, i, selection: l.selection };
          const f = teamsGame(b, i, c, shared);
          if (f) {
            const box = c.boxes[f.id];
            return box ? [{ ...of, box: (box.teams ?? []).flatMap((t, k) => (t.line ? [`${nbaTeamName(k ? f.home : f.away)} ${t.line}`] : [])) }] : [];
          }
          const read = playerRead(b, i, c, shared)?.read;
          const said = read && !('why' in read) ? { box: read.extras ? [read.extras] : [], says: read.actual } : null;
          return said || min ? [{ ...of, ...(said ?? { box: [] }), ...(min ? { min } : {}) }] : [];
        }),
  );
}

/** The bets with what was found on their legs. */
export function withFound(bets: Bet[], found: FactFound[]): Bet[] {
  const by = new Map<string, FactFound[]>();
  for (const f of found) by.set(f.bet, [...(by.get(f.bet) ?? []), f]);
  return bets.map((b) => (by.get(b.id) ?? []).reduce(withOne, b));
}
function withOne(b: Bet, f: FactFound): Bet {
  const l = b.legs[f.i];
  if (!l || l.selection !== f.selection) return b;
  const facts: LegFacts = { ...l.facts };
  if (f.box && (!facts.box || (f.fixed && facts.says))) Object.assign(facts, { box: f.box }, f.says ? { says: f.says } : {}, f.fixed ? { fixed: true } : {});
  if (f.min && !hasClock(l)) facts.min = f.min;
  const moves = f.had && canChange(l) ? f.had : null;
  if (moves) {
    const { now: _now, offer: _offer, ...h } = facts.had!;
    void [_now, _offer];
    facts.had = { ...h, ...(moves.now === h.typed ? {} : { now: moves.now, ...(moves.offer ? { offer: true as const } : {}) }) };
  }
  if (JSON.stringify(facts) === JSON.stringify(l.facts ?? {})) return b;
  const had = moves ? (moves.offer ? facts.had!.typed : moves.now) : null;
  const solo = b.type === 'solo';
  return { ...b, ...(had != null && solo ? { had } : {}), legs: b.legs.map((x, i) => (i === f.i ? { ...x, ...(had != null && !solo ? { had } : {}), facts } : x)) };
}

/** BT-343: the box score agreed with what he typed when the bet was saved, and says from which point of the game: only then a correction can be told. */
export const canChange = (l: Pick<Leg, 'facts'>): boolean => {
  const h = l.facts?.had;
  return !!h?.at && h.typed === h.box && !h.kept;
};

/** What a pick had coming in by these box scores, where that is another number than it goes by. */
export function hadFound(b: Bet, i: number, line: Pick<PlayerLine, 'names' | 'stat'>, games: string[], boxes: BoxScores): FactFound[] {
  const l = b.legs[i]!;
  const h = l.facts?.had;
  if (!h || !canChange(l)) return [];
  const said = games.flatMap((id) => (boxes[id] ? (hadAfter(line, boxes[id], h.at!) ?? []) : []));
  const own = ownLeg(b, i);
  const now = said[0];
  if (said.length !== 1 || now == null || now === (h.offer ? h.now : own.had)) return [];
  const is = resultOf(b, i);
  const found = { bet: b.id, i, selection: l.selection };
  if ((is !== 'won' && is !== 'lost') || now === h.typed) return [{ ...found, had: { now } }];
  const by = own.actual.trim() ? inferLeg({ ...own, had: now }, own.actual) : null;
  return by ? [{ ...found, had: { now, ...(by === is ? {} : { offer: true as const }) } }] : [];
}

/** BT-343: the numbers coming in that the box scores of finished games have otherwise. `again`: of a game read before too. */
export function planHad(bets: Bet[], c: ResultsContext, again = false, shared: Shared = sharedOf(bets, c)): FactFound[] {
  const { undone } = doneOf(c.notes);
  return bets.flatMap((b) =>
    undone.has(b.id)
      ? []
      : b.legs.flatMap((l, i) => {
          const p = c.boxes && canChange(l) && (again || !l.facts?.box) ? playerPick(b, i, c, shared, true) : null;
          return p ? hadFound(b, i, p.line, p.games.map((g) => g.id), c.boxes!) : [];
        }),
  );
}

/** For how many days after a game its box score is asked for again. */
const FIX_DAYS = 3;
/** BT-343: the finished games whose numbers can still be corrected under a bet: read once already, and only a few days old. */
export function gamesToCheck(bets: Bet[], c: ResultsContext): string[] {
  const { undone } = doneOf(c.notes);
  const shared = sharedOf(bets, c);
  const newest = newestDay(c);
  const out = new Set<string>();
  for (const b of bets) {
    if (undone.has(b.id) || (b.gameDate || b.placedDate) < FIRST_BET_DAY) continue;
    b.legs.forEach((l, i) => {
      if (!l.facts?.says && !(canChange(l) && l.facts?.box)) return;
      for (const g of playerPick(b, i, c, shared, true)?.games ?? []) if ((Date.parse(newest) - Date.parse(g.date)) / 86_400_000 <= FIX_DAYS) out.add(g.id);
    });
  }
  return [...out].sort().slice(-MAX_BOXES);
}

/** BT-343: what those box scores, read again, have otherwise. */
export function planFixes(bets: Bet[], c: ResultsContext): FactFound[] {
  const { undone } = doneOf(c.notes);
  const shared = sharedOf(bets, c);
  const numbers = bets.flatMap((b) =>
    undone.has(b.id)
      ? []
      : b.legs.flatMap((l, i): FactFound[] => {
          const read = l.facts?.box && l.facts.says ? playerRead(b, i, c, shared)?.read : null;
          return read && !('why' in read) && read.actual !== l.facts!.says ? [{ bet: b.id, i, selection: l.selection, box: read.extras ? [read.extras] : [], says: read.actual, fixed: true }] : [];
        }),
  );
  return [...planHad(bets, c, true, shared), ...numbers];
}

/** At most this many box scores are asked for at once; the rest on the next visit. */
export const MAX_BOXES = 20;
const NO_NAMES: NameCasing = new Map();

/** A player's line on a finished game. */
interface PlayerPick {
  /** The name typed: its id in "Players & teams", and as he wrote it. */
  id: string;
  name: string;
  /** What a note keeps of it once read, and once it could not be: with the names joined to it, so that joining one has it read again. */
  pick: string;
  unread: string;
  line: PlayerLine;
  /** The games it can be on; `waits`: one of them is not over. */
  games: Final[];
  waits: boolean;
}

/** What is worked out once for all the bets. */
export interface Shared {
  sides: Set<string>;
  known: () => Known;
}
export function sharedOf(bets: Bet[], c: ResultsContext): Shared {
  let known: Known | null = null;
  return { sides: sidesOf(bets), known: () => (known ??= { ...learnTeams(pastLegs(bets, []), c, c.sameNames ?? {}), roster: c.roster }) };
}

/** BT-361: an open pick names no game and his own bets do not say which it is on: the NBA's rosters may (`roster`). */
export function asksRoster(bets: Bet[], c: ResultsContext): boolean {
  const shared = sharedOf(bets, c);
  const newest = newestDay(c);
  return bets.some((b) => {
    const day = b.gameDate || b.placedDate;
    if (b.result !== 'pending' || day > newest || day < FIRST_BET_DAY) return false;
    return b.legs.some((l, i) => !splitGames(l.game).length && resultOf(b, i) === 'pending' && !!playerOn(b, i, c, shared) && !findGame(pickOf(b, i).text, day, c, shared.known(), c.sameNames ?? {}));
  });
}

/** The games a player's pick can be on: the leg's own, else his team's that day, else (the sport said) any of that day. */
export function playerGames(b: Bet, i: number, c: ResultsContext, shared: Shared): string[] {
  const leg = b.legs[i]!;
  const day = b.gameDate || b.placedDate;
  const idOf = (text: string) => findNbaGame(c.schedule, c.teams, text, day)?.id ?? [];
  const typed = splitGames(leg.game);
  if (typed.length) return typed.flatMap(idOf);
  const sure = findGame(pickOf(b, i).text, day, c, shared.known(), c.sameNames ?? {});
  if (sure) return [idOf(sure)].flat();
  return leg.sport.trim() ? c.schedule.games.flatMap((g) => (g[1] === day ? [g[0]] : [])) : [];
}

/** BT-362: the NBA games a pick on a team can be on: the leg's own, else its team's that day. */
export function teamGames(b: Bet, i: number, c: ResultsContext, shared: Shared): string[] {
  const leg = b.legs[i]!;
  if (!isBasketball(leg.sport)) return [];
  const team = splitGames(leg.game).length ? null : teamOf(c.teams, teamIn({ ...leg, selection: pickOf(b, i).text })?.name ?? '');
  const day = b.gameDate || b.placedDate;
  return team ? c.schedule.games.flatMap((g) => (g[1] === day && (g[2] === team || g[3] === team) ? [g[0]] : [])) : splitGames(leg.game).length ? playerGames(b, i, c, shared) : [];
}

/** BT-289: the one player these bets are about (of the lost picks, when only they name one), and the finished NBA games they are on. */
export function playersOn(on: Bet[], all: Bet[], c: ResultsContext): { player: string | null; sport: string; games: string[] } {
  const shared = sharedOf(all, c);
  const legs = on.flatMap((b) => b.legs.map((leg, i) => ({ b, i, leg, lost: (b.type === 'solo' ? b.result : leg.result) === 'lost' })));
  const said = legs.flatMap(({ b, leg, lost }) => {
    const s = readLeg(b, leg, 'pending', c.teams, shared.sides, NO_NAMES);
    return s && !s.team ? [{ lost, ...s.who }] : [];
  });
  const one = (list: typeof said) => (new Set(list.map((x) => x.key)).size === 1 ? list[0]!.name : null);
  const games = legs.flatMap(({ b, i, leg }) => (isBasketball(leg.sport) ? playerGames(b, i, c, shared) : []));
  return { player: one(said) ?? one(said.filter((x) => x.lost)), sport: legs[0]?.leg.sport ?? '', games: [...new Set(games)].filter((id) => finalOf(c.schedule, id)) };
}

/** `any`: a "More" bet with nothing said of what he had too (BT-281: his minutes are known without it). */
function playerPick(b: Bet, i: number, c: ResultsContext, shared: Shared, any = false): PlayerPick | null {
  const on = playerOn(b, i, c, shared, any);
  const games = on?.ids.flatMap((id) => finalOf(c.schedule, id) ?? []) ?? [];
  if (!on || !games.length || games.some((g) => g.date < RESULTS_SINCE)) return null;
  const { ids, ...pick } = on;
  return { ...pick, games, waits: games.length < ids.length };
}

/** The same before the game is over: `ids`, the games it can be on. */
export function playerOn(b: Bet, i: number, c: ResultsContext, shared: Shared, any = false): (Omit<PlayerPick, 'games' | 'waits'> & { ids: string[] }) | null {
  const leg = b.legs[i]!;
  if (!isBasketball(leg.sport)) return null;
  const said = readLeg(b, leg, 'pending', c.teams, shared.sides, NO_NAMES);
  if (!said || said.team) return null;
  const part = b.type === 'solo' ? b.part : leg.part;
  // "5 more" with nothing said of what he had: only he knows from when it counts
  if (!any && readPart(part) === 'more' && said.had == null) return null;
  const ids = playerGames(b, i, c, shared);
  const same = c.sameNames ?? {};
  const typed = whoId(leg.sport, said.who.key);
  const names = namesOf(typed, same);
  const pick = [splitGames(leg.game).length ? ids.join('+') : b.gameDate || b.placedDate, said.who.key, said.stat, readPart(part)].join('|');
  return {
    id: typed,
    name: said.who.name,
    pick,
    unread: `?${pick}|${names.join('+')}`,
    line: { names, text: said.text, rest: said.text.slice(said.who.name.length), market: leg.market, stat: said.stat, part, had: said.had, facts: leg.facts, saved: savedAt(b) },
    ids,
  };
}

/** BT-281: when a bet was saved, in seconds. Not of one whose picks can be older or newer than it: a rung takes legs later, a copy or half is made later. */
const savedAt = (b: Bet): number | null => ((b.rolloverId && b.legs.length > 1) || b.ladder?.from?.length || b.splitFrom ? null : Date.parse(b.createdAt) / 1000 || null);

/** BT-281: the minutes of a player's pick on part of a game; null for any other, and while its box score is not here. */
function playerMinutes(b: Bet, i: number, c: ResultsContext, shared: Shared): MinutesFact | null {
  if (readPart(b.type === 'solo' ? b.part : b.legs[i]!.part) === 'full') return null;
  const p = playerPick(b, i, c, shared, true);
  const boxes = p?.games.flatMap((g) => c.boxes![g.id] ?? []) ?? [];
  return p && !p.waits && boxes.length === p.games.length ? minutesOf(p.line, boxes) : null;
}

const NOT_READ = 'could not read: ';

/** BT-276: a name of a "Left to you" line that no box score has. */
export interface Unplaced {
  /** Its id (src/lib/sameNames.ts), and as he typed it. */
  id: string;
  name: string;
  /** The line of the note it is in. */
  line: string;
  /** The games he can have played in. */
  games: string[];
}

/** The names of a note he can still place: from the bets as they are, so a name joined since, or a pick changed since, is out. */
export function unplaced(n: ResultNote, bets: Bet[], c: ResultsContext): Unplaced[] {
  if (n.undone || !n.lines.some((l) => l.endsWith(NO_NAME))) return [];
  const shared = sharedOf(bets, c);
  return n.bets.flatMap((x) => {
    const b = bets.find((y) => y.id === x.id);
    return (b?.legs ?? []).flatMap((_, i): Unplaced[] => {
      const p = playerPick(b!, i, c, shared);
      if (!p || !x.picks.includes(p.unread)) return [];
      const line = n.lines.find((l) => l.endsWith(NO_NAME) && normalize(l).startsWith(`${normalize(tidyText(pickOf(b!, i).text, c.names))} →`));
      return line ? [{ id: p.id, name: p.name, line, games: p.games.map((g) => g.id) }] : [];
    });
  });
}

/** The picks the notes already have, and the bets he undid. */
const doneOf = (notes: ResultNote[]) => ({
  undone: new Set(notes.flatMap((n) => (n.undone ? n.bets.map((b) => b.id) : []))),
  done: new Set(notes.flatMap((n) => n.bets.flatMap((b) => b.picks.map((p) => `${b.id}|${p}`)))),
});
const resultOf = (b: Bet, i: number) => (b.type === 'solo' ? b.result : b.legs[i]!.result);
/** A result he gave himself is held against the box score for this long. */
const CHECK_DAYS = 7;

/** BT-247: the finished games whose box score has something to say, newest first. */
export function boxesNeeded(bets: Bet[], c: ResultsContext): string[] {
  const { undone, done } = doneOf(c.notes);
  const shared = sharedOf(bets, c);
  const newest = newestDay(c);
  const recent = (date: string) => (Date.parse(newest) - Date.parse(date)) / 86_400_000 <= CHECK_DAYS;
  const out = new Map<string, string>();
  for (const b of bets) {
    if (undone.has(b.id) || (b.gameDate || b.placedDate) < FIRST_BET_DAY) continue;
    b.legs.forEach((l, i) => {
      // BT-257: both teams' numbers, once
      const f = l.facts?.box ? null : teamsGame(b, i, c, shared);
      if (f && recent(f.date)) out.set(f.id, f.date);
      // BT-281: his minutes, once
      const m = hasClock(l) || readPart(b.type === 'solo' ? b.part : l.part) === 'full' ? null : playerPick(b, i, c, shared, true);
      for (const g of m?.games ?? []) if (recent(g.date)) out.set(g.id, g.date);
      const p = leadGame(b, i, c) ?? playerPick(b, i, c, shared);
      if (p && !l.facts?.box && done.has(`${b.id}|${p.pick}`)) for (const g of p.games) if (recent(g.date)) out.set(g.id, g.date);
      if (!p || done.has(`${b.id}|${p.pick}`) || done.has(`${b.id}|${p.unread}`)) return;
      const is = resultOf(b, i);
      const open = (is === 'pending' && OPEN.includes(b.result)) || (!l.actual.trim() && is !== 'void');
      // one with its numbers kept was read then: a settled one that agreed has no note, and is not asked for on every visit
      for (const g of p.games) if (open || (recent(g.date) && !l.facts?.box)) out.set(g.id, g.date);
    });
  }
  return [...out].sort((x, y) => y[1].localeCompare(x[1]) || x[0].localeCompare(y[0])).slice(0, MAX_BOXES).map(([id]) => id);
}

/** A player's pick with what its box scores say; null while one did not come: the next visit looks again. */
function playerRead(b: Bet, i: number, c: ResultsContext, shared: Shared): { p: PlayerPick; read: PlayerRead } | null {
  const p = c.boxes ? playerPick(b, i, c, shared) : null;
  const boxes = p?.games.flatMap((g) => c.boxes![g.id] ?? []) ?? [];
  return p && boxes.length === p.games.length ? { p, read: readPlayer(p.line, boxes) } : null;
}

function readPlayerPick(b: Bet, i: number, c: ResultsContext, shared: Shared): Read | Unread | null {
  const found = playerRead(b, i, c, shared);
  if (!found) return null;
  const { p, read } = found;
  const leg = b.legs[i]!;
  const is = resultOf(b, i);
  if ('why' in read) return p.waits || is === 'void' || (leg.actual.trim() && is !== 'pending') ? null : { pick: p.unread, text: `${NOT_READ}${read.why}` };
  if (typedOther({ selection: p.line.text, actual: leg.actual, part: p.line.part, had: p.line.had ?? undefined, facts: leg.facts, result: is }, read.value)) return null; // BT-257: said on its row, and asked about when it changes the result (planChecks)
  return { pick: p.pick, actual: read.actual, result: read.result, text: read.text };
}

/** The results the app may settle or correct; a cash-out, a void or a half is his own word. */
const OPEN: Result[] = ['pending', 'won', 'lost'];
const stateOf = (b: Bet, legs: number[]): BetState => ({
  result: b.result,
  cashout: b.cashout,
  odds: b.odds,
  fullOdds: b.fullOdds ?? null,
  legs: legs.map((i) => ({ i, selection: b.legs[i]!.selection, actual: b.legs[i]!.actual, result: b.legs[i]!.result, ...(b.legs[i]!.facts?.lead ? { lead: true as const } : {}) })),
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

/** A pick's result as the app's own buttons save it. */
const settled = (group: Bet[], b: Bet, i: number, result: 'won' | 'lost' | 'void', lead?: boolean): SettleChange[] =>
  lead ? leadChanges(group, b, i) : b.type === 'solo' ? betResultChanges(group, b, result) : legResultChanges(group, b.id, i, result);

/** What to change now that games are over, a note per bet (or dutch); [] when there is nothing. `bets`: every bet, as stored. */
export function planResults(all: Bet[], c: ResultsContext): ResultNote[] {
  const { undone, done } = doneOf(c.notes);
  const shared = sharedOf(all, c);
  const bets = withFound(all, [...planHad(all, c, false, shared), ...planFacts(all, c, shared)]);
  const now = new Map(bets.map((b) => [b.id, b]));
  const touched = new Map<string, { picks: Set<string>; lines: Set<string>; asks: Ask[]; checks: { bet: string; i: number }[] }>();
  const touch = (id: string, read: Pick<Read, 'pick'> & { ask?: Unread['ask'] }, line: string, i = 0) => {
    const t = touched.get(id) ?? { picks: new Set<string>(), lines: new Set<string>(), asks: [], checks: [] };
    if (read.ask) t.asks.push({ ...read.ask, legs: [{ bet: id, i }] });
    t.picks.add(read.pick);
    t.lines.add(line);
    touched.set(id, t);
  };
  for (const { id, gameDate, placedDate, legs } of bets) {
    if (undone.has(id) || (gameDate || placedDate) < FIRST_BET_DAY) continue;
    legs.forEach((_, i) => {
      const b = now.get(id)!;
      const read = readMoneyline(b, i, c) ?? readPlayerPick(b, i, c, shared);
      if (!read || done.has(`${id}|${read.pick}`)) return;
      // read as lost by BT-246, before the lead counted: only a win by the lead changes that
      if (read.pick.endsWith(`|${LEAD}`) && done.has(`${id}|${read.pick.slice(0, -LEAD.length - 1)}`) && !(read.actual !== undefined && read.lead && resultOf(b, i) === 'lost')) return;
      const line = `${tidyText(pickOf(b, i).text, c.names)} → ${read.text}`;
      if (read.actual === undefined) return touch(id, read, line, i);
      if (!b.legs[i]!.actual.trim()) {
        now.set(id, { ...b, legs: b.legs.map((l, j) => (j === i ? { ...l, actual: read.actual } : l)) });
        touch(id, read, line);
      }
      const is = resultOf(b, i);
      if ((is === read.result && !(read.lead && !leadOf(b, i))) || !OPEN.includes(is) || !OPEN.includes(b.result)) return;
      const cur = now.get(id)!;
      const group = cur.dutchId ? [...now.values()].filter((x) => x.dutchId === cur.dutchId) : [cur];
      for (const change of settled(group, cur, i, read.result, read.lead)) {
        now.set(change.id, applyChange(now.get(change.id)!, change));
        touch(change.id, read, line);
      }
    });
  }

  // BT-257: a number typed that the box score has otherwise, where that would settle the pick another way: his to say
  for (const { id, legs } of bets) {
    if (undone.has(id)) continue;
    legs.forEach((_, i) => {
      const b = now.get(id)!;
      const leg = ownLeg(b, i);
      const check = boxCheck(leg);
      const pick = `!${i}|${check?.says}|${check?.typed}${check?.fixed?.had == null ? '' : `|had ${check.fixed.had}`}`;
      if (!check?.result || done.has(`${id}|${pick}`)) return;
      touch(id, { pick }, `${tidyText(leg.selection, c.names)} → ${checkText(check)}`);
      touched.get(id)!.checks.push({ bet: id, i });
    });
  }

  const inChain = chainDutchIds(bets);
  const at = new Date().toISOString();
  return unitsOf(bets.filter((b) => touched.has(b.id))).map((unit): ResultNote => {
    // a dutch is named and judged by all its splits, the ones not touched too
    const { dutchId } = unit[0]!;
    const whole = dutchId ? bets.filter((b) => b.dutchId === dutchId) : [unit[0]!];
    const [before, after] = [outcomeOf(whole), outcomeOf(whole.map((b) => now.get(b.id)!))];
    const moved = unit.filter((b) => now.get(b.id)!.result !== b.result);
    const kind: NoteKind = moved.some((b) => b.result !== 'pending') ? 'corrected' : moved.length ? 'settled' : unit.every((b) => now.get(b.id) === b) ? 'unread' : 'filled';
    const twins = unit.some((b) => b.pair && unit.some((x) => x !== b && x.pair?.id === b.pair!.id));
    const checks = unit.flatMap((b) => touched.get(b.id)!.checks);
    const asks = new Map<string, Ask>();
    for (const a of unit.flatMap((b) => touched.get(b.id)!.asks)) {
      const key = `${a.text}|${a.actual}`;
      asks.set(key, { ...a, legs: [...(asks.get(key)?.legs ?? []), ...a.legs] });
    }
    return {
      id: crypto.randomUUID(),
      at,
      kind,
      key: rowKeyOf(unit[0]!, inChain),
      name: `${dutchId ? dutchName(c.dutchNotes?.[dutchId], whole, c.names) : nameOf(whole[0]!, c.names) || 'Bet'}${twins ? ' ×2' : ''}`,
      said: kind === 'unread' ? (checks.length ? 'Check this one' : 'Left to you') : kind === 'filled' ? 'Filled in' : kind === 'settled' ? (after === OUTCOME.pending ? 'Partly settled' : `Settled: ${after}`) : before === after ? 'Corrected' : `Corrected: ${before} → ${after}`,
      lines: [...new Set(unit.flatMap((b) => [...touched.get(b.id)!.lines]))],
      bets: unit.map((b) => {
        const next = now.get(b.id)!;
        const changed = b.legs.flatMap((l, i) => (l.actual !== next.legs[i]!.actual || l.result !== next.legs[i]!.result || l.facts?.lead !== next.legs[i]!.facts?.lead ? [i] : []));
        return { id: b.id, picks: [...touched.get(b.id)!.picks], stamp: b.updatedAt, was: stateOf(b, changed), now: stateOf(next, changed) };
      }),
      ...(asks.size ? { asks: [...asks.values()] } : {}),
      ...(checks.length ? { checks } : {}),
    };
  });
}

/** BT-256: the picks of a question still not settled; the bets he answered it for, or settled himself, are out. */
export const askOpen = (ask: Ask, bets: Bet[]) => ask.legs.filter(({ bet, i }) => bets.some((b) => b.id === bet && b.result === 'pending' && b.legs[i] && resultOf(b, i) === 'pending'));

/** His answer: won by the lead at full odds, or lost; and the score where nothing was typed. */
export function answerAsk(ask: Ask, bets: Bet[], yes: boolean): SettleChange[] {
  const now = new Map(bets.map((b) => [b.id, b]));
  const out = new Map<string, SettleChange>();
  for (const { bet, i } of askOpen(ask, bets)) {
    const b = now.get(bet)!;
    // settled with an earlier split of its dutch
    if (resultOf(b, i) !== 'pending') continue;
    const group = b.dutchId ? [...now.values()].filter((x) => x.dutchId === b.dutchId) : [b];
    for (const c of settled(group, b, i, yes ? 'won' : 'lost', yes)) {
      const x = applyChange(now.get(c.id)!, c);
      const next = c.id === bet && !x.legs[i]!.actual.trim() ? { ...x, legs: x.legs.map((l, j) => (j === i ? { ...l, actual: ask.actual } : l)) } : x;
      now.set(c.id, next);
      out.set(c.id, { ...out.get(c.id), ...c, legs: next.legs.map(({ id: _id, ...l }) => (void _id, l)) });
    }
  }
  return [...out.values()];
}

/** BT-257: the picks of a note still to answer. */
export const checksOpen = (n: ResultNote, bets: Bet[]) => (n.checks ?? []).filter(({ bet, i }) => bets.some((b) => b.id === bet && b.legs[i] && boxCheck(ownLeg(b, i))));

type Names = { teams: Map<string, string>; sameNames?: SameNames };
type FactPatch = { id: string; patch: Partial<BetInput> };
const bare = (b: Bet) => b.legs.map(({ id: _id, ...l }) => (void _id, l));

/** BT-257, "Use 26": the box score's number on every bet on the same thing that has the typed one, each settled by its own line. */
export function takeBox(bets: Bet[], id: string, index: number, { teams, sameNames }: Names): FactPatch[] {
  const from = bets.find((b) => b.id === id);
  const check = from?.legs[index] && boxCheck(ownLeg(from, index));
  if (!check) return [];
  const now = new Map(bets.map((b) => [b.id, b]));
  const out = new Set<string>();
  for (const { bet, index: i } of sameTyped(bets, id, index, teams, sameNames)) {
    // another "had coming in" says the same number its own way
    const mine = boxCheck(ownLeg(bet, i));
    if (!mine && check.fixed && !check.fixed.number) continue;
    const own = mine?.says ?? check.says;
    // BT-343: what he had coming in, corrected
    const h = mine?.fixed?.had == null ? null : { typed: bet.legs[i]!.facts!.had!, now: mine.fixed.had };
    const { offer: _offer, ...taken } = h?.typed ?? ({} as HadFact);
    void _offer;
    const typed = now.get(bet.id)!;
    now.set(bet.id, { ...typed, ...(h && bet.type === 'solo' ? { had: h.now } : {}), legs: typed.legs.map((l, j) => (j === i ? { ...l, actual: own, ...(h ? { ...(bet.type === 'solo' ? {} : { had: h.now }), facts: { ...l.facts, had: taken } } : {}) } : l)) });
    out.add(bet.id);
    const b = now.get(bet.id)!;
    const by = inferLeg(ownLeg(b, i), own);
    const is = resultOf(b, i);
    if ((by !== 'won' && by !== 'lost' && by !== 'void') || by === is || !OPEN.includes(is) || !OPEN.includes(b.result)) continue;
    const group = b.dutchId ? [...now.values()].filter((x) => x.dutchId === b.dutchId) : [b];
    for (const c of settled(group, b, i, by)) {
      now.set(c.id, applyChange(now.get(c.id)!, c));
      out.add(c.id);
    }
  }
  return [...out].map((x) => {
    const [b, was] = [now.get(x)!, bets.find((y) => y.id === x)!];
    return { id: x, patch: { legs: bare(b), ...(b.had === was.had ? {} : { had: b.had }), ...(b.result === was.result ? {} : { result: b.result, cashout: b.cashout }), ...(b.odds === was.odds && b.fullOdds === was.fullOdds ? {} : { odds: b.odds, fullOdds: b.fullOdds ?? null }) } };
  });
}

/** "Keep 24": the typed number stays, and that pick is not asked about again, on none of its bets. */
export function keepTyped(bets: Bet[], id: string, index: number, { teams, sameNames }: Names): FactPatch[] {
  const legs = new Map<string, BetInput['legs']>();
  for (const { bet, index: i } of sameTyped(bets, id, index, teams, sameNames)) {
    const kept = countsOf(ownLeg(bet, i))?.part;
    const { says, had } = bet.legs[i]!.facts ?? {};
    if (!had?.offer && (kept == null || !says)) continue;
    const { now: _now, offer: _offer, ...still } = had ?? ({} as HadFact);
    void [_now, _offer];
    legs.set(bet.id, (legs.get(bet.id) ?? bare(bet)).map((l, j) => (j === i ? { ...l, facts: { ...l.facts, ...(kept != null && says ? { kept } : {}), ...(had?.offer ? { had: { ...still, kept: true as const } } : {}) } } : l)));
  }
  return [...legs].map(([x, l]) => ({ id: x, patch: { legs: l } }));
}

/** What was found, as sent; null when it does not read. */
export function readFound(raw: unknown): FactFound | null {
  const f = raw as Partial<FactFound> | null;
  if (!f || typeof f.bet !== 'string' || !Number.isInteger(f.i) || typeof f.selection !== 'string' || (f.box === undefined ? !f.had : !Array.isArray(f.box) || !f.box.every((x) => typeof x === 'string'))) return null;
  const had = f.had as { now?: unknown; offer?: unknown } | undefined;
  if (had !== undefined && (typeof had?.now !== 'number' || !(had.now >= 0 && had.now <= 999))) return null;
  return { bet: f.bet, i: f.i!, selection: f.selection, ...(f.box ? { box: f.box } : {}), ...(f.fixed === true ? { fixed: true as const } : {}), ...(had ? { had: { now: had.now as number, ...(had.offer === true ? { offer: true as const } : {}) } } : {}), ...(typeof f.says === 'string' ? { says: f.says } : {}), ...(factsMark({ min: f.min }).facts as Pick<LegFacts, 'min'> | undefined) };
}

/** The patch that takes a bet from one state to the other, leaving alone whatever is not as `from` says any more (he changed it since); null when nothing is left. */
export function movePatch(b: Bet, from: BetState, to: BetState): Partial<BetInput> | null {
  const patch: Partial<BetInput> = {};
  const legs = b.legs.map(({ id: _id, ...l }, i) => {
    void _id;
    const f = from.legs.find((x) => x.i === i && x.selection === l.selection);
    const t = to.legs.find((x) => x.i === i);
    if (!f || !t) return l;
    const lead = !!l.facts?.lead === !!f.lead && !!f.lead !== !!t.lead ? { facts: { ...l.facts, lead: t.lead } } : {};
    return { ...l, actual: l.actual === f.actual ? t.actual : l.actual, result: l.result === f.result ? t.result : l.result, ...lead };
  });
  if (legs.some((l, i) => l.actual !== b.legs[i]!.actual || l.result !== b.legs[i]!.result || !!l.facts?.lead !== !!b.legs[i]!.facts?.lead)) patch.legs = legs;
  if (from.result !== to.result && b.result === from.result) Object.assign(patch, { result: to.result, cashout: to.cashout });
  if ((from.odds !== to.odds || from.fullOdds !== to.fullOdds) && b.odds === from.odds && (b.fullOdds ?? null) === from.fullOdds) Object.assign(patch, { odds: to.odds, fullOdds: to.fullOdds });
  return Object.keys(patch).length ? patch : null;
}

/** A note once he has seen it: only what must never be done again. */
export const seenNote = ({ asks: _asks, checks: _checks, ...n }: ResultNote): ResultNote => (void _asks, void _checks, { ...n, seen: true, lines: [], bets: n.bets.map(({ id, picks, stamp }) => ({ id, picks, stamp })) });

/** BT-276: a note without the lines it could not read whose pick was looked at again since, once the name was known; null when nothing else is in it. */
function stillLeft(n: ResultNote, notes: ResultNote[]): ResultNote | null {
  if (n.asks || n.checks || !n.lines.some((l) => l.endsWith(NO_NAME))) return n;
  // "?<pick>|<names>", and a pick is "<game>|<name typed>|<stat>|<part>"
  const unread = n.bets.flatMap(({ id, picks }) => picks.flatMap((p) => (p.startsWith('?') ? [{ id, p, pick: p.slice(1, p.lastIndexOf('|')) }] : [])));
  const again = ({ id, p, pick }: (typeof unread)[number]) => notes.some((x) => x !== n && x.at >= n.at && x.bets.some((b) => b.id === id && b.picks.some((q) => q === pick || (q !== p && q.startsWith(`?${pick}|`)))));
  const of = (l: string) => unread.filter(({ pick }) => normalize(l).startsWith(`${pick.split('|')[1]} `));
  const lines = n.lines.filter((l) => !l.endsWith(NO_NAME) || !of(l).length || !of(l).every(again));
  return lines.length ? { ...n, lines } : null;
}

/** The notes the notice shows: the ones to check first (BT-257), then the newest. */
export const unseen = (notes: ResultNote[]) => notes.flatMap((n) => (n.seen ? [] : (stillLeft(n, notes) ?? []))).sort((a, b) => Number(!!b.checks) - Number(!!a.checks) || b.at.localeCompare(a.at));

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const amount = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const isResult = (v: unknown): v is Result => RESULTS.includes(v as Result);

function readState(raw: unknown): BetState | undefined {
  const s = raw as Partial<BetState> | null | undefined;
  const odds = amount(s?.odds);
  if (!s || odds == null || !isResult(s.result) || !Array.isArray(s.legs)) return undefined;
  const legs = s.legs.flatMap((l) => (l && Number.isInteger(l.i) && typeof l.selection === 'string' && typeof l.actual === 'string' && isResult(l.result) ? [{ i: l.i, selection: l.selection, actual: l.actual, result: l.result, ...(l.lead === true ? { lead: true as const } : {}) }] : []));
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
  const checks = (Array.isArray(n.checks) ? n.checks : []).flatMap((x) => (typeof x?.bet === 'string' && Number.isInteger(x.i) ? [{ bet: x.bet, i: x.i }] : []));
  const asks = (Array.isArray(n.asks) ? n.asks : []).flatMap((a): Ask[] => {
    const legs = Array.isArray(a?.legs) ? a.legs.flatMap((l) => (typeof l?.bet === 'string' && Number.isInteger(l.i) ? [{ bet: l.bet, i: l.i }] : [])) : [];
    return legs.length && text(a.text, 200) ? [{ text: text(a.text, 200), actual: text(a.actual, 200), legs }] : [];
  });
  return {
    id: text(n.id, 100),
    at: text(n.at, 40),
    kind: n.kind!,
    key: text(n.key, 200),
    name: text(n.name, 300),
    said: text(n.said, 100),
    lines: Array.isArray(n.lines) ? n.lines.map((l) => text(l, 400)).filter(Boolean) : [],
    bets,
    ...(asks.length ? { asks } : {}),
    ...(checks.length ? { checks } : {}),
    ...(n.seen === true ? { seen: true } : {}),
    ...(n.undone === true ? { undone: true } : {}),
  };
}
