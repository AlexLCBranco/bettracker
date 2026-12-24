'use client';

// BT-137: the one place that knows where a ladder is opened (BT-139: on the Ladders page), and a row of the Bets log.

import { usePathname, useRouter } from 'next/navigation';
import { todayISO } from '@/lib/dates';
import { filterBets, NO_FILTERS } from '@/lib/filters';
import { periodRange } from '@/lib/period';
import { views } from '@/lib/viewHistory';
import { ladderItems } from '@/lib/ladderLog';
import { MONEY_SYMBOL } from '@/lib/money';
import { byMoney, MONEY_SCOPE_LABEL } from '@/lib/scope';
import type { Bet } from '@/lib/types';
import { useApp } from './AppProvider';
import { useMoneyScope } from './Money';
import { usePeriod } from './Period';

/** BT-138: tells a Bets page already open which row to select (its address may be the same as before). `detail`: the row's key. */
export const SELECT_ROW = 'bettracker:select-row';

/** The bets of a row of the Bets log ("rollover:…", "dutch:…", "bet:…"). */
export const betsOfKey = (key: string, bets: Bet[]) => {
  const [kind, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
  return bets.filter((b) => (kind === 'dutch' ? b.dutchId : kind === 'rollover' ? b.rolloverId : b.id) === id);
};

/** The remembered money and period switches may leave these bets out of the log: they widen, only then. */
export function useWiden() {
  const [scope, setScope] = useMoneyScope();
  const [period, setPeriod] = usePeriod();
  return (rows: Bet[]) => {
    if (!byMoney(rows, scope).length) setScope('both', 'quiet');
    if (!filterBets(rows, { ...NO_FILTERS, ...periodRange(period, todayISO()) }).length) setPeriod('all', 'quiet');
  };
}

/** Opens a row of the Bets log, selected, from any page or from the log itself. */
export function useOpenRow() {
  const router = useRouter();
  const path = usePathname();
  const widen = useWiden();
  return (key: string, rows: Bet[]) => {
    widen(rows);
    const href = `/?sel=${encodeURIComponent(key)}`;
    // BT-163: inside the log the step is made at once, so the row is selected on the new one and Back shows the old view
    if (path === '/') views.go(href);
    else router.push(href);
    window.dispatchEvent(new CustomEvent(SELECT_ROW, { detail: key }));
  };
}

/** BT-186: the Betting Tool with this ladder's money as the total stake: the dutch goes on it (src/lib/ladderDutch.ts). */
export const dutchLadderPath = (id: string) => `/betting-tool?rollover=${encodeURIComponent(id)}`;

/** Opens a ladder on the Ladders page, selected. */
export function useOpenLadder() {
  const { bets, waitingLadders } = useApp();
  const router = useRouter();
  const [scope, setScope] = useMoneyScope();
  return (rolloverId: string) => {
    // the remembered money switch may leave it out: it widens, only then (one with no bet yet is always shown)
    if (!waitingLadders.some((s) => s.id === rolloverId) && !ladderItems(bets, scope).some((x) => x.id === rolloverId)) setScope('both', 'quiet');
    router.push(`/ladders?sel=${encodeURIComponent(`rollover:${rolloverId}`)}`);
  };
}

/** After a bet is saved: when it started a ladder the money filter hides, says so with a button that shows it (true: said). `first`: what else the notice says, before that. */
export function useHiddenLadder() {
  const { notifyAction } = useApp();
  const [scope, setScope] = useMoneyScope();
  const open = useOpenLadder();
  return (b: Bet, first?: string): boolean => {
    if (!b.ladder || !b.rolloverId || byMoney([b], scope).length) return false;
    const id = b.rolloverId;
    notifyAction(`${first ? `${first}. ` : ''}Ladder started in ${MONEY_SYMBOL[b.money]}. The money filter (${MONEY_SCOPE_LABEL[scope]}) hides it.`, { label: 'Show it', run: () => (setScope('both', 'quiet'), open(id)) });
    return true;
  };
}
