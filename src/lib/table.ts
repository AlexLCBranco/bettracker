// BT-23: what the bet table shows, as plain data (tested without a browser): rows grouped by day with a total per
// day, the Result column's one sub-line, and games written "Away @ Home".

import { countBets, groupRows, inNormalRecord, recordBets, rowBets, wonRungs, type BetRow } from './dutch';
import { comboHits, dutchHits } from './hits';
import { ladderEnds, type LadderEnd } from './ladderEnds';
import { profit, profitMoney } from './money';
import type { GameHead } from './dayOrder';
import type { DutchNotes } from './dutchNotes';
import { sameHalves, togetherParts } from './splitShot';
import { isFirst, twinRow } from './twice';
import { collapseRollovers } from './rollover';
import { showGame, tidyGame, tidyNames, type NameCasing } from './tidy';
import type { Bet, Leg, Money } from './types';
import { asUnitBets } from './units';

/** The day a table row sits under: a bet's date, a dutch's earliest, a rollover's latest (it sits where its newest bet is). */
export const rowDate = (r: BetRow): string =>
  r.kind === 'bet' ? gameDay(r.bet) : r.kind === 'dutch' ? r.bets.map(gameDay).sort()[0]! : r.bets.map(gameDay).sort().at(-1)!;
/** A bet's game date (its bet date when it has none). */
const gameDay = (b: Bet) => b.gameDate || b.placedDate;

export interface DayNet {
  money: Money;
  value: number;
  /** BT-38: the same net in units, when every bet of that money that day has a unit size (else null). */
  units: number | null;
}

export interface DayGroup {
  date: string;
  rows: BetRow[];
  /** Bets, a dutch counted once (with the shots its splits started, see newestFirst); no ladder (BT-251). */
  count: number;
  /** Net profit of the settled bets, per money scope present (real first); none while nothing is settled. */
  nets: DayNet[];
  /** BT-58: won / lost / pending, a dutch or rollover counted once (as summarize counts). */
  record: DayRecord;
  /** BT-251: how the ladders in its rows ended. */
  ends: LadderEnd[];
  /** BT-95: on the Open tab, which group the day is in ("Ready to settle" or "Later"); BT-114: "Finishing today" on Today. */
  section?: 'ready' | 'later' | 'finishing';
  /** BT-203: the rows before the order picked for the table: what the day's cards and games are made from. */
  asAdded?: BetRow[];
  /** BT-108: drawn without its day heading (the Today tab). */
  flat?: boolean;
  /** BT-253: with the order on "By game", the line drawn over a game's first row; drawing only. */
  heads?: ReadonlyMap<BetRow, GameHead>;
}

export interface DayRecord {
  wins: number;
  losses: number;
  pending: number;
}

