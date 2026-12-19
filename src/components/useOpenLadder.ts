'use client';

// BT-137: opens a ladder in the Bets log, selected. The one place that knows where a ladder is opened.

import { useRouter } from 'next/navigation';
import { todayISO } from '@/lib/dates';
import { filterBets, NO_FILTERS } from '@/lib/filters';
import { periodRange } from '@/lib/period';
import { byMoney } from '@/lib/scope';
import type { Bet } from '@/lib/types';
import { useApp } from './AppProvider';
import { useMoneyScope } from './Money';
import { usePeriod } from './Period';

/** BT-138: tells a Bets page already open which row to select (its address may be the same as before). `detail`: the row's key. */
export const SELECT_ROW = 'bettracker:select-row';

/** Opens a row of the Bets log ("rollover:…", "dutch:…"), selected, from any page or from the log itself. */
export function useOpenRow() {
  const router = useRouter();
  const [scope, setScope] = useMoneyScope();
  const [period, setPeriod] = usePeriod();
  return (key: string, rows: Bet[]) => {
    // the remembered money and period switches may leave it out of the log: they widen, only then
    if (!byMoney(rows, scope).length) setScope('both');
    if (!filterBets(rows, { ...NO_FILTERS, ...periodRange(period, todayISO()) }).length) setPeriod('all');
    router.push(`/?sel=${encodeURIComponent(key)}`);
    window.dispatchEvent(new CustomEvent(SELECT_ROW, { detail: key }));
  };
}

export function useOpenLadder() {
  const { bets } = useApp();
  const open = useOpenRow();
  return (rolloverId: string) => open(`rollover:${rolloverId}`, bets.filter((b) => b.rolloverId === rolloverId));
}
