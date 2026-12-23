'use client';

// BT-97: the "Show total swing" switch's figures: under a row's +/- and beside a day's or the period's net.

import { createContext, Fragment, useContext } from 'react';
import { formatMoney } from '@/lib/money';
import { swingOf, swingTotals, unmarkedText } from '@/lib/swing';
import type { Bet } from '@/lib/types';

/** On for what is under it: the period's figure, or one day of the table (its own switch, or the page's "Show total swing"). */
export const SwingContext = createContext(false);
export const useSwing = () => useContext(SwingContext);

/** BT-175: which days show their swing: `all` is the page's "Show total swing", over the days' own switches. */
export interface SwingControl {
  all: boolean;
  days: ReadonlySet<string>;
  toggle(date: string): void;
}

/** BT-175: a day's own switch, at the end of its header. While the page's is on it reads as on and waits. */
export function SwingSwitch({ date, control }: { date: string; control: SwingControl }) {
  const on = control.all || control.days.has(date);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={control.all}
      className={`ml-2 rounded px-1 text-[10px] font-semibold leading-4 ${on ? 'bg-sky-500/25 text-sky-100' : 'text-zinc-500 hover:bg-zinc-800 hover:text-white'}`}
      title={control.all ? 'On for every day: "Show total swing" above is on' : `${on ? 'Hide' : 'Show'} this day's swing: profit if it wins + stake if it loses`}
      onClick={(e) => {
        e.stopPropagation();
        control.toggle(date);
      }}
      data-testid="day-swing-switch"
    >
      Swing
    </button>
  );
}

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
