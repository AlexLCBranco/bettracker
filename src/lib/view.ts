// BT-26: the Bets page's tabs (BT-95: All / Open / Settled / Banked; BT-108: Today first; BT-164: Planned), the order its rows are in, and where the selection goes.

import { groupRows, rowBets, rowKey, type BetRow } from './dutch';
import { chainSummary, isLadder } from './rollover';
import { settleQueue } from './settle';
import { dayGroups, newestFirst, startedBy, type DayGroup } from './table';
import type { Bet } from './types';

export const TABS = ['today', 'all', 'open', 'planned', 'settled', 'banked'] as const;
export type Tab = (typeof TABS)[number];
export const TAB_LABEL: Record<Tab, string> = { today: 'Today', all: 'All', open: 'Open', planned: 'Planned', settled: 'Settled', banked: 'Banked' };
/** Each tab's hover text. Open and Banked never share a row: together they are everything still in play. */
export const TAB_TITLE: Record<Tab, string> = {
  today: 'Every bet on a game of today (the day ends at 05:00), whatever its result: first the ones placed today, the one added last at the top; then, under "Finishing today", the ones placed earlier',
  all: 'Every bet',
  open: 'Every bet not settled yet: first the ones ready to settle (game today or earlier), then the later games; in a day, the one added last at the top',
  planned: 'Bets you mean to make, newest day first: they count for nothing until you place them',
  settled: 'Every settled bet: won, lost, void or cashed out, newest day first',
  banked: 'Money won and banked, waiting for its next bet',
};
/** BT-95: the two groups of the Open tab, each under its own line; BT-114: the Today tab's rows placed earlier. */
export type OpenSection = 'ready' | 'later' | 'finishing';
export const SECTION_LABEL: Record<OpenSection, string> = { ready: 'Ready to settle', later: 'Later', finishing: 'Finishing today' };
/** The tab in the URL; the old "?tab=settle", "?tab=upcoming" and "?tab=pending" open Open (BT-95). */
const OLD_TABS: Record<string, Tab> = { settle: 'open', upcoming: 'open', pending: 'open' };
export const parseTab = (v: unknown): Tab => (typeof v === 'string' && OLD_TABS[v]) || (TABS.includes(v as Tab) ? (v as Tab) : 'all');

/** A row's selection key (see dutch.ts). A dutch's split lines and a rollover's bets are selected as "bet:<id>". */
export { rowKey };

/**
 * A bet still pending, or a rollover shot with a bet in play. An open shot (banked, no bet in play yet) is on the
 * Banked tab only.
 */
const isPendingRow = (r: BetRow) => (r.kind === 'rollover' ? chainSummary(r.bets).outcome === 'pending' : (r.kind === 'bet' ? [r.bet] : r.bets).some((b) => b.result === 'pending'));

/** Money won and waiting for its next bet: an open shot, or a ladder between two rungs. */
const isWaitingRow = (r: BetRow) => r.kind === 'rollover' && chainSummary(r.bets).outcome === 'open';

/** Shown on the Banked tab: an open shot. A ladder is not a banked shot: between two rungs it is on All and the Ladders page. */
export const isBankedRow = (r: BetRow) => isWaitingRow(r) && !isLadder(rowBets(r));

const due = (b: Bet) => b.gameDate || b.placedDate;

/** A row's game date: its earliest pending bet's (the latest bet's once none is pending). */
const dateOf = (r: BetRow) => (r.kind === 'bet' ? due(r.bet) : (r.bets.filter((b) => b.result === 'pending').map(due).sort()[0] ?? r.bets.map(due).sort().at(-1)!));

/** BT-95: a settled row: nothing in it pending, and not an open shot (that is Banked) or a ladder still going. */
const isSettledRow = (r: BetRow) => !isPendingRow(r) && !isWaitingRow(r);

/**
 * The table's days for a tab. All: every bet, latest game first, under its game date. Open (BT-95): first the Settle
 * queue (pending, game date today or earlier), oldest first, each day marked `section: 'ready'`; then every other pending
 * row (no bet due yet), soonest game first, marked 'later'; inside a day the row added last is on top (BT-162). Settled: every settled row, latest game first like All.
 * Banked: the open shots, by game date like All. A row is in one of Open / Banked at most. BT-107: Open holds only
 * what is still in play; a cash-out goes to Settled the moment it is saved, its woulda set or not.
 */
export function tabDays(bets: Bet[], tab: Tab, today: string, startOf?: (b: Bet) => string, isOn?: (b: Bet) => boolean): DayGroup[] {
  if (tab === 'today') return todayDays(bets, today, startOf, isOn);
  // BT-164: its rows are planned picks, no bets (src/lib/plannedBets.ts)
  if (tab === 'planned') return [];
  if (tab === 'open') {
    const { ready, later } = openParts(bets, today);
    return [...ready.map((d) => ({ ...d, section: 'ready' as const })), ...later.map((d) => ({ ...d, section: 'later' as const }))];
  }
  // latest game first; the sort is stable, so a day keeps the newest-added bet on top
  const latest = (rows: BetRow[]) => {
    const n = newestFirst(rows);
    return dayGroups(n.rows, n.dateOf);
  };
  if (tab === 'settled') return latest(groupRows(bets).filter(isSettledRow));
  return latest(tab === 'banked' ? groupRows(bets).filter(isBankedRow) : groupRows(bets));
}

/** BT-108: when a row was last added to: its newest bet's creation time (a dutch or rollover goes by its newest part). */
const addedAt = (r: BetRow) => rowBets(r).reduce((m, b) => (b.createdAt > m ? b.createdAt : m), '');
const newest = (a: BetRow, b: BetRow) => addedAt(b).localeCompare(addedAt(a));

