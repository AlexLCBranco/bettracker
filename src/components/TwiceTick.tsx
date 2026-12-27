'use client';

// BT-212: the "×2: log it twice" tick beside a no brainer's mark, and the line saying what is staked.
import { formatMoney } from '@/lib/money';
import { twiceText } from '@/lib/twice';
import type { Money } from '@/lib/types';
import { formatUnits } from '@/lib/units';
import { useApp } from './AppProvider';

export function TwiceTick({ on, onChange, compact }: { on: boolean; onChange(on: boolean): void; compact?: boolean }) {
  return (
    <label className={`flex w-fit shrink-0 items-center gap-1.5 text-amber-200 ${compact ? 'text-xs' : 'text-sm'}`} title="A no brainer is two shots: saving makes two identical bets, each with this stake, and a change to one is made on both while they stay the same">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} aria-label="×2: log it twice" />
      {compact ? '×2' : '×2: log it twice'}
    </label>
  );
}

/** "2 bets of 1u = 2u": in units when this money has a unit size. */
export function TwiceLine({ stake, money, what }: { stake: number | null; money: Money; what?: 'bets' | 'dutches' }) {
  const { units } = useApp();
  if (!stake || !(stake > 0)) return null;
  const size = units.unitSizes[money];
  return (
    <span className="block text-xs tabular-nums text-amber-200" data-testid="twice-line">
      {twiceText(stake, (n) => (size ? formatUnits(n / size) : formatMoney(n, money)), what)}
    </span>
  );
}
