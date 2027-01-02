'use client';

// BT-380: "Put on a banked win…" in the menu of a pending bet or dutch: the banked wins, and the bet becomes the next bet of the one picked. The rules are src/lib/putOnBank.ts.
import { useEffect, useMemo } from 'react';
import { bankChoices } from '@/lib/bankInto';
import { betLabel, dutchSummary } from '@/lib/dutch';
import { formatMoney } from '@/lib/money';
import { bankPlace, offersBank, onBank, whyNotOnBank, type BankPlace } from '@/lib/putOnBank';
import { bankedItems } from '@/lib/rollover';
import { dutchName } from '@/lib/dutchName';
import type { Bet } from '@/lib/types';
import { tidyText } from '@/lib/tidy';
import { twinRow } from '@/lib/twice';
import { formatUnits } from '@/lib/units';
import { useApp } from './AppProvider';
import { BankList } from './BankList';
import type { MenuItem } from './RowMenu';
import { useTwice } from './useTwice';

export function useBankItem(): (bets: Bet[]) => MenuItem[] {
  const { bets: all, askBank, notify } = useApp();
  const twice = useTwice();
  const open = async (bets: Bet[]) => {
    const why = whyNotOnBank(bets);
    if (why) return notify(why, 'error');
    const waiting = bankedItems(all).length;
    if (!waiting) return notify('No banked win is waiting for its next bet', 'error');
    const to = await twice.ask('Put on a banked win', bets);
    if (!to) return;
    if (to.twins && waiting < 2) return notify('Only one banked win is waiting, and it takes one of the two copies: choose “Only one”', 'error');
    askBank({ bets: bets.map((b) => b.id), twins: to.twins?.map((b) => b.id) ?? null });
  };
  return (bets) => (offersBank(bets) ? [{ label: 'Put on a banked win…', icon: '⤴', onClick: () => void open(bets) }] : []);
}

export function PutOnBankWindow() {
  const { bankAsk, bets } = useApp();
  const pick = (ids: string[]) => ids.flatMap((id) => bets.find((b) => b.id === id) ?? []);
  return bankAsk ? <Window key={bankAsk.bets.join()} bets={pick(bankAsk.bets)} twins={bankAsk.twins && pick(bankAsk.twins)} /> : null;
}

const staked = (bets: Bet[]) => {
  const total = Math.round(bets.reduce((s, b) => s + b.stake, 0) * 100) / 100;
  const unit = bets[0]!.unitSize;
  return unit ? formatUnits(total / unit) : formatMoney(total, bets[0]!.money);
};

function Window({ bets, twins }: { bets: Bet[]; twins: Bet[] | null }) {
  const { bets: all, units, names, dutchNotes, askBank, notify, undoGroup, update } = useApp();
  const twice = useTwice();
  const close = () => askBank(null);
  // the bet can be gone by now (an undo): nothing to put anywhere
  const first = bets[0];
  const dutch = bets.length > 1;
  const odds = !first ? 1 : dutch ? dutchSummary(bets).combinedOdds : first.odds;
  const choices = useMemo(() => bankChoices(all, odds), [all, odds]);
  const gone = !first || (!!twins && !twins.length);
  useEffect(() => {
    if (gone) askBank(null);
  }, [gone, askBank]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      askBank(null);
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [askBank]);
  if (gone || !first) return null;
  const name = dutch ? dutchName(dutchNotes[first.dutchId!], bets, names) : tidyText(first.betText || betLabel(first), names);
  const put = (ids: string[]) => {
    const copies = twins ? [bets, twins] : [bets];
    const chains = ids.map((id) => all.filter((b) => b.rolloverId === id));
    const places = chains.map((c) => bankPlace(c, all));
    const why = copies.map(whyNotOnBank).find((w) => w) ?? (places.some((p) => !p) ? 'That banked win is not waiting for a bet any more' : null);
    if (why) return notify(why, 'error');
    let plan: ReturnType<typeof onBank>;
    try {
      plan = copies.flatMap((own, i) => onBank(own, places[i] as BankPlace, units.unitSizes));
    } catch (e) {
      return notify((e as Error).message, 'error');
    }
    close();
    const free = staked(copies.flat());
    const said = `Put on ${ids.length > 1 ? 'two banked wins' : 'a banked win'}: ${name}`;
    // both copies on the two copies of one banked win: still the same in everything, so they stay tied
    const together = ids.length > 1 && twinRow(chains[0]!, all, dutchNotes)?.every((b) => b.rolloverId === ids[1]);
    void undoGroup(said, `rollover:${ids[0]}`, async () => {
      const untied = together ? [] : [bets, ...chains].filter((own) => twice.twins(own)).map((own) => twice.apart(own));
      await Promise.all([...untied, ...plan.map((p) => update(p.id, p.patch, {}))]);
      notify(`${said} · ${free} is free again`, 'ok', true);
    }).catch(() => undefined);
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/70 p-4 pt-40" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div role="dialog" aria-modal="true" aria-label="Put on a banked win" className="card w-full max-w-lg space-y-3 p-5 text-sm" data-testid="put-on-bank">
        <p className="text-base font-semibold text-zinc-100">Put on a banked win</p>
        <p className="text-zinc-400 [overflow-wrap:anywhere]">
          {name} · all that is banked becomes its stake, in place of {staked(bets)}.{twins && ' Tick two: one for each copy.'}
        </p>
        <BankList choices={choices} next={odds} take={twins ? 2 : 1} onAdd={put} addTitle={() => `The ${dutch ? 'dutch' : 'bet'} becomes the next bet of ${twins ? 'these rollovers' : 'this rollover'}`} />
        <div className="flex justify-end">
          <button type="button" className="btn" onClick={close}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
