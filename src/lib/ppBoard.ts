// PP board: the board of a PP batch: every pick is a card in a column, typed once. A card in a tier's column with odds IS a
// leg of the batch (`legs`); everything else (Mulling, small picks, the trash, a card with no odds yet) is parked in
// `board.parked` and counts nowhere. `unpack` / `pack` are the one way between the two, so a card is never in both.
// Which column a pick goes in is the owner's confidence: nothing here decides or suggests it.

import { findNbaGame, nbaTeamName, teamOf, type NbaSchedule } from './boxScore';
import { whoOf } from './marketRecord';
import { oddsFromText } from './money';
import { namesOf } from './nicknames';
import { normalize } from './normalize';
import { partsOdds, ppId, type ParkedLeg, type PPBatch, type PPBoard, type PPLeg, type PPLegPart, type PPLegResult, type PPTicket, type PPTier } from './pp';
import { findBio, type RosterPlayer } from './playerBio';
import type { SameNames } from './sameNames';
import { gameTeams, showGame, splitGames } from './tidy';
import type { Bet } from './types';

/** The first column, "Mulling" on screen (BT-358); its id is the name it had, which every board already saved has. */
export const MAYBE = 'maybe';
export const MULLING = 'Mulling';
export const SMALL = 'small';
export const TRASH = 'trash';
/** Under these odds a typed pick waits in Small picks, to be combined (owner, 2026-12-25: "picks are gonna be like 1,7 and up"). */
export const SMALL_LINE = 1.7;
const TRASH_MAX = 50;

export interface BoardState {
  legs: PPLeg[];
  board: PPBoard;
}

/** A card: a leg or a parked pick, whichever it is saved as. `col` is a tier's id, or MAYBE, SMALL or TRASH. */
export type Card = Omit<PPLeg, 'tier'> & { col: string; from?: string };

export const newBoard = (line = SMALL_LINE): PPBoard => ({ parked: [], tints: {}, line });
export const boardState = (b: Pick<PPBatch, 'legs' | 'board'>): BoardState => ({ legs: b.legs, board: b.board ?? newBoard() });

export function unpack({ legs, board }: BoardState): Card[] {
  return [...legs.map(({ tier, ...l }): Card => ({ ...l, col: tier })), ...board.parked.map(({ pile, ...p }): Card => ({ result: 'pending', actual: '', ...p, col: pile }))];
}

export function pack(cards: Card[], board: PPBoard, tiers: PPTier[]): BoardState {
  const isTier = new Set(tiers.map((t) => t.id));
  const legs: PPLeg[] = [];
  const parked: ParkedLeg[] = [];
  const kept = new Set<string>();
  let trashed = 0;
  for (const { col, from, ...c } of cards) {
    if (isTier.has(col) && c.odds > 1) legs.push({ ...c, tier: col });
    else {
      // the newest are put first
      if (col === TRASH && ++trashed > TRASH_MAX) continue;
      parked.push({ id: c.id, sport: c.sport, game: c.game, market: c.market, selection: c.selection, odds: c.odds, note: c.note, parts: c.parts, pile: col, ...(col === TRASH && from ? { from } : {}), ...(c.result !== 'pending' ? { result: c.result, ...(c.actual ? { actual: c.actual } : {}) } : {}) });
    }
    kept.add(c.id);
  }
  return { legs, board: { ...board, parked, tints: Object.fromEntries(Object.entries(board.tints).filter(([id]) => kept.has(id))) } };
}

/** One change to the cards. */
const change = (s: BoardState, tiers: PPTier[], f: (cards: Card[]) => Card[]): BoardState => pack(f(unpack(s)), s.board, tiers);

/** "Davion 8 ass -136", "Wemby 30 pts @1,87", "Grimes 18 1.94" → the pick and its odds (0: none typed). A line ("over 220.5") is never read as odds. */
export function parseCard(text: string): { selection: string; odds: number } {
  const t = text.trim().replace(/\s+/g, ' ');
  const m = /^(.*?)\s*@\s*([^\s@]+)$/.exec(t) ?? /^(.*\S)\s+([+-]\d{3,}|\d{1,2}[.,]\d{2})$/.exec(t);
  const odds = m ? oddsFromText(m[2]!) : null;
  return odds != null && odds > 1 ? { selection: m![1]!.trim(), odds } : { selection: t, odds: 0 };
}

