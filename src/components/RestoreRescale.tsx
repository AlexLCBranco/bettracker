'use client';

// One-time repair (2026-11-28): the Bets page offers back the hypothetical bets a "Rescale bets" click cut to a third.
// Gone once they are restored (or once every one of them has been edited since).
import { useMemo, useState } from 'react';
import { formatDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { planRestore } from '@/lib/repairRescale';
import { useApp } from './AppProvider';

export function RestoreRescale() {
  const { bets, loaded, restoreRescale, notify } = useApp();
  const plan = useMemo(() => (loaded ? planRestore(bets) : []), [bets, loaded]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!plan.length) return null;
  const byId = new Map(bets.map((b) => [b.id, b]));
  const name = (id: string) => {
    const b = byId.get(id);
    return b ? b.betText || b.legs.map((l) => l.selection).join(' + ') || b.book : id;
  };
  const amount = (n: number | null) => (n == null ? '' : formatMoney(n, 'hypothetical'));
  const go = async () => {
    setBusy(true);
    const n = await restoreRescale().catch((e: Error) => {
      notify(e.message, 'error');
      return null;
    });
    setBusy(false);
    if (n != null) notify(n === plan.length ? `${n} hypothetical bets restored` : `${n} of ${plan.length} bets restored: the others were edited since`, n === plan.length ? 'ok' : 'error');
  };
  return (
    <section className="rounded-md border border-amber-700 bg-amber-950/40 px-4 py-3 text-sm text-amber-100" role="alertdialog" aria-label="Restore rescaled bets" data-testid="restore-rescale">
      <div className="flex flex-wrap items-center gap-3">
        <p className="mr-auto">
          {plan.length} hypothetical {plan.length === 1 ? 'bet was' : 'bets were'} cut to about a third by &quot;Rescale bets&quot; on 28/11. Put back the amounts they had?
        </p>
        <button className="btn text-xs" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {open ? 'Hide changes' : 'Show changes'}
        </button>
        <button className="btn btn-primary text-xs" disabled={busy} onClick={() => void go()}>
          Restore {plan.length} {plan.length === 1 ? 'bet' : 'bets'}
        </button>
      </div>
      {open && (
        <table className="mt-3 w-full text-xs tabular-nums" data-testid="restore-rescale-table">
          <thead className="text-amber-300/70">
            <tr>
              <th className="py-0.5 text-left font-normal">Date</th>
              <th className="text-left font-normal">Bet</th>
              <th className="text-right font-normal">Stake now → restored</th>
              <th className="text-right font-normal">Cash-out now → restored</th>
            </tr>
          </thead>
          <tbody>
            {plan.map((it) => (
              <tr key={it.id} className="border-t border-amber-900/50">
                <td className="py-0.5">{byId.get(it.id) ? formatDate(byId.get(it.id)!.placedDate) : ''}</td>
                <td className="max-w-[28rem] truncate">{name(it.id)}</td>
                <td className="text-right">
                  {amount(it.now.stake)} → <span className="font-semibold">{amount(it.restored.stake)}</span>
                </td>
                <td className="text-right">{it.now.cashout == null ? '' : `${amount(it.now.cashout)} → ${amount(it.restored.cashout)}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