/** BT-58: a week's subtotal (Monday to Sunday, owner 2026-11-26), shown after its last day on the All tab. */
export interface WeekTotal {
  /** Monday and Sunday of the week. */
  from: string;
  to: string;
  count: number;
  record: DayRecord;
  ends: LadderEnd[];
  nets: DayNet[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

type DutchRow = Extract<BetRow, { kind: 'dutch' }>;
type ShotRow = Extract<BetRow, { kind: 'rollover' }>;

/** A shot whose first bet is a split of this dutch: the two count as ONE bet (see countBets). */
export const startedBy = (shot: ShotRow, dutch: DutchRow) => shot.bets.some((b) => b.dutchId === dutch.dutchId);

/**
 * Rows newest day first (the order given kept within a day). A dutch whose split started rollover shots forms one
 * block with them: the dutch, then its shots, all on the day of the block's newest bet (owner, 2026-12-06: "show me
 * the full rollover together"), so the dutch leaves its own day once a later bet is on its shot.
 */
export function newestFirst(rows: BetRow[]): { rows: BetRow[]; dateOf(r: BetRow): string } {
  const dutches = rows.filter((r): r is DutchRow => r.kind === 'dutch');
  const shotsOf = new Map<BetRow, ShotRow[]>();
  const follows = new Set<BetRow>();
  for (const r of rows) {
    if (r.kind !== 'rollover') continue;
    const d = dutches.find((x) => startedBy(r, x));
    if (!d) continue;
    shotsOf.set(d, [...(shotsOf.get(d) ?? []), r]);
    follows.add(r);
  }
  const blockDate = new Map<BetRow, string>();
  for (const [d, shots] of shotsOf) {
    const day = [d, ...shots].map(rowDate).sort().at(-1)!;
    for (const r of [d, ...shots]) blockDate.set(r, day);
  }
  const dateOf = (r: BetRow) => blockDate.get(r) ?? rowDate(r);
  const lead = rows.filter((r) => !follows.has(r)).sort((a, b) => dateOf(b).localeCompare(dateOf(a)));
  return { rows: lead.flatMap((r) => [r, ...(shotsOf.get(r) ?? [])]), dateOf };
}

/**
 * The block row `i` is a shot of: its dutch (right above it, or above the dutch's other shots) and every shot of the
 * block; `last` on the block's last row. Null for any other row, the dutch's own included.
 */
export function blockAt(rows: BetRow[], i: number): { lead: DutchRow; shots: ShotRow[]; last: boolean } | null {
  if (rows[i]?.kind !== 'rollover') return null;
  let j = i;
  while (j >= 0 && rows[j]!.kind === 'rollover') j--;
  const lead = rows[j];
  if (lead?.kind !== 'dutch') return null;
  const shots: ShotRow[] = [];
  for (let k = j + 1; k < rows.length; k++) {
    const r = rows[k]!;
    if (r.kind !== 'rollover' || !startedBy(r, lead)) break;
    shots.push(r);
  }
  return i <= j + shots.length ? { lead, shots, last: i === j + shots.length } : null;
}

/** A row as drawn; `twin`: the same row of the other half of a split shot, or (on a card only, BT-252) of the bet's twin, drawn in this one. */
export interface DrawnRow {
  row: BetRow;
  twin?: BetRow;
}

/**
 * BT-149: a day's rows as drawn: the two halves of a split shot are one block while they are the same (every row of
 * one half beside its own in the other). Drawing only: counts and totals read the rows themselves.
 */
export function mergeHalves(rows: BetRow[], all: Bet[], notes: DutchNotes = {}): DrawnRow[] {
  const from = (r: BetRow) => rowBets(r).find((b) => b.splitFrom)?.splitFrom;
  const what = (r: BetRow) => `${r.kind}:${rowBets(r).map((b) => b.splitFrom?.bet).sort().join()}`;
  const twins = new Map<BetRow, BetRow>();
  for (const id of new Set(rows.flatMap((r) => from(r)?.id ?? []))) {
    if (!sameHalves(id, all, notes)) continue;
    const mine = rows.filter((r) => from(r)?.id === id);
    const n = Math.min(...mine.map((r) => from(r)!.n));
    const one = mine.filter((r) => from(r)!.n === n);
    const two = mine.filter((r) => from(r)!.n !== n);
    const pairs = one.map((r) => [r, two.find((x) => what(x) === what(r))] as const);
    // a half that is not all on this day is drawn on its own
    if (one.length === two.length && pairs.every(([, t]) => t)) for (const [r, t] of pairs) twins.set(r, t!);
  }
  return drawn(rows, twins);
}

function drawn(rows: BetRow[], twins: Map<BetRow, BetRow>): DrawnRow[] {
  const gone = new Set(twins.values());
  return rows.filter((r) => !gone.has(r)).map((row) => ({ row, ...(twins.has(row) ? { twin: twins.get(row)! } : {}) }));
}

/** BT-212: the rows that are two identical bets while they are the same: the first one's row, and its twin's. */
function twinPairs(rows: BetRow[], all: Bet[], notes: DutchNotes): Map<BetRow, BetRow> {
  const out = new Map<BetRow, BetRow>();
  const byIds = (bets: Bet[]) => bets.map((b) => b.id).sort().join();
  const tied = rows.filter((r) => rowBets(r).some((b) => b.pair));
  const place = new Map(tied.map((r) => [byIds(rowBets(r)), r]));
  for (const r of tied) {
    if (!isFirst(rowBets(r))) continue;
    const two = twinRow(rowBets(r), all, notes);
    const t = two && place.get(byIds(two));
    if (t && t.kind === r.kind) out.set(r, t);
  }
  return out;
}

/** BT-278: the rows among these that are one of a bet logged twice, with the other one here too. */
export const twiceRows = (rows: BetRow[], all: Bet[], notes: DutchNotes = {}): Set<BetRow> => new Set([...twinPairs(rows, all, notes)].flat());

/** BT-212: rows with each one's twin in it, for cards only (one card says both): the table draws both rows (BT-252). */
export const mergeTwins = (rows: BetRow[], all: Bet[], notes: DutchNotes = {}): DrawnRow[] => drawn(rows, twinPairs(rows, all, notes));

const pairsOf = (rows: BetRow[]) => new Set(rows.flatMap(rowBets).flatMap((b) => (b.pair ? [`${b.pair.id}:${b.result}`] : [])));
/** BT-252: whether these rows and those are the two of a bet logged twice, with the same result so far. */
export const tiedRows = (a: BetRow[], b: BetRow[]): boolean => {
  const ids = pairsOf(a);
  return ids.size > 0 && [...pairsOf(b)].some((id) => ids.has(id));
};

/** BT-252: the two of a bet logged twice are next to each other, each with the shots its dutch started; the rest keep their order. */
function togetherTwins(rows: BetRow[]): BetRow[] {
  if (pairsOf(rows).size === 0) return rows;
  const blocks: BetRow[][] = [];
  rows.forEach((r, i) => (i > 0 && blockAt(rows, i) ? blocks.at(-1)!.push(r) : blocks.push([r])));
  const done = new Set<BetRow[]>();
  return blocks.flatMap((b) => {
    if (done.has(b)) return [];
    const both = [b, ...blocks.filter((x) => x !== b && !done.has(x) && tiedRows(b, x))];
    both.forEach((x) => done.add(x));
    return both.flat();
  });
}

/** Rows cut into runs of one day, in the order given (a new header whenever the date changes); by bet date unless told. */
export function dayGroups(rows: BetRow[], dateOf: (r: BetRow) => string = rowDate): DayGroup[] {
  const out: DayGroup[] = [];
  for (const r of rows) {
    const date = dateOf(r);
    let g = out[out.length - 1];
    if (!g || g.date !== date) out.push((g = { date, rows: [], count: 0, nets: [], record: { wins: 0, losses: 0, pending: 0 }, ends: [] }));
    g.rows.push(r);
  }
  // BT-251: a won bet that became a ladder's first rung is a win of its own day, wherever the ladder stands
  const won = wonRungs(rows.flatMap(rowBets));
  for (const g of out) {
    g.rows = togetherTwins(togetherParts(g.rows, rowBets));
    // a shot under its dutch is the same bet as the dutch
    const mine = out.find((x) => x.date === g.date) === g ? won.filter((b) => gameDay(b) === g.date) : [];
    g.count = g.rows.filter((r, i) => inNormalRecord(r) && !blockAt(g.rows, i)).length + mine.length;
    const bets = g.rows.flatMap(rowBets);
    g.nets = netsOf(bets);
    g.record = recordOf(bets, mine);
    g.ends = ladderEnds(bets);
  }
  return out;
}

/** Net profit of the settled bets per money present (real first), with units when every bet of that money has a unit size. */
function netsOf(all: Bet[]): DayNet[] {
  const sums = new Map<Money, number>();
  for (const b of collapseRollovers(all)) if (b.result !== 'pending') sums.set(profitMoney(b.money), (sums.get(profitMoney(b.money)) ?? 0) + profit(b));
  return (['real', 'hypothetical'] as Money[])
    .filter((m) => sums.has(m))
    .map((money) => {
      const ub = asUnitBets(all.filter((b) => profitMoney(b.money) === money));
      const units = ub ? round2(collapseRollovers(ub.bets).reduce((t, b) => t + (b.result === 'pending' ? 0 : profit(b)), 0)) / ub.per : null;
      return { money, value: round2(sums.get(money)!), units };
    });
}

/** The record of a day's or a week's rows; `won`: the first rungs of ladders that are its wins (`wonRungs`), wherever their ladder stands. */
export const recordOf = (bets: Bet[], won: Bet[]): DayRecord => {
  const c = countBets([...recordBets(bets).filter((b) => !b.rungOf), ...won]);
  return { wins: c.wins, losses: c.losses, pending: countBets(bets).pending };
};

/** "3W 1L", with "2 pending" when any; "" when nothing is settled or pending. */
export function recordText(r: DayRecord): string {
  const parts = [r.wins + r.losses > 0 ? `${r.wins}W ${r.losses}L` : '', r.pending > 0 ? `${r.pending} pending` : ''];
  return parts.filter(Boolean).join(' · ');
}

/** The Monday of a date's week (local calendar arithmetic). */
export function weekStart(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const dt = new Date(y, m - 1, d, 12);
  const back = (dt.getDay() + 6) % 7; // Monday 0 … Sunday 6
  dt.setDate(dt.getDate() - back);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

/**
 * BT-58: one subtotal per week, keyed by the index of the week's last day in the order shown (the table puts it after
 * that day). Days of one week are contiguous on the All tab (newest first).
 */
export function weekTotals(days: DayGroup[]): Map<number, WeekTotal> {
  const out = new Map<number, WeekTotal>();
  const won = wonRungs(days.flatMap((d) => d.rows.flatMap(rowBets)));
  let i = 0;
  while (i < days.length) {
    const from = weekStart(days[i]!.date);
    let j = i;
    while (j + 1 < days.length && weekStart(days[j + 1]!.date) === from) j++;
    const week = days.slice(i, j + 1);
    const bets = [...new Map(week.flatMap((d) => d.rows.flatMap((r) => (r.kind === 'bet' ? [r.bet] : r.bets))).map((b) => [b.id, b])).values()];
    const [y, m, d] = from.split('-').map(Number) as [number, number, number];
    const sun = new Date(y, m - 1, d + 6, 12);
    const to = `${sun.getFullYear()}-${String(sun.getMonth() + 1).padStart(2, '0')}-${String(sun.getDate()).padStart(2, '0')}`;
    const mine = won.filter((b) => gameDay(b) >= from && gameDay(b) <= to);
    out.set(j, {
      from,
      to,
      count: week.reduce((n, x) => n + x.count, 0) + mine.filter((b) => !week.some((d) => d.date === gameDay(b))).length,
      record: recordOf(bets, mine),
      ends: ladderEnds(bets),
      nets: netsOf(bets),
    });
    i = j + 1;
  }
  return out;
}

/** Bets grouped for the table, `limit` rows at most (a dutch is one row). */
export const tableDays = (bets: Bet[], limit?: number) => dayGroups(groupRows(bets).slice(0, limit));

export const betsText = (n: number) => `${n} ${n === 1 ? 'bet' : 'bets'}`;

/**
 * A game as shown, names cased properly (saved "A vs B"). BT-78: the separator follows the sport: football reads
 * "Flamengo x Palmeiras" (home first), everything else, and a game with no sport, "Celtics @ Warriors" (away first).
 * The teams are never swapped.
 */
export const displayGame = (game: string, sport = '', names: NameCasing = new Map()) => showGame(tidyNames(tidyGame(game), names), sport);

/** The distinct games of some legs, as shown (a game's sport: the first one its legs give). */
export function legGames(legs: Pick<Leg, 'game' | 'sport'>[], names: NameCasing = new Map()): string[] {
  const sports = new Map<string, string>();
  for (const l of legs) {
    const k = displayGame(l.game, '', names);
    if (k && !sports.get(k)) sports.set(k, l.sport.trim());
  }
  return [...sports].map(([k, sport]) => displayGame(k, sport, names));
}
export const legMarkets = (legs: Pick<Leg, 'market'>[]) => [...new Set(legs.map((l) => l.market.trim()).filter(Boolean))];

/**
 * A bet row's muted result text: a won / pending combination's legs that hit ("2 of 3 legs hit", once a leg is
 * settled). A lost combination has none: its losing legs are listed on their own line instead (BT-27, losingLegs).
 */
export function betResultLine(b: Bet): string | null {
  if (b.type !== 'combination') return null;
  if (b.result !== 'won' && b.result !== 'half-won' && b.result !== 'pending') return null;
  const h = comboHits(b);
  if (!h || h.splits === 0) return null;
  return `${h.hits} of ${h.splits + h.pending} legs hit`;
}

/** A dutch row's line under its pill: "1 of 2 splits hit", once a split is settled (void splits left out). */
export function dutchResultLine(bets: Bet[]): string | null {
  const h = dutchHits(bets);
  if (h.splits === 0) return null;
  return `${h.hits} of ${h.splits + h.pending} splits hit`;
}