export const cardText = (c: Pick<Card, 'selection' | 'odds'>) => [c.selection, c.odds > 1 ? `@${c.odds}` : ''].filter(Boolean).join(' ');

export type TypedPick = { col: string; selection: string; odds: number };

/** A pick typed in a column; "mulling" or "maybe" in front of it sends it to Mulling. */
export function parseTyped(text: string, col: string): TypedPick {
  const m = /^\s*(?:mulling|maybe)\b[\s:,-]*(\S.*)$/i.exec(text);
  return m ? { col: MAYBE, ...parseCard(m[1]!) } : { col, ...parseCard(text) };
}

/** Lines pasted into a column; a line that is a column's name ("Majors", "Shots 12") sends the ones after it there. */
export function parseLines(text: string, col: string, tiers: PPTier[]): TypedPick[] {
  const plain = (s: string) => normalize(s).replace(/[^a-z0-9]+/g, ' ').trim().replace(/s$/, '');
  const names = new Map<string, string>([['mulling', MAYBE], ['maybe', MAYBE], ['small pick', SMALL], ['small', SMALL]]);
  for (const t of tiers) names.set(plain(t.name), t.id);
  if (tiers.length >= 3) names.set('shot', tiers.at(-1)!.id);
  let to = col;
  const out: TypedPick[] = [];
  for (const line of text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const head = names.get(plain(line)) ?? names.get(plain(line.replace(/[\s:(]*\d+\)?\s*$/, '')));
    if (head) to = head;
    else out.push(parseTyped(line, to));
  }
  return out;
}

/** Where a typed pick lands: in the column it was typed in, but a small one waits in Small picks. By hand it goes anywhere (`moveCards`). */
export const landsIn = (col: string, odds: number, board: Pick<PPBoard, 'line'>) => (col !== MAYBE && col !== TRASH && odds > 1 && odds < board.line ? SMALL : col);

export type NewCard = Partial<Omit<Card, 'id' | 'col'>> & { col: string; selection: string; odds: number };

export function addCards(s: BoardState, tiers: PPTier[], cards: NewCard[]): BoardState {
  const made = cards.map((c): Card => ({ sport: '', game: '', market: '', note: '', parts: [], result: 'pending', actual: '', ...c, id: ppId('leg'), col: landsIn(c.col, c.odds, s.board) }));
  return change(s, tiers, (all) => [...all, ...made]);
}

/** Games found for cards that have none, by the card's id and as it was typed; one with a game by now, or changed since, stays. */
export type FoundGame = { id: string; selection: string; game: string; sport: string };
export const withGames = (s: BoardState, tiers: PPTier[], found: FoundGame[]): BoardState =>
  change(s, tiers, (all) =>
    all.map((c) => {
      const f = c.game || c.parts.length ? undefined : found.find((x) => x.id === c.id && x.selection === c.selection);
      return f ? { ...c, game: f.game, sport: f.sport || c.sport } : c;
    }),
  );

/** Cards to a column, before one of its cards or at its end, in the order they had. */
export function moveCards(s: BoardState, tiers: PPTier[], ids: string[], col: string, before?: string | null): BoardState {
  return change(s, tiers, (all) => {
    const go = new Set(ids);
    const moved = all.filter((c) => go.has(c.id)).map((c) => ({ ...c, col }));
    const rest = all.filter((c) => !go.has(c.id));
    const at = before && !go.has(before) ? rest.findIndex((c) => c.id === before) : -1;
    return at < 0 ? [...rest, ...moved] : [...rest.slice(0, at), ...moved, ...rest.slice(at)];
  });
}

