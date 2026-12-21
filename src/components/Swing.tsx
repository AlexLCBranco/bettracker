'use client';

// BT-97: the "Show total swing" switch's figures: under a row's +/- and beside a day's or the period's net.

import { createContext, Fragment, useContext } from 'react';
import { formatMoney } from '@/lib/money';
import { swingOf, swingTotals, unmarkedText } from '@/lib/swing';
import type { Bet } from '@/lib/types';

/** On while the Bets page's "Show total swing" switch is on (off by default, not remembered). */
export const SwingContext = createContext(false);
export const useSwing = () => useContext(SwingContext);

const tone = (n: number) => (n > 0 ? 'text-emerald-400/80' : n < 0 ? 'text-red-400/80' : 'text-zinc-400');
const TITLE = 'Swing: the full distance between winning and losing (profit if it wins + stake if it loses)';

/** Under a row's +/-: the swing of its bets (a dutch or rollover: summed), "–" void, "?" a cash-out not marked. */
/** `twin`: the other half of a split shot, drawn in the same row (BT-149). */
export function SwingLine({ bets, twin }: { bets: Bet[]; twin?: Bet[] }) {
  const on = useSwing();
  if (!on) return null;
  const same = !!twin && JSON.stringify(swingTotals(twin)) === JSON.stringify(swingTotals(bets));
  if (twin && !same)
    return (
      <>
        <SwingLine bets={bets} />
        <SwingLine bets={twin} />
      </>
    );
  const each = bets.map(swingOf);
  if (each.some((s) => s === null)) return null;
  const { totals, unmarked } = swingTotals(bets);
  const text =
    totals.length === 0 ? (
      <span className="text-zinc-500" title={unmarked ? `${TITLE}. ${unmarkedText(unmarked)}: mark W or L` : `${TITLE}. Void: no swing`}>
        {unmarked ? '?' : '–'}
      </span>
    ) : (
      totals.map((t) => (
        <span key={t.money} className={tone(t.total)} title={unmarked ? `${TITLE}. ${unmarkedText(unmarked)}, left out` : TITLE}>
          {formatMoney(t.total, t.money, true)}
          {unmarked > 0 && ' ?'}
        </span>
      ))
    );
  return (
    <div className="text-[11px] font-normal" data-testid="swing">
      <span className="text-zinc-500">swing </span>
      {text}
      {same && ' ×2'}
    </div>
  );
}

/** Beside a net: "swing +R$ 1.890,00 · 2 cash-outs not marked". */
export function SwingTotal({ bets, testId, className = '' }: { bets: Bet[]; testId: string; className?: string }) {
  const on = useSwing();
  if (!on) return null;
  const { totals, unmarked } = swingTotals(bets);
  return (
    <span className={`tabular-nums ${className}`} data-testid={testId} title={TITLE}>
      <span className="text-zinc-500">swing </span>
      {totals.length === 0 && <span className="text-zinc-500">–</span>}
      {totals.map((t, i) => (
        <Fragment key={t.money}>
          {i > 0 && ' · '}
          <span className={`font-semibold ${tone(t.total)}`} data-testid={`${testId}-${t.money}`}>
            {formatMoney(t.total, t.money, true)}
          </span>
        </Fragment>
      ))}
      {unmarked > 0 && <span className="text-zinc-500" data-testid={`${testId}-unmarked`}> · {unmarkedText(unmarked)}</span>}
    </span>
  );
}
