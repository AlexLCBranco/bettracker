// BT-209: Analytics' "Players & teams": every player and team he has bet on, and the page of each. Pure;
// src/components/WhoTab.tsx draws it.
//
// Counting is the rail's (src/lib/marketRecord.ts): a bet is on someone when EVERY leg of it is, same sport; a dutch counts
// once by its splits on them, a rollover once; a ladder's money is in the money figures, the ladder in no count (BT-251). Where they are only one of the legs the bet is "Also in": listed,
// in no figure. A team also has the bets "in its games": every leg on one of its games, whoever the pick is on. The app has
// no rosters, so nothing here says which team a player is on. Kinds of money are never added together.

import { DIMENSION_LABEL, groupKeyFn, type Dimension } from './analytics';
import { ONE_ON_ONE } from './bigSwings';
import { nbaTeamName, teamOf } from './boxScore';
import { countNumbers, type NumberedKind } from './countNumbers';
import { countBets, countRows, recordBets, wonRungs } from './dutch';
import type { DateRange } from './period';
import { collapseRollovers } from './rollover';
import { isOver, moneyBets, netsOf, newestOf, pastBet, pastBets, recordRows, rowsOf, whoId, whoOf, type MarketRecord, type PastBet, type RecordNet } from './marketRecord';
import { paidByBonus, realStake } from './money';
import { isNbaSport } from './nbaBets';
import { normalize } from './normalize';
import { PARTS, type GamePart } from './part';
import type { SameNames } from './sameNames';
import { displayGame } from './table';
import { gameTeams, isFootball, splitGames, tidyText, type NameCasing } from './tidy';
import { MONEY, type Bet, type Leg, type Money } from './types';
import { asUnitBets } from './units';

export interface WhoContext {
  /** The NBA team names (`teamIndex`). */
  teams: Map<string, string>;
  same: SameNames;
  names: NameCasing;
}

export interface Who {
  id: string;
  kind: 'player' | 'team';
  name: string;
  sport: string;
  /** The names joined to this one, by their own ids. */
  aka: { id: string; name: string }[];
}

export const whoHref = (id: string) => `/analytics?tab=who&id=${encodeURIComponent(id)}`;
const sportIn = (id: string) => id.slice(0, id.indexOf('|'));
const keyIn = (id: string) => id.slice(id.indexOf('|') + 1);

/** The teams playing in a leg's game, by id. None in a sport of one against one: those two are players. */
function sidesOf(l: Pick<Leg, 'game' | 'sport'>, { teams }: WhoContext): { typed: string; name: string }[] {
  if (ONE_ON_ONE.test(l.sport)) return [];
  return splitGames(l.game)
    .flatMap(gameTeams)
    .map((side) => ({ typed: whoId(l.sport, (isFootball(l.sport) ? null : teamOf(teams, side)) ?? normalize(side)), name: side }));
}