/** A card whose pick is another one now has no result any more: it was the old pick's. */
export const losesResult = (c: Card, patch: Partial<Card>) => c.result !== 'pending' && patch.selection != null && normalize(patch.selection) !== normalize(c.selection);
export const editCard = (s: BoardState, tiers: PPTier[], id: string, patch: Partial<Omit<Card, 'id'>>): BoardState =>
  change(s, tiers, (all) => all.map((c) => (c.id === id ? { ...c, ...patch, ...(losesResult(c, patch) ? { result: 'pending' as const, actual: '' } : {}) } : c)));

/** Results from the bet log on cards still pending; one settled by now keeps its own. */
export const settleCards = (s: BoardState, tiers: PPTier[], results: ReadonlyMap<string, PPLegResult>): BoardState =>
  change(s, tiers, (all) => all.map((c) => (c.result === 'pending' && results.has(c.id) ? { ...c, result: results.get(c.id)! } : c)));

export function trashCards(s: BoardState, tiers: PPTier[], ids: string[]): BoardState {
  return change(s, tiers, (all) => {
    const go = new Set(ids);
    return [...all.filter((c) => go.has(c.id)).map((c) => ({ ...c, col: TRASH, from: c.col })), ...all.filter((c) => !go.has(c.id))];
  });
}

/** Back to the column it was in; that tier gone since: Mulling. */
export function restoreCard(s: BoardState, tiers: PPTier[], id: string): BoardState {
  return change(s, tiers, (all) => {
    const c = all.find((x) => x.id === id);
    if (!c) return all;
    const { from, ...rest } = c;
    const known = from === SMALL || tiers.some((t) => t.id === from);
    return [...all.filter((x) => x.id !== id), { ...rest, col: known ? from! : MAYBE }];
  });
}

export function duplicateCard(s: BoardState, tiers: PPTier[], id: string): BoardState {
  return change(s, tiers, (all) => all.flatMap((c) => (c.id === id ? [c, { ...c, id: ppId('leg'), result: 'pending' as const, actual: '' }] : [c])));
}

const asParts = (c: Card): PPLegPart[] => (c.parts.length ? c.parts : [{ sport: c.sport, date: '', game: c.game, market: c.market, selection: c.selection, odds: c.odds }]);

/** What a combo's own fields say, from its parts (as the leg form writes them). */
export const comboFields = (parts: PPLegPart[]) => ({
  sport: [...new Set(parts.map((x) => x.sport).filter(Boolean))].join(' / '),
  game: [...new Set(parts.map((x) => x.game).filter(Boolean))].join(' / '),
  market: '',
  selection: parts.map((x) => x.selection).join(' + '),
  odds: partsOdds(parts),
  parts,
});

/** Why these cards cannot become one, in words; null when they can. */
export function whyNoCombo(cards: Card[]): string | null {
  if (cards.length < 2) return 'Pick two cards or more to combine';
  if (cards.some((c) => !(c.odds > 1))) return 'Every card needs its odds first';
  if (cards.some((c) => c.result === 'void')) return 'A void pick cannot be combined';
  if (cards.reduce((n, c) => n + Math.max(1, c.parts.length), 0) > 20) return 'That is too many picks for one card';
  return null;
}

/** How a combo of these went: one lost is enough, won needs them all. */
const comboResult = (cards: Card[]): PPLegResult => (cards.some((c) => c.result === 'lost') ? 'lost' : cards.every((c) => c.result === 'won') ? 'won' : 'pending');

/**
 * Cards made one, at their odds multiplied (the book's price can be typed over it). It takes the place of `into`; out of
 * Small picks it becomes a shot once it reaches the line.
 */
