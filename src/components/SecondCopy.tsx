'use client';

// BT-237: "Where does the other copy go?", after a no brainer was saved as the next bet of a rollover. It stays until it is
// answered; closing it saves nothing of the second copy, and says so.
import { useEffect, useRef, useState } from 'react';
import { autoBankable } from '@/lib/autoBank';
import { betLabel } from '@/lib/dutch';
import { defaultStake } from '@/lib/form';
import { formatMoney, formatOdds } from '@/lib/money';
import { asSolo, onShot, secondShots, type SecondCopy } from '@/lib/secondCopy';
import type { BetInput } from '@/lib/types';
import { readStake } from '@/lib/units';
import { useApp } from './AppProvider';
import { MONEY_TEXT } from './moneyStyle';

export function SecondCopyAsk() {
  const { secondCopy } = useApp();
  return secondCopy && <Question ask={secondCopy} />;
}

function Question({ ask }: { ask: SecondCopy }) {
  const { bets, units, create, notify, notifySaved, setSecondCopy } = useApp();
  const { input } = ask;
  const [stake, setStake] = useState(() => defaultStake(input.money, units.unitSizes) || String(input.stake));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const name = input.betText || betLabel(input as Parameters<typeof betLabel>[0]) || 'This bet';
  const shots = secondShots(bets, ask);
  const close = () => {
    if (saving) return;
    setSecondCopy(null);
    notify(`The second copy was not saved: ${name} is on the rollover only`, 'error');
  };
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  useEffect(() => {
    box.current?.focus();
    const on = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      closeRef.current();
    };
    window.addEventListener('keydown', on, true);
    return () => window.removeEventListener('keydown', on, true);
  }, []);
  const save = async (bet: BetInput, said?: string) => {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const made = await create(bet, bet.rolloverId ? { key: `rollover:${bet.rolloverId}` } : {});
      setSecondCopy(null);
      if (said) notify(said);
      else notifySaved([made]);
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };
  const solo = () => {
    const v = readStake(stake, input.money, units.unitSizes);
    if (!v?.ok || !(v.amount > 0)) return setError(v && !v.ok ? v.error : 'Type the stake of the solo');
    void save(asSolo(ask, v.amount, v.money));
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/70 p-4 pt-32">
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Where does the other copy go?" className="card w-full max-w-lg space-y-4 p-5 focus:outline-none" data-testid="second-copy">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-zinc-100">Where does the other copy go?</h2>
          <p className="text-sm text-zinc-400 [overflow-wrap:anywhere]">
            {name} @ {formatOdds(input.odds, 2)} is a no brainer, so it is two bets. One is on the rollover now.
          </p>
        </div>
        <section className="space-y-1" aria-label="Put it in another rollover">
          <h3 className="text-sm font-semibold text-zinc-200">Put it in another rollover</h3>
          {!shots.length && <p className="text-sm text-zinc-500">No other banked win is waiting for a bet.</p>}
          <ul className="max-h-64 space-y-1 overflow-y-auto">
            {shots.map((c) => (
              <li key={c.item.rolloverId}>
                <button
                  type="button"
                  disabled={saving}
                  className="flex w-full items-baseline gap-2 rounded border border-zinc-800 px-2 py-1.5 text-left text-sm hover:bg-zinc-800"
                  onClick={() => void save(onShot(ask, c), `Second copy added to ${c.label || 'the banked bet'}`)}
                  data-testid="second-shot"
                  data-rollover-id={c.item.rolloverId}
                >
                  <span className="min-w-0 flex-1 text-zinc-200 [overflow-wrap:anywhere]">{c.label || 'Banked bet'}</span>
                  <span className={`shrink-0 font-semibold tabular-nums ${MONEY_TEXT[c.item.money] || 'text-zinc-100'}`}>{formatMoney(c.item.amount, c.item.money)}</span>
                  <span className="shrink-0 tabular-nums text-zinc-400">
                    @ {formatOdds(c.item.odds, 2)} → <b className="text-zinc-100">{formatOdds(c.result.odds, 2)}</b>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section className="flex flex-wrap items-center gap-2 text-sm" aria-label="Keep it as a solo">
          <label className="flex items-center gap-2 text-zinc-300">
            Stake
            <input className="field w-28" inputMode="decimal" value={stake} onChange={(e) => setStake(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), solo())} aria-label="Stake of the solo" />
          </label>
          <button type="button" className="btn btn-primary" disabled={saving} onClick={solo} data-testid="second-solo">
            {autoBankable({ ...input, ladder: null, dutchId: null }) ? 'Keep it as a solo, banked if it wins' : 'Keep it as a solo'}
          </button>
        </section>
        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}
        <button type="button" className="btn" disabled={saving} onClick={close}>
          Do not save the second copy
        </button>
      </div>
    </div>
  );
}
