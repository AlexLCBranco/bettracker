// BT-211: when the open bets settle, as one line over the Open tab: "0 settling today · 4 on Fri 25 Dec".

import { formatDayHeader } from './dates';
import { chainDutchIds, rowBets, rowKey, type BetRow } from './dutch';
import { isLadder } from './rollover';
import type { DayGroup } from './table';
import type { Bet } from './types';

export interface SettlePart {
  text: string;
  /** The day a click on it goes to; null when it has none. */
  day: string | null;
}

/**
 * The line's parts, from the Open tab's days (`tabDays(bets, 'open', today)`: each row under the day of its earliest bet
 * still to play, no banked shot waiting for a bet). Counted as countBets does: a dutch and the shots its splits started
 * are one, on the first of their days. Ladders are the Ladders page's own (owner, 2026-12-24): never counted, never named.
 * Empty when nothing is counted.
 */
export function settleParts(days: DayGroup[], bets: Bet[], today: string): SettlePart[] {
  const inChain = chainDutchIds(bets);
  const betOf = (r: BetRow) => {
    const from = r.kind === 'rollover' ? r.bets.find((b) => b.dutchId && !inChain.has(b.dutchId)) : undefined;
    return from ? `dutch:${from.dutchId}` : rowKey(r);
  };
  const seen = new Set<string>();
  const perDay: { date: string; n: number }[] = [];
  for (const d of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    let n = 0;
    for (const r of d.rows) {
      if (isLadder(rowBets(r)) || seen.has(betOf(r))) continue;
      seen.add(betOf(r));
      n++;
    }
    if (n) perDay.push({ date: d.date, n });
  }
  if (!perDay.length) return [];
  const sum = (of: typeof perDay) => of.reduce((t, d) => t + d.n, 0);
  const before = perDay.filter((d) => d.date < today);
  const now = perDay.find((d) => d.date === today);
  const [next, ...later] = perDay.filter((d) => d.date > today);
  return [
    ...(before[0] ? [{ text: `${sum(before)} to settle from before`, day: before[0].date }] : []),
    { text: `${now?.n ?? 0} settling today`, day: now ? today : null },
    ...(next ? [{ text: `${next.n} on ${formatDayHeader(next.date, today).replace(',', '')}`, day: next.date }] : []),
    ...(later[0] ? [{ text: `${sum(later)} later`, day: later[0].date }] : []),
  ];
}