export function combineCards(s: BoardState, tiers: PPTier[], into: string, ids: string[]): BoardState {
  const all = unpack(s);
  const target = all.find((c) => c.id === into);
  const others = all.filter((c) => c.id !== into && ids.includes(c.id));
  if (!target || whyNoCombo([target, ...others])) return s;
  const fields = comboFields([target, ...others].flatMap(asParts));
  const shot = tiers.at(-1);
  const col = target.col === SMALL && fields.odds >= s.board.line && shot ? shot.id : target.col;
  const made: Card = { id: ppId('leg'), ...fields, col, result: comboResult([target, ...others]), actual: '', note: [target, ...others].map((c) => c.note).filter(Boolean).join(' · ').slice(0, 300) };
  const gone = new Set(others.map((c) => c.id));
  const next = all.filter((c) => !gone.has(c.id)).map((c) => (c.id === into ? made : c));
  const tint = s.board.tints[into];
  return pack(next, tint ? { ...s.board, tints: { ...s.board.tints, [made.id]: tint } } : s.board, tiers);
}

/** A combo back to its picks: the small ones to Small picks, the others stay in its column. */
export function splitCard(s: BoardState, tiers: PPTier[], id: string): BoardState {
  return change(s, tiers, (all) =>
    all.flatMap((c) =>
      c.id !== id || !c.parts.length ? [c] : c.parts.map((x): Card => ({ id: ppId('leg'), sport: x.sport, game: x.game, market: x.market, selection: x.selection, odds: x.odds, parts: [], note: '', result: x.void ? 'void' : c.result === 'won' ? 'won' : 'pending', actual: '', col: landsIn(c.col, x.odds, s.board) })),
    ),
  );
}

/** Why a combo cannot be split up: which of its picks lost is not kept. */
export const whyNoSplit = (c: Card): string | null => (c.result === 'lost' || c.result === 'void' ? `${c.selection} is already settled` : null);

/** Why these cards must stay legs as they are: on a PP already, or with void parts priced out (a parked card has no full price). A result goes with its card. Null when they are free. */
export function whyLocked(b: Pick<PPBatch, 'legs' | 'tickets'>, ids: string[]): string | null {
  for (const id of ids) {
    const n = b.tickets.filter((t) => t.legIds.includes(id)).length;
    const leg = b.legs.find((l) => l.id === id);
    if (n) return `${leg?.selection || 'That card'} is on ${n} ${n === 1 ? 'PP' : 'PPs'}: clear the PPs first`;
    if (leg?.fullOdds != null) return `${leg.selection || 'That card'} has void parts: take them back on the Legs tab first`;
  }
  return null;
}

// --- undo -----------------------------------------------------------------------------------------------------------

export type Snapshot = BoardState & { tickets: PPTicket[] };
const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, sorted(x)])) : v);
/** The same cards and PPs, however their fields are ordered; the plan's numbers are not part of it. */
export const sameSnapshot = (a: Snapshot, b: Snapshot) => {
  const of = (x: Snapshot) => JSON.stringify(sorted({ legs: x.legs, tickets: x.tickets, parked: x.board.parked, tints: x.board.tints, line: x.board.line }));
  return of(a) === of(b);
};

// --- which game a pick is from --------------------------------------------------------------------------------------

export interface Nba {
  schedule: NbaSchedule;
  teams: Map<string, string>;
}
export type PastLeg = { date: string; leg: Pick<PPLeg, 'sport' | 'game' | 'selection'> };

export const pastLegs = (bets: Pick<Bet, 'gameDate' | 'legs'>[], batches: Pick<PPBatch, 'placedDate' | 'legs'>[]): PastLeg[] => [
  ...bets.flatMap((b) => b.legs.map((leg) => ({ date: b.gameDate, leg }))),
  ...batches.flatMap((b) => b.legs.flatMap((l): PastLeg[] => (l.parts.length ? l.parts.map((x) => ({ date: x.date || b.placedDate, leg: x })) : [{ date: b.placedDate, leg: l }]))),
];

const gameName = (away: string, home: string, nba: Nba) => showGame(`${nbaTeamName(away, nba.schedule.teams)} @ ${nbaTeamName(home, nba.schedule.teams)}`);
/** The NBA games of a day, as the app writes them ("Nuggets @ Warriors"). */
export const gamesOn = (nba: Nba, date: string) => nba.schedule.games.filter((g) => g[1] === date).map(([id, , away, home]) => ({ id, away, home, name: gameName(away, home, nba) }));

