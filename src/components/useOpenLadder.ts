'use client';

// BT-137: opens a ladder in the Bets log, selected. The one place that knows where a ladder is opened.

import { useRouter } from 'next/navigation';
import { todayISO } from '@/lib/dates';
import { filterBets, NO_FILTERS } from '@/lib/filters';
import { periodRange } from '@/lib/period';
import { byMoney } from '@/lib/scope';
import { useApp } from './AppProvider';
import { useMoneyScope } from './Money';
import { usePeriod } from './Period';

export function useOpenLadder() {
  const { bets } = useApp();
  const router = useRouter();
  const [scope, setScope] = useMoneyScope();
  const [period, setPeriod] = usePeriod();
  return (rolloverId: string) => {
    const chain = bets.filter((b) => b.rolloverId === rolloverId);
    // the remembered money and period switches may leave it out of the log: they widen, only then
    if (!byMoney(chain, scope).length) setScope('both');
    if (!filterBets(chain, { ...NO_FILTERS, ...periodRange(period, todayISO()) }).length) setPeriod('all');
    router.push(`/?sel=${encodeURIComponent(`rollover:${rolloverId}`)}`);
  };
}
