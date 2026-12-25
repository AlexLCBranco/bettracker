// The one count of labelled bets: the injury chip's tooltip and the lines under Overtime on Analytics (BT-217) both use it.
//
// It counts ROWS, never labels: a label can sit on a bet, on a dutch as a whole or on a rollover as a whole (dutchNotes),
// and a row is what the Bets table shows as one bet (a rollover with everything under it, a dutch with its splits, a
// dutch and the shot one of its splits started together, else the bet). However many labels a row has, it is one, and
// each bet a label covers has its money added once.

import type { DutchNotes } from './dutchNotes';
import { profit } from './money';
import type { Bet } from './types';

/**
 * Each bet's row key: `r:<rolloverId>`, `d:<dutchId>` or `b:<betId>`. A bet in both a dutch and a rollover (a dutch
 * leg of a shot, or a split banked into a shot) joins the two into one row, named by the dutch.
 */
export function rowKeys(bets: Bet[]): Map<string, string> {
  const parent = new Map<string, string>();
  const find = (k: string): string => {
    let r = k;
    while (parent.has(r)) r = parent.get(r)!;
    return r;
  };
  for (const b of bets) {
    if (!b.dutchId || !b.rolloverId) continue;
    const d = find(`d:${b.dutchId}`);
    const r = find(`r:${b.rolloverId}`);
    if (d !== r) parent.set(d < r ? r : d, d < r ? d : r);
  }
  return new Map(bets.map((b) => [b.id, find(b.rolloverId ? `r:${b.rolloverId}` : b.dutchId ? `d:${b.dutchId}` : `b:${b.id}`)]));
}

/** What a label (with its reasons) says of the bets under it; null when it is not the label counted. */
export type LabelMatch = (label: string, reasons: string[] | null | undefined) => string[] | null;

export interface LabelledRow {
  key: string;
  /** The bets of the row a label covers. */
  bets: Bet[];
  /** What the labels on it say (the reasons), each once. */
  says: Set<string>;
}

/** The labelled rows, oldest first, and every bet's row key. */
export function labelTally(bets: Bet[], notes: DutchNotes, match: LabelMatch): { rows: LabelledRow[]; rowOf: Map<string, string> } {
  const rowOf = rowKeys(bets);
  const rows = new Map<string, LabelledRow & { at: string }>();
  for (const b of bets) {
    // a label typed on the dutch or the rollover covers every bet of it
    const said = [b, notes[b.dutchId ?? ''], notes[b.rolloverId ?? '']].flatMap((x) => (x ? [match(x.label ?? '', x.labelReasons)] : [])).filter((x) => x !== null);
    if (!said.length) continue;
    const key = rowOf.get(b.id)!;
    const at = `${b.placedDate} ${b.createdAt}`;
    const row = rows.get(key) ?? { key, bets: [], says: new Set<string>(), at };
    row.bets.push(b);
    for (const s of said.flat()) row.says.add(s);
    if (at < row.at) row.at = at;
    rows.set(key, row);
  }
  return { rows: [...rows.values()].sort((a, b) => a.at.localeCompare(b.at)).map(({ at: _at, ...r }) => (void _at, r)), rowOf };
}

/** Net profit of the settled ones of these bets. */
export const settledProfit = (bets: Bet[]) => Math.round(bets.reduce((s, b) => s + (b.result === 'pending' ? 0 : profit(b)), 0) * 100) / 100;
