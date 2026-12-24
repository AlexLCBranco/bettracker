'use client';

// BT-188: the box a ladder's goal is typed in, the same everywhere: an amount or units, each shown as the other.

import { formatMoney, MONEY_SYMBOL, profitMoney } from '@/lib/money';
import { goalHint, readGoal } from '@/lib/ladderGoal';
import type { Money } from '@/lib/types';
import { useApp } from './AppProvider';

/** `money`: the ladder's. */
export function GoalBox({ value, onChange, money, className = 'field', autoFocus }: { value: string; onChange(v: string): void; money: Money; className?: string; autoFocus?: boolean }) {
  const { units } = useApp();
  const read = readGoal(value, money, units.unitSizes);
  const hint = goalHint(value, money, units.unitSizes, formatMoney);
  return (
    <span className="relative inline-flex w-44 flex-col">
      <input autoFocus={autoFocus} className={`${className} w-full ${read.ok ? '' : 'border-red-500'}`} inputMode="decimal" placeholder={`${MONEY_SYMBOL[profitMoney(money)]} amount or "20u"`} title={read.ok ? 'An amount, or units: "20u". Empty: no goal' : read.error} value={value} onChange={(e) => onChange(e.target.value)} aria-label="Goal amount" aria-invalid={!read.ok || undefined} />
      {hint && (
        <span className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 whitespace-nowrap rounded bg-zinc-900 px-1 text-[11px] tabular-nums text-sky-300" data-testid="goal-hint">
          {hint}
        </span>
      )}
    </span>
  );
}