/** Everyone the bets name. `all`: every bet, so that a period or a kind of money changes nobody's name or kind. */
export function whoDirectory(all: Bet[], ctx: WhoContext): Map<string, Who> {
  const spelt = new Map<string, Map<string, number>>();
  const sport = new Map<string, string>();
  const sides = new Set<string>();
  const said = (typed: string, name: string, l: Leg) => {
    const by = spelt.get(typed) ?? new Map<string, number>();
    const text = tidyText(name, ctx.names);
    spelt.set(typed, by.set(text, (by.get(text) ?? 0) + 1));
    if (!sport.has(typed)) sport.set(typed, l.sport.trim());
  };
  for (const l of all.flatMap((b) => b.legs)) {
    const who = whoOf(l, ctx.teams, ctx.same);
    if (who) said(who.typed, who.name, l);
    for (const s of sidesOf(l, ctx)) {
      said(s.typed, s.name, l);
      sides.add(s.typed);
    }
  }
  const nba = (id: string) => sportIn(id) !== '' && !isFootball(sportIn(id)) && teamOf(ctx.teams, keyIn(id)) === keyIn(id);
  // an NBA team by its name; anyone else as most often typed
  // (BT-276: a name said in "Who is this?" may be on no bet: its words with a capital)
  const nameOf = (id: string) => (nba(id) && isNbaSport(sportIn(id)) ? nbaTeamName(keyIn(id)) : ([...(spelt.get(id) ?? [])].sort((a, b) => b[1] - a[1])[0]?.[0] ?? keyIn(id).replace(/(?<![\p{L}'’])\p{L}/gu, (c) => c.toUpperCase())));
  const out = new Map<string, Who>();
  for (const typed of spelt.keys()) {
    const id = ctx.same[typed] ?? typed;
    const was = out.get(id);
    const team = nba(typed) || sides.has(typed);
    const w: Who = was ?? { id, kind: 'player', name: nameOf(id), sport: sport.get(typed)!, aka: [] };
    if (team) w.kind = 'team';
    if (typed !== id) w.aka.push({ id: typed, name: nameOf(typed) });
    out.set(id, w);
  }
  return out;
}

/** The bets of one player or team, each rollover and ladder as one bet; in `on` and `games` also the won bets that became a rung (`pastBets`). */
interface Mine {
  on: Bet[];
  /** They are one of the legs only. */
  also: Bet[];
  /** A team's: every leg in its games. */
  games: Bet[];
  /** A team's: some legs in its games only. */
  gamesAlso: Bet[];
}

export function whoBets(bets: Bet[], ctx: WhoContext): Map<string, Mine> {
  const out = new Map<string, Mine>();
  const of = (id: string) => {
    if (!out.has(id)) out.set(id, { on: [], also: [], games: [], gamesAlso: [] });
    return out.get(id)!;
  };
  for (const b of pastBets(bets)) {
    if (!b.legs.length) continue;
    const picks = b.legs.map((l) => whoOf(l, ctx.teams, ctx.same)?.id ?? null);
    const only = picks.every((p) => p === picks[0]);
    for (const id of new Set(picks)) if (id && (only || !b.rungOf)) of(id)[only ? 'on' : 'also'].push(b);
    const games = b.legs.map((l, i) => new Set([...sidesOf(l, ctx).map((s) => ctx.same[s.typed] ?? s.typed), ...(picks[i] ? [picks[i]] : [])]));
    for (const id of new Set(games.flatMap((g) => [...g]))) {
      const all = games.every((g) => g.has(id));
      if (all || !b.rungOf) of(id)[all ? 'games' : 'gamesAlso'].push(b);
    }
  }
  return out;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface Amount {
  amount: number;
  /** When every bet it adds up has a unit size. */
  units: number | null;
}

/** One kind of money's figures; a bonus bet's profit is real money, its stake is bonus. */
export interface WhoMoney extends RecordNet {
  /** Every stake, pending ones too; a rollover or ladder's first. */
  wagered: Amount;
  /** The stakes still to be settled. */
  open: Amount;
  /** Net / settled stake; null with nothing settled, and for bonus money. */
  roi: number | null;
}

export interface Figures {
  /** No ladder in it, nor in the wins and losses (BT-251). */
  bets: number;
  /** Those settled. */
  settled: number;
  /** Every open bet, a ladder too: its stake is in `open`. */
  pending: number;
  /** Something in it is settled, a ladder too: there is a net. */
  over: boolean;
  wins: number;
  losses: number;
  winRate: number | null;
  /** In the order real, bonus, hypothetical; only the kinds there are. */
  money: WhoMoney[];
  /** The newest bet's game day; '' with none. */
  last: string;
}

function added(bets: Bet[], of: (b: Bet) => number): Amount {
  const sum = (g: Bet[]) => g.reduce((s, b) => s + of(b), 0);
  const u = asUnitBets(bets);
  return { amount: round2(sum(bets)), units: bets.length ? u && sum(u.bets) / u.per : 0 };
}

/** What the rail's record counts, with the pending bets next to it. `raw`: every bet of the page, for whole dutches. */
export function figures(all: Bet[], raw: Bet[]): Figures {
  const on = moneyBets(all);
  const rows = rowsOf(on, raw);
  const over = rows.filter(isOver);
  const settled = over.flatMap(([, g]) => g);
  const record = recordRows(all, raw);
  const done = record.filter(isOver);
  const c = countBets(done.flatMap(([, g]) => g));
  const nets = netsOf(settled);
  return {
    bets: record.length,
    settled: done.length,
    pending: rows.length - over.length,
    over: over.length > 0,
    wins: c.wins,
    losses: c.losses,
    winRate: c.wins + c.losses ? c.wins / (c.wins + c.losses) : null,
    money: MONEY.flatMap((money): WhoMoney[] => {
      const mine = on.filter((b) => b.money === money);
      if (!mine.length) return [];
      const net = nets.find((n) => n.money === money) ?? { money, paid: money === 'bonus' ? 'real' : money, profit: 0, units: 0 };
      const stake = settled.filter((b) => b.money === money).reduce((s, b) => s + realStake(b), 0);
      return [{ ...net, wagered: added(mine, (b) => b.stake), open: added(mine.filter((b) => b.result === 'pending'), (b) => b.stake), roi: stake > 0 ? net.profit / stake : null }];
    }),
    last: all.length ? newestOf(all).slice(0, 10) : '',
  };
}

export interface WhoLine extends Who, Figures {
  /** Bets they are only one of the legs of. */
  also: number;
  /** A team's: bets in its games. */
  games: number;
}

/** "wins" and "losses" are the Won–lost column by one side of it (BT-215). */
export type WhoSort = 'name' | 'bets' | 'record' | 'wins' | 'losses' | 'winRate' | 'net' | 'last';

/** What "Net" sorts by: units when every line has them, else money; the first kind of money a line has. */
function netValue(lines: WhoLine[]): (l: WhoLine) => number | null {
  const units = lines.every((l) => !l.money[0] || l.money[0].units != null);
  return (l) => (l.over && l.money[0] ? (units ? l.money[0].units : l.money[0].profit) : null);
}

/** The figure a line has in a column, as it is sorted and as the leaders are picked; null: none. */
function figureOf(lines: WhoLine[], by: WhoSort): (l: WhoLine) => number | null {
  const net = netValue(lines);
  return (l) => {
    if (by === 'bets') return l.bets;
    if (by === 'net') return net(l);
    if (by === 'winRate') return l.winRate;
    if (!(l.wins + l.losses)) return null;
    return by === 'wins' ? l.wins : by === 'losses' ? l.losses : l.wins - l.losses;
  };
}

/** Sorted by a column, its natural way round (names A to Z, figures high to low) unless `flip`. A line without the figure is always last. */
export function sortWho(lines: WhoLine[], by: WhoSort, flip = false): WhoLine[] {
  const figure = figureOf(lines, by);
  const name = (a: WhoLine, b: WhoLine) => a.name.localeCompare(b.name);
  const dir = flip ? -1 : 1;
  if (by === 'name') return [...lines].sort((a, b) => dir * name(a, b));
  const value = (l: WhoLine): number | string | null => (by === 'last' ? l.last || null : figure(l));
  const compare = (x: number | string, y: number | string) => (x === y ? 0 : x < y ? 1 : -1);
  return [...lines].sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    if (x === null || y === null) return x === y ? name(a, b) : x === null ? 1 : -1;
    return dir * compare(x, y) || b.bets - a.bets || b.also + b.games - (a.also + a.games) || name(a, b);
  });
}

/** BT-215: names with a settled bet a list needs before it has leaders, and won + lost bets a name needs for the win rate boxes. */
export const LEADERS_FROM = 3;
export const RATE_FLOOR = 3;
/** Names shown of a tie; the others are "+2". */
const TIED = 3;

export interface Leader {
  label: string;
  /** The column its label sorts by, the leader's way up. */
  sort: { by: WhoSort; flip: boolean };
  names: WhoLine[];
  /** Others tied with them. */
  more: WhoLine[];
}

const LEADERS: [string, WhoSort, boolean][] = [
  ['Most bets', 'bets', false],
  ['Most wins', 'wins', false],
  ['Most losses', 'losses', false],
  ['Best net', 'net', false],
  ['Worst net', 'net', true],
  ['Best win rate', 'winRate', false],
  ['Worst win rate', 'winRate', true],
];

/** Who leads a list, by the figures of its own columns. A box nobody has a figure for (no loss yet) is not there. */
export function leaders(lines: WhoLine[]): Leader[] {
  const settled = lines.filter((l) => l.over);
  if (settled.length < LEADERS_FROM) return [];
  // kinds of money are never compared: the net boxes are of the first kind there is
  const money = MONEY.find((m) => settled.some((l) => l.money[0]?.money === m));
  return LEADERS.flatMap(([label, by, flip]): Leader[] => {
    const value = figureOf(lines, by);
    const at = (l: WhoLine) => (by === 'net' ? round2(value(l)!) : value(l)!);
    const inIt = lines.filter((l) => value(l) !== null && (by !== 'net' || l.money[0]?.money === money) && (by !== 'winRate' || l.wins + l.losses >= RATE_FLOOR));
    if (!inIt.length) return [];
    const top = (flip ? Math.min : Math.max)(...inIt.map(at));
    if (top === 0 && (by === 'wins' || by === 'losses')) return [];
    const tied = sortWho(inIt.filter((l) => at(l) === top), 'bets');
    return [{ label, sort: { by, flip }, names: tied.slice(0, TIED), more: tied.slice(TIED) }];
  });
}

/** The two lists, per sport, the sport with the most bets first. `bets`: the ones the period and money switches show. */
export function whoLists(bets: Bet[], people: Map<string, Who>, ctx: WhoContext): { key: string; label: string; players: WhoLine[]; teams: WhoLine[] }[] {
  const sports = new Map<string, WhoLine[]>();
  for (const [id, m] of whoBets(bets, ctx)) {
    const who = people.get(id);
    if (!who) continue;
    const count = (list: Bet[]) => rowsOf(moneyBets(list), bets).length;
    const line: WhoLine = { ...who, ...figures(m.on, bets), also: count(m.also), games: who.kind === 'team' ? recordRows(m.games, bets).length : 0 };
    // a team with nothing but one leg of a combination in one of its games: nothing to say of it
    if (!m.on.length && !line.also && !line.games) continue;
    sports.set(sportIn(id), [...(sports.get(sportIn(id)) ?? []), line]);
  }
  const size = (ls: WhoLine[]) => ls.reduce((n, l) => n + l.bets, 0);
  return [...sports]
    .sort(([, a], [, b]) => size(b) - size(a))
    .map(([key, ls]) => ({ key, label: ls[0]!.sport || 'No sport', players: ls.filter((l) => l.kind === 'player'), teams: ls.filter((l) => l.kind === 'team') }));
}

/** Every word typed starts a word of the name, or of a name joined to it; case and accents do not matter. */
export function whoMatches(w: Who, typed: string): boolean {
  const words = normalize(typed).split(/\s+/).filter(Boolean);
  return [w.name, ...w.aka.map((a) => a.name)].some((n) => {
    const own = normalize(n).split(/[\s.-]+/);
    return words.every((x) => own.some((o) => o.startsWith(x)));
  });
}

export interface WhoRow extends PastBet {
  game: string;
  /** What it made; empty while it is pending. */
  net: RecordNet[];
}

/** The bets as lines, newest first, by the row each opens on the Bets page. */
function whoRows(list: Bet[], raw: Bet[], { names }: WhoContext, not: ReadonlySet<string> = new Set()): WhoRow[] {
  return rowsOf(moneyBets(list), raw)
    .filter(([key]) => !not.has(key))
    .sort(newestFirst)
    .map((r) => toRow(r, names));
}
const newestFirst = ([, a]: [string, Bet[]], [, b]: [string, Bet[]]) => newestOf(b).localeCompare(newestOf(a));
function toRow(r: [string, Bet[]], names: NameCasing): WhoRow {
  const legs = r[1].flatMap((b) => b.legs);
  const games = [...new Set(legs.filter((l) => l.game.trim()).map((l) => displayGame(l.game, l.sport, names)))];
  return { ...pastBet(r, names), game: games.join(' · '), net: isOver(r) ? netsOf(r[1]) : [] };
}

export interface WhoTable {
  by: Dimension;
  rows: (Figures & { key: string; label: string })[];
}

const TABLES: Dimension[] = ['market', 'situation', 'part', 'type'];

/** The bets of each line of a small table. A dutch still open is pending in every line it is in, as it is in the total. */
function tableGroups(on: Bet[], raw: Bet[], by: Dimension): Map<string, { label: string; bets: Bet[] }> {
  const open = new Set(rowsOf(on, raw).filter((r) => !isOver(r)).flatMap(([, g]) => g.map((b) => b.id)));
  const whole = on.map((b): Bet => (open.has(b.id) ? { ...b, result: 'pending' } : b));
  const keyOf = groupKeyFn(raw, by);
  const groups = new Map<string, { label: string; bets: Bet[] }>();
  for (const b of whole) {
    const g = keyOf(b);
    groups.set(g.key, { label: groups.get(g.key)?.label ?? g.label, bets: [...(groups.get(g.key)?.bets ?? []), b] });
  }
  return groups;
}

/** The Ladder line of the Type table: its counts are the ladders' own (BT-251), as in Analytics. */
function ownRecord(ladders: Bet[]): Pick<Figures, 'bets' | 'settled' | 'wins' | 'losses' | 'winRate'> {
  const c = countRows(ladders);
  return { bets: c.count, settled: c.count - c.pending, wins: c.wins, losses: c.losses, winRate: c.wins + c.losses ? c.wins / (c.wins + c.losses) : null };
}

function whoTables(on: Bet[], raw: Bet[]): WhoTable[] {
  return TABLES.map((by) => {
    const rows = [...tableGroups(on, raw, by)].map(([key, g]) => ({ key, label: g.label, ...figures(g.bets, raw), ...(by === 'type' && key === 'ladder' ? ownRecord(g.bets) : {}) }));
    return { by, rows: rows.sort((a, b) => (by === 'part' ? PARTS.indexOf(a.key as GamePart) - PARTS.indexOf(b.key as GamePart) : b.bets - a.bets || a.label.localeCompare(b.label))) };
  });
}

/** BT-214: the figures of the page that open the bets behind them; a line of a small table is its "bets". */
export type WhoFigure = 'bets' | 'record' | 'winRate' | 'net' | 'roi' | 'wagered' | 'pending';
export const FIGURE_LABEL: Record<WhoFigure, string> = { bets: 'Bets', record: 'Won–lost', winRate: 'Win rate', net: 'Net', roi: 'ROI', wagered: 'Wagered', pending: 'Pending' };

/** The number clicked, as plain JSON (it is kept in the page's view). */
export interface WhoPick {
  /** Whose page. */
  id: string;
  figure: WhoFigure;
  /** A line of a small table. */
  line?: { by: Dimension; key: string };
  /** A team's "Bets in its games". */
  games?: boolean;
}

/** What a number adds up of each kind of money: the stakes it counts, and what they made. */
export interface BehindLine extends WhoRow {
  stake: { money: Money; amount: Amount }[];
  /** The bets of it the number counts (a rollover is one, "rollover:<id>"), and the rollovers they are in. */
  ids: string[];
  chains: string[];
  /** BT-284: its number in the record. */
  n?: number;
  /** BT-334: a line that is one pick, not a bet: its own id, the leg it is, and whether it was only a part of the bet (no money of its own then). */
  id?: string;
  leg?: string;
  part?: boolean;
  /** Said after the name: "in a ladder". */
  note?: string;
}

export interface Behind {
  title: string;
  lines: BehindLine[];
  /** The figures of just these lines: the number clicked is one of them. */
  all: Figures;
  stake: BehindLine['stake'];
  /** BT-334: the average odds of the lines, where the number is about them. */
  odds?: number;
}

const stakesOf = (f: Figures, open: boolean): BehindLine['stake'] => f.money.map((m) => ({ money: m.money, amount: open ? m.open : m.wagered }));

export const toLine = (r: [string, Bet[]], raw: Bet[], names: NameCasing, open = false): BehindLine => ({ ...toRow(r, names), stake: stakesOf(figures(r[1], raw), open), ids: r[1].map((b) => b.id), chains: [...new Set(r[1].flatMap((b) => (b.rolloverId ? [b.rolloverId] : [])))] });
/** "7 bets", "7 bets + 1 ladder" (BT-251: a ladder is money, no bet of the record). */
const sizeText = (n: number, ladders: number) => [(n > 0 || !ladders) && `${n} ${n === 1 ? 'bet' : 'bets'}`, ladders > 0 && `${ladders} ${ladders === 1 ? 'ladder' : 'ladders'}`].filter(Boolean).join(' + ');

/** BT-275: the settled bets a line of the rail's record counts, newest first; count, won–lost and net are the line's own. */
export function recordBehind({ label, bets, on, raw }: Pick<MarketRecord, 'label' | 'bets' | 'on' | 'raw'>, names: NameCasing): Behind {
  const rows = rowsOf(moneyBets(on), raw).filter(isOver).sort(newestFirst);
  // the won bets that became a ladder's first rung are in the record, their money is the ladder's
  const all = figures([...rows.flatMap(([, g]) => g), ...on.filter((b) => b.rungOf)], raw);
  return { title: `${label} · ${sizeText(bets, rows.filter(([, g]) => g.some((b) => b.ladder)).length)}`, lines: rows.map((r) => toLine(r, raw, names)), all, stake: stakesOf(all, false) };
}

/** BT-284: the bets a record counts as won (or lost), newest first, each with its number: the first line's is the record's. `bets`: one kind of money's. */
export function countBehind(bets: Bet[], kind: NumberedKind, range: DateRange, names: NameCasing): Behind {
  // a won bet that became a ladder's first rung is that bet here, with what it won
  const rows = new Map(recordRows([...collapseRollovers(bets), ...wonRungs(bets, range)], recordBets(bets, range)).map(([k, g]) => [k, g.map((b): Bet => ({ ...b, rungOf: undefined }))]));
  const picked = countNumbers(bets, kind, range).reverse().map((x) => ({ n: x.n, row: [x.key, rows.get(x.key) ?? []] as [string, Bet[]] }));
  const all = figures(picked.flatMap((x) => x.row[1]), bets);
  return { title: `${kind === 'won' ? 'Won' : 'Lost'} · ${sizeText(picked.length, 0)}`, lines: picked.map((x) => ({ ...toLine(x.row, bets, names), n: x.n })), all, stake: stakesOf(all, false) };
}

/** The bets one number of the page counts, picked and added up by the number's own functions. Null when its line is gone. */
function behind(who: Who, on: Bet[], raw: Bet[], { figure, line, games }: WhoPick, { names }: WhoContext): Behind | null {
  const group = line && tableGroups(on, raw, line.by).get(line.key);
  if (line && !group) return null;
  const mine = group?.bets ?? on;
  // the record has no ladder, and the won bets that became a rung; every other list has the ladders with their money, said apart (BT-251)
  const counted = figure === 'record' || figure === 'winRate';
  let rows = (counted ? recordRows(mine, raw).map(([k, g]): [string, Bet[]] => [k, g.map((b) => ({ ...b, rungOf: undefined }))]) : rowsOf(moneyBets(mine), raw)).sort(newestFirst);
  let neither = 0;
  if (figure === 'pending') rows = rows.filter((r) => !isOver(r));
  else if (figure !== 'bets' && figure !== 'wagered') rows = rows.filter(isOver);
  // a bonus stake has no ROI
  if (figure === 'roi') rows = rows.map(([k, g]): [string, Bet[]] => [k, g.filter((b) => !paidByBonus(b))]).filter(([, g]) => g.length);
  if (figure === 'record' || figure === 'winRate') {
    const judged = rows.map((r) => ({ r, c: countBets(r[1]) }));
    const [won, lost] = [judged.filter((x) => x.c.wins), judged.filter((x) => x.c.losses)];
    neither = rows.length - won.length - lost.length;
    rows = [...won, ...lost].map((x) => x.r);
  }
  const all = figures(rows.flatMap(([, g]) => g), raw);
  const open = figure === 'pending';
  const left = rows.filter((r) => !isOver(r)).length;
  const ladders = rows.filter(([, g]) => g.some((b) => b.ladder)).length;
  const n = figure === 'bets' ? recordRows(mine, raw).length : rows.length - ladders;
  const size = sizeText(n, ladders);
  const what = [games && 'Bets in its games', line ? `${DIMENSION_LABEL[line.by]}: ${group!.label}` : FIGURE_LABEL[figure]].filter(Boolean).join(': ');
  return {
    title: [who.name, what, `${size}${left && !open ? ` (${left} pending)` : ''}`, neither && `${neither} neither won nor lost, not counted`].filter(Boolean).join(' · '),
    lines: rows.map((r) => toLine(r, raw, names, open)),
    all,
    stake: stakesOf(all, open),
  };
}

export interface WhoPage {
  on: Figures;
  tables: WhoTable[];
  rows: WhoRow[];
  /** The bets on them as they are saved, for "On the line" and "Biggest swings". */
  saved: Bet[];
  /** A team's: every bet in its games. */
  games: { all: Figures; rows: WhoRow[] } | null;
  also: WhoRow[];
  /** BT-214: the bets behind a number of this page. */
  behind(pick: WhoPick): Behind | null;
}

/** One player's or team's page, from the bets the period and money switches show. */
export function whoPage(who: Who, bets: Bet[], ctx: WhoContext): WhoPage {
  const m = whoBets(bets, ctx).get(who.id) ?? { on: [], also: [], games: [], gamesAlso: [] };
  const team = who.kind === 'team';
  const rows = whoRows(m.on, bets, ctx);
  const games = team ? whoRows(m.games, bets, ctx) : [];
  const ids = new Set(moneyBets(m.on).map((b) => b.id));
  const chains = new Set(m.on.flatMap((b) => (b.rolloverId ? [b.rolloverId] : [])));
  return {
    on: figures(m.on, bets),
    tables: whoTables(m.on, bets),
    rows,
    saved: bets.filter((b) => ids.has(b.id) || (!!b.rolloverId && chains.has(b.rolloverId))),
    games: team ? { all: figures(m.games, bets), rows: games } : null,
    also: whoRows(team ? m.gamesAlso : m.also, bets, ctx, new Set([...rows, ...games].map((r) => r.key))),
    behind: (pick) => behind(who, pick.games ? m.games : m.on, bets, pick, ctx),
  };
}

export const MONEY_NAME: Record<Money, string> = { real: 'Real money', bonus: 'Bonus', hypothetical: 'Hypothetical' };
