// BT-26: the Bets page's tabs (All / To settle / Upcoming / Banked), the order its rows are in, and where the selection goes.

import { todayISO } from './dates';
import { groupRows, rowBets, rowKey, type BetRow } from './dutch';
import { chainSummary } from './rollover';
import { settleQueue } from './settle';
import { dayGroups, newestFirst, type DayGroup } from './table';
import type { Bet } from './types';

export const TABS = ['all', 'settle', 'upcoming', 'banked'] as const;
export type Tab = (typeof TABS)[number];
export const TAB_LABEL: Record<Tab, string> = { all: 'All', settle: 'To settle', upcoming: 'Upcoming', banked: 'Banked' };
/** Each tab's hover text. To settle, Upcoming and Banked never share a row: together they are everything still open. */
export const TAB_TITLE: Record<Tab, string> = {
  all: 'Every bet',
  settle: 'Pending bets whose game date is today or earlier: ready to settle now',
  upcoming: 'Pending bets on games after today: they move to To settle on game day',
  banked: 'Money won and banked, waiting for its next bet',
};
/** The tab in the URL; the old "?tab=pending" opens Upcoming. */
export const parseTab = (v: unknown): Tab => (v === 'pending' ? 'upcoming' : TABS.includes(v as Tab) ? (v as Tab) : 'all');

/** A row's selection key (see dutch.ts). A dutch's split lines and a rollover's bets are selected as "bet:<id>". */
export { rowKey };

/**
 * A bet still pending, or a rollover shot with a bet in play. An open shot (banked, no bet in play yet) is on the
 * Banked tab only.
 */
const isPendingRow = (r: BetRow) => (r.kind === 'rollover' ? chainSummary(r.bets).outcome === 'pending' : (r.kind === 'bet' ? [r.bet] : r.bets).some((b) => b.result === 'pending'));

/** Shown on the Banked tab: an open shot or ladder (money won and banked, waiting for its next bet). */
export const isBankedRow = (r: BetRow) => r.kind === 'rollover' && chainSummary(r.bets).outcome === 'open';

const due = (b: Bet) => b.gameDate || b.placedDate;

/**
 * A bet cashed out today (by its last save, in the app's day): it stays on the To settle or Upcoming tab, so a
 * cash-out never makes its row vanish from where it was settled (W / L "woulda" can still be set there). Once its
 * woulda won / lost is set there is nothing left to do on it, and it leaves.
 */
export const cashedOutToday = (b: Bet, today: string) => b.result === 'cash-out' && !b.wouldHave && !!b.updatedAt && !Number.isNaN(Date.parse(b.updatedAt)) && todayISO(new Date(b.updatedAt)) === today;
const keptRow = (r: BetRow, today: string) => rowBets(r).some((b) => cashedOutToday(b, today));

/** A row's game date: its earliest pending bet's (the latest bet's once none is pending). */
const dateOf = (r: BetRow) => (r.kind === 'bet' ? due(r.bet) : (r.bets.filter((b) => b.result === 'pending').map(due).sort()[0] ?? r.bets.map(due).sort().at(-1)!));

/**
 * The table's days for a tab. All: every bet, latest game first, under its game date. To settle: the Settle queue (pending,
 * game date today or earlier), oldest first, under its game date. Upcoming: every other pending row (no bet due yet),
 * soonest game first, under its game date. Banked: the open shots, by game date like All. A row is in one of To settle / Upcoming / Banked at
 * most. `keep`: To settle and Upcoming also keep the rows cashed out today, by their game date (off for the counts).
 */
export function tabDays(bets: Bet[], tab: Tab, today: string, keep = true): DayGroup[] {
  // latest game first; the sort is stable, so a day keeps the newest-added bet on top
  const latest = (rows: BetRow[]) => {
    const n = newestFirst(rows);
    return dayGroups(n.rows, n.dateOf);
  };
  if (tab === 'all') return latest(groupRows(bets));
  if (tab === 'banked') return latest(groupRows(bets).filter(isBankedRow));
  // a rollover's pending bet is queued on its own; the tab shows its whole shot
  const chain = (id: string) => bets.filter((b) => b.rolloverId === id);
  const queue: BetRow[] = settleQueue(bets, today).map((it) =>
    it.kind === 'dutch' ? { kind: 'dutch', dutchId: it.dutchId, bets: it.bets } : it.bet.rolloverId ? { kind: 'rollover', rolloverId: it.bet.rolloverId, bets: chain(it.bet.rolloverId) } : { kind: 'bet', bet: it.bet },
  );
  const queued = new Set(queue.map(rowKey));
  const isDue = (r: BetRow) => dateOf(r) <= today;
  const kept = keep ? groupRows(bets).filter((r) => keptRow(r, today) && !queued.has(rowKey(r)) && !isPendingRow(r)) : [];
  const byDate = (rows: BetRow[]) => dayGroups([...rows].sort((a, b) => dateOf(a).localeCompare(dateOf(b))), dateOf);
  if (tab === 'upcoming') return byDate([...groupRows(bets).filter((r) => isPendingRow(r) && !queued.has(rowKey(r))), ...kept.filter((r) => !isDue(r))]);
  // oldest first; a kept row goes last in its day (the sort is stable)
  return byDate([...queue, ...kept.filter(isDue)]);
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
