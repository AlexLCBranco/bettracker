'use client';

// BT-312: a hypothetical mission's bets, on its card: they are in no log (src/lib/missionLog.ts), so this list is where they
// are seen, settled, edited and deleted. One that breaks a condition is listed too, with why it does not count.

import { useMemo, useState } from 'react';
import { formatDate } from '@/lib/dates';
import { betLabel } from '@/lib/dutch';
import { duplicateForm } from '@/lib/form';
import { canGoApart, withDutch } from '@/lib/missionLog';
import { notCounting, type Mission, type MissionProgress } from '@/lib/missions';
import { formatMoney, formatOdds, ownProfit, profitMoney } from '@/lib/money';
import { RESULT_LABEL, type Bet } from '@/lib/types';
import { useApp } from './AppProvider';
import { CashoutBox, QUICK_RESULTS, settleItems } from './BetTable';
import { MissionBetRow } from './MissionBetRow';
import { MONEY_TEXT } from './moneyStyle';
import { RowMenu, type MenuItem } from './RowMenu';
import { useSettle } from './useSettle';
import { useTwice } from './useTwice';

const nothing = () => {};
const nameOf = (b: Bet) => b.betText || betLabel(b) || 'bet';

export function HypoMissionBets({ mission: m, counting }: { mission: Mission; counting: MissionProgress<Bet>['bets'] }) {
  const { bets: log, allBets, startedLadders, update, remove, undoGroup, saveMission, openEdit, openNew, notify } = useApp();
  const settle = useSettle({ settled: nothing, restored: nothing });
  const twice = useTwice();
  const [pick, setPick] = useState('');
  // the bet asked about: out of the log, or counted here and kept there
  const [asked, setAsked] = useState<Bet | null>(null);
  const others = useMemo(() => notCounting(m, allBets), [m, allBets]);
  const candidates = useMemo(() => {
    const here = new Set([...counting, ...others.map((x) => x.bet)].map((b) => b.id));
    return log.filter((b) => !here.has(b.id) && canGoApart(b, log, startedLadders)).slice(0, 150);
  }, [log, counting, others, startedLadders]);

  const saveAdded = (added: string[]) => saveMission({ added }, m.id).catch((e: Error) => notify(e.message, 'error'));
  const patchAll = (label: string, bets: Bet[], patch: Parameters<typeof update>[1]) =>
    undoGroup(label, undefined, () => Promise.all(bets.map((b) => update(b.id, patch, {}).catch(() => undefined)))).then(() => notify(label));
  const takeOut = (b: Bet) => {
    setAsked(null);
    setPick('');
    void patchAll(`Out of the bet log: ${nameOf(b).slice(0, 60)}`, withDutch(b, allBets), { source: { kind: 'mission', mission: m.id }, bankOnWin: false });
  };
  const keepIn = (b: Bet) => {
    setAsked(null);
    setPick('');
    void saveAdded([...new Set([...m.added, ...withDutch(b, allBets).map((x) => x.id)])]);
  };
  const notForThis = (b: Bet) => {
    const group = withDutch(b, allBets);
    const ids = new Set(group.map((x) => x.id));
    if (m.added.some((id) => ids.has(id))) void saveAdded(m.added.filter((id) => !ids.has(id)));
    const made = group.filter((x) => x.source?.kind === 'mission' && x.source.mission === m.id);
    if (made.length) void patchAll(`Back in the bet log: ${nameOf(b).slice(0, 60)}`, made, { source: null });
  };
  const menu = (b: Bet): MenuItem[] => {
    const group = withDutch(b, allBets);
    return [
      ...settleItems(b, settle, group),
      { label: 'Edit', icon: '✎', onClick: () => openEdit(b) },
      ...(b.dutchId ? [] : [{ label: 'Duplicate', icon: '⧉', onClick: () => openNew(duplicateForm(b), undefined, undefined, { source: { kind: 'mission', mission: m.id } }) }]),
      { label: group.length > 1 ? 'Dutch not for this mission' : 'Not for this mission', icon: '⤓', onClick: () => notForThis(b) },
      {
        label: group.length > 1 ? 'Delete dutch' : 'Delete',
        icon: '🗑',
        danger: true,
        onClick: () => void twice.remove('Delete', group, (bs) => (bs.length > 1 ? undoGroup(`Deleted a dutch (${bs.length} bets)`, undefined, () => Promise.all(bs.map((x) => remove(x.id)))) : remove(bs[0]!.id))),
      },
    ];
  };

  const row = (b: Bet, why: string[]) => (
    <MissionBetRow
      key={b.id}
      bet={b}
      menu
      testId={why.length ? 'mission-bet-broken' : 'mission-bet'}
      name={
        <>
          <span className="text-zinc-500">{formatDate(b.placedDate).slice(0, 5)} · </span>
          {nameOf(b)}
          {m.added.includes(b.id) && <span className="ml-1 text-zinc-500">(in the bet log too)</span>}
        </>
      }
      under={why.length > 0 && <span className="block text-amber-300">Does not count: {why.join(', ')}</span>}
      right={
        <span className="flex shrink-0 items-center gap-2 tabular-nums">
          <span className="text-zinc-400">{formatOdds(b.odds)}</span>
          <span className={MONEY_TEXT[b.money]}>{formatMoney(b.stake, b.money)}</span>
          {settle.cashoutFor === b.id ? (
            <CashoutBox bet={b} onDone={(amount) => settle.settleBet(b, 'cash-out', amount, withDutch(b, allBets))} onClose={settle.cancelCashout} />
          ) : b.result === 'pending' ? (
            <span className="flex">
              {QUICK_RESULTS.map(({ r, key, cls }) => (
                <button key={r} className={`rounded px-1.5 font-semibold ${cls}`} title={RESULT_LABEL[r]} aria-label={`${RESULT_LABEL[r]}: ${nameOf(b)}`} onClick={() => settle.settleBet(b, r, null, withDutch(b, allBets))}>
                  {key}
                </button>
              ))}
            </span>
          ) : (
            <span className={b.result === 'won' ? 'text-emerald-300' : b.result === 'lost' ? 'text-red-300' : 'text-zinc-400'} data-testid="mission-bet-result">
              {RESULT_LABEL[b.result]} {formatMoney(ownProfit(b), profitMoney(b.money), true)}
            </span>
          )}
          <RowMenu label="More bet actions" items={menu(b)} />
        </span>
      }
    />
  );

  return (
    <div className="space-y-2 border-t border-zinc-800 pt-2 text-xs" data-testid="mission-bets">
      {counting.length + others.length === 0 && <p className="text-zinc-500">No bet made for it yet: &quot;Add logged bets…&quot;, &quot;Build&quot;, or &quot;For mission…&quot; in the bet or dutch window.</p>}
      <ul className="space-y-0.5">
        {counting.map((b) => row(b, []))}
        {others.map((x) => row(x.bet, x.why))}
      </ul>
      {asked ? (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Take it out of the bet log?" data-testid="mission-ask-log">
          <span className="min-w-0 text-zinc-200 [overflow-wrap:anywhere]">
            Take it out of the bet log? <span className="text-zinc-500">{nameOf(asked)}</span>
          </span>
          <button className="btn py-1 text-xs" title="It is on this card only, and in no total" onClick={() => takeOut(asked)}>
            Yes
          </button>
          <button className="btn py-1 text-xs" title="It counts here and stays in the bet log and its totals" onClick={() => keepIn(asked)}>
            No, keep it there too
          </button>
          <button className="text-zinc-400 hover:text-white" onClick={() => setAsked(null)}>
            Cancel
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <select className="field min-w-0 flex-1 py-1 text-xs" value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Bet to add by hand">
            <option value="">Add an H$ bet by hand…</option>
            {candidates.map((b) => (
              <option key={b.id} value={b.id}>
                {`${formatDate(b.placedDate).slice(0, 5)} · ${nameOf(b).slice(0, 70)} · ${b.book} · ${formatMoney(b.stake, b.money)}`}
              </option>
            ))}
          </select>
          <button className="btn py-1 text-xs" disabled={!pick} onClick={() => setAsked(candidates.find((b) => b.id === pick) ?? null)}>
            Add
          </button>
        </div>
      )}
    </div>
  );
}
