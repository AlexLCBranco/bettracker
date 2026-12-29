// BT-284: "Number them": #1, #2, #3… on each bet a record counted as won (or lost), oldest first, so the last number is the
// record's own. Made from the very rows `countBets` counts (`countedRows`, src/lib/dutch.ts), never counted a second way.

import { countedRows, recordBets, rowBets, rowKey, type CountedKind } from './dutch';
import { moneyGroups } from './headline';
import type { MoneyScope } from './money';
import type { DateRange } from './period';
import { dayGroups, newestFirst } from './table';
import type { Bet } from './types';

/** The two parts of the record that can be numbered. */
export type NumberedKind = Extract<CountedKind, 'won' | 'lost'>;
export const canNumber = (kind: CountedKind | ''): kind is NumberedKind => kind === 'won' || kind === 'lost';

export interface CountNumber {
  n: number;
  /** The row the record counted: a dutch's, a rollover's or the bet's own. */
  key: string;
  /** The table's row it is drawn on: its ladder's, for a won bet that was made the first rung (BT-251). */
  row: string;
  rung: boolean;
}

/** One record's numbers, oldest first. `range`: the record's own (see `recordBets`). */
export function countNumbers(bets: Bet[], kind: NumberedKind, range?: DateRange): CountNumber[] {
  const counted = countedRows(recordBets(bets, range));
  const hit = new Set(counted.filter((x) => x.outcome === kind).map((x) => rowKey(x.row)));
  // in the table's own order, from the bottom up; the rows counted with another one keep a shot's dutch on its newest day
  const { rows, dateOf } = newestFirst(counted.map((x) => x.row));
  return dayGroups(rows, dateOf)
    .flatMap((d) => d.rows)
    .filter((r) => hit.has(rowKey(r)))
    .reverse()
    .map((r, i) => {
      const ladder = rowBets(r).find((b) => b.rungOf)?.rungOf;
      return { n: i + 1, key: rowKey(r), row: ladder ? `rollover:${ladder}` : rowKey(r), rung: !!ladder };
    });
}

/** The numbers by the table's rows: each kind of money has its own record, so its own #1. */
export function numbersByRow(bets: Bet[], scope: MoneyScope, kind: NumberedKind, range?: DateRange): Map<string, CountNumber[]> {
  const out = new Map<string, CountNumber[]>();
  for (const g of moneyGroups(bets, scope)) for (const x of countNumbers(g.bets, kind, range)) out.set(x.row, [...(out.get(x.row) ?? []), x]);
  return out;
}