/** A typed game in the one form its day's games have, so "den vs gsw" and "Nuggets @ Warriors" are the same game to the builder. */
export function writeGame(text: string, nba: Nba, date: string): string {
  const g = findNbaGame(nba.schedule, nba.teams, text, date);
  return g ? gameName(g.away, g.home, nba) : text.trim();
}

/** What past bets say: how he writes the sport, and for each player the team (two while only one game of theirs is known). */
export interface Known {
  sport: string;
  teams: Map<string, string[]>;
  /** BT-361: every NBA player with his team, for one these say nothing of. */
  roster?: RosterPlayer[];
}

/** A player's team is the one side all their games share, newest first; it stops at the first game without it (a trade). */
export function learnTeams(past: PastLeg[], nba: Nba, same: SameNames): Known {
  const sports = new Map<string, number>();
  const teams = new Map<string, string[]>();
  const closed = new Set<string>();
  for (const { leg } of [...past].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))) {
    const games = splitGames(leg.game);
    const sides = games.length === 1 ? gameTeams(games[0]!).map((x) => teamOf(nba.teams, x)) : [];
    if (sides.length !== 2 || !sides[0] || !sides[1]) continue;
    if (leg.sport.trim()) sports.set(leg.sport.trim(), (sports.get(leg.sport.trim()) ?? 0) + 1);
    const who = whoOf({ ...leg, sport: '', game: '' }, nba.teams, same);
    const id = who && playerId(who.typed, leg.sport, same);
    if (!id || closed.has(id)) continue;
    const now = teams.get(id);
    const both = (sides as string[]).filter((t) => !now || now.includes(t));
    if (both.length) teams.set(id, both);
    else closed.add(id);
  }
  return { sport: [...sports].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'NBA', teams };
}
/** Names joined by hand are one player; the sport is left out, a card has none until its game is known. */
const playerId = (typed: string, sport: string, same: SameNames) => {
  const name = typed.slice(typed.indexOf('|') + 1);
  const id = same[`${normalize(sport)}|${name}`] ?? typed;
  return id.slice(id.indexOf('|') + 1);
};

/** Words that make a pick one of another sport, so an NBA player with the same name is not meant. */
const NOT_NBA = /(?<![\p{L}\p{N}])(?:goals?|gols?|g|sog|shots?|chutes?|tackles?|cards?|corners?|fouls?|passes|offsides?|scorer)(?![\p{L}\p{N}])/iu;

/** A player's team, or the two it can be: what past bets say, else the rosters' (BT-361) when the name is one player's and what the bets say does not deny it. */
function teamsOf(name: string, id: string, selection: string, known: Known, same: SameNames): string[] {
  const his = known.teams.get(id) ?? [];
  if (his.length === 1 || !known.roster?.length || NOT_NBA.test(selection)) return his;
  const team = findBio(known.roster, namesOf(`${known.sport}|${name}`, same))?.team;
  return team && (!his.length || his.includes(team)) ? [team] : his;
}

/** The game a pick is from on that day, or '' when it is not sure: then he is asked. `cards`: the same player's game typed on another card counts. */
export function findGame(selection: string, date: string, nba: Nba, known: Known, same: SameNames, cards: Pick<Card, 'selection' | 'game' | 'parts'>[] = []): string {
  const readOf = (sel: string) => whoOf({ selection: sel, game: '', sport: '' }, nba.teams, same);
  const idOf = (sel: string) => {
    const who = readOf(sel);
    return who && playerId(who.typed, known.sport, same);
  };
  const id = idOf(selection);
  if (!id) return '';
  for (const c of cards) for (const x of c.parts.length ? c.parts : [c]) if (x.game && idOf(x.selection) === id) return x.game;
  const games = gamesOn(nba, date);
  const team = nba.teams.get(id.toLowerCase()) === id ? [id] : teamsOf(readOf(selection)!.name, id, selection, known, same);
  if (!team.length) return '';
  const on = games.filter((g) => team.every((t) => t === g.away || t === g.home));
  return on.length === 1 ? on[0]!.name : '';
}