/**
 * BT-378: the Today tab is the bets on today's games (`isOn`; the app's day, ends 05:00, so `today` is todayISO()), whatever
 * their result and whenever they were logged. BT-108: first the rows with one placed today, newest added first; drawn with no day
 * heading (`flat`) and no Ready / Later split.
 * BT-114: then, under "Finishing today", the rows placed earlier (any kind: bet, dutch,
 * rollover or ladder, open or settled), by tip-off when `startOf` knows one (rows without one after), else newest
 * added first. A row is listed once. PPs are not bets, so never here.
 */
export function todayDays(bets: Bet[], today: string, startOf: (b: Bet) => string = () => '', isOn: (b: Bet) => boolean = (b) => due(b) === today): DayGroup[] {
  const rows = groupRows(bets).map((r) => ({ r, on: rowBets(r).filter(isOn) })).filter((x) => x.on.length);
  const isNew = (on: Bet[]) => on.some((b) => b.placedDate === today);
  const placed = rows.filter((x) => isNew(x.on)).map((x) => x.r).sort(newest);
  const start = (on: Bet[]) => on.map(startOf).filter(Boolean).sort()[0] ?? '';
  const finishing = rows
    .filter((x) => !isNew(x.on))
    .map(({ r, on }) => ({ r, s: start(on) }))
    .sort((a, b) => (a.s && b.s ? a.s.localeCompare(b.s) : a.s ? -1 : b.s ? 1 : 0) || newest(a.r, b.r))
    .map((x) => x.r);
  return [
    ...dayGroups(placed, () => today).map((d) => ({ ...d, flat: true })),
    ...dayGroups(finishing, () => today).map((d) => ({ ...d, flat: true, section: 'finishing' as const })),
  ];
}

/**
 * The settle queue as rows, each row once; the tab shows a rollover's whole shot. BT-106: a rollover's pending bets
 * are queued one by one (a dutch leg has two or more) and each stands for the same shot row: shown twice, the copies
 * shared one React key and the page kept showing a stale one, so W / L on its splits seemed to do nothing.
 */
function queueRows(bets: Bet[], today: string): BetRow[] {
  const chain = (id: string) => bets.filter((b) => b.rolloverId === id);
  const rows = new Map<string, BetRow>();
  for (const it of settleQueue(bets, today)) {
    const r: BetRow = it.kind === 'dutch' ? { kind: 'dutch', dutchId: it.dutchId, bets: it.bets } : it.bet.rolloverId ? { kind: 'rollover', rolloverId: it.bet.rolloverId, bets: chain(it.bet.rolloverId) } : { kind: 'bet', bet: it.bet };
    if (!rows.has(rowKey(r))) rows.set(rowKey(r), r);
  }
  return [...rows.values()];
}

/** How many rows are ready to settle (a shot with several bets due is one): the counts on the page and the top bar. */
export const settleCount = (bets: Bet[], today: string) => queueRows(bets, today).length;

/**
 * Rows by game date, soonest first, and inside a day the one added last on top (BT-162). A shot whose dutch is on the same
 * day stays right under it, as one bet (see blockAt): the two go by the newest bet of both.
 */
function openDays(rows: BetRow[]): DayGroup[] {
  const leadOf = new Map(rows.map((r) => [r, (r.kind === 'rollover' && rows.find((d) => d.kind === 'dutch' && dateOf(d) === dateOf(r) && startedBy(r, d))) || r] as const));
  const blocks = rows
    .filter((r) => leadOf.get(r) === r)
    .map((r) => {
      const all = [r, ...rows.filter((x) => x !== r && leadOf.get(x) === r).sort(newest)];
      return { all, date: dateOf(r), added: all.map(addedAt).sort().at(-1)! };
    });
  blocks.sort((a, b) => a.date.localeCompare(b.date) || b.added.localeCompare(a.added));
  return dayGroups(blocks.flatMap((b) => b.all), dateOf);
}

/** BT-95: the Open tab's two groups: ready to settle (what "To settle" held) and later (what "Upcoming" held). */
export function openParts(bets: Bet[], today: string): { ready: DayGroup[]; later: DayGroup[] } {
  const queue = queueRows(bets, today);
  const queued = new Set(queue.map(rowKey));
  return {
    ready: openDays(queue),
    later: openDays(groupRows(bets).filter((r) => isPendingRow(r) && !queued.has(rowKey(r)))),
  };
}

/** The bets a tab shows (for the stats strip), each once (a banked dutch split is in two rows). */
export const tabBets = (days: DayGroup[]): Bet[] => [...new Map(days.flatMap((d) => d.rows.flatMap((r) => (r.kind === 'bet' ? [r.bet] : r.bets))).map((b) => [b.id, b])).values()];

/** The rows' keys in the order shown: what ↑ ↓ move through. */
export const rowKeys = (days: DayGroup[]): string[] => days.flatMap((d) => d.rows.map(rowKey));

/** ↑ ↓: the key `delta` rows away (the first row when nothing is selected), kept inside the list. */
export function moveKey(keys: string[], key: string | null, delta: number): string | null {
  if (!keys.length) return null;
  const i = key ? keys.indexOf(key) : -1;
  if (i < 0) return keys[0]!;
  return keys[Math.max(0, Math.min(keys.length - 1, i + delta))]!;
}

/** After settling `key`: the row below it (the one above when it was last), so settling is one key per row. */
export function nextKey(keys: string[], key: string): string | null {
  const i = keys.indexOf(key);
  if (i < 0) return null;
  return keys[i + 1] ?? keys[i - 1] ?? null;
}
