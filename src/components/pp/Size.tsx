'use client';

// BT-133: a PP batch's size: the choice (New batch form, Edit), its label by the batch's name, and its amount in words.

import { MONEY_TEXT } from '@/components/moneyStyle';
import { formatMoney } from '@/lib/money';
import type { PPBatch } from '@/lib/pp';
import { isAverage, PP_SIZES, sizeLabel, sizeOf, type PPSize, type Sized } from '@/lib/ppSize';

const SIZE_TITLE = {
  lowest: "The lowest bet the book takes: the longest PP gets it, shorter ones more, and a cost ceiling never lowers it",
  average: 'The average PP gets this amount: longer PPs less, shorter ones more, so every PP pays about the same',
  typed: 'You type the minimum: the longest PP gets it, shorter ones more, so every PP pays about the same',
};
export const sizeTitle = (size: PPSize) => (size === 'micro' ? SIZE_TITLE.lowest : isAverage(size) ? SIZE_TITLE.average : SIZE_TITLE.typed);

export function SizeSelect({ value, onChange }: { value: PPSize; onChange(s: PPSize): void }) {
  return (
    <select className="field" value={value} onChange={(e) => onChange(e.target.value as PPSize)} aria-label="Size" title={sizeTitle(value)}>
      {PP_SIZES.map((x) => (
        <option key={x.id} value={x.id}>
          {x.name}
        </option>
      ))}
    </select>
  );
}

/** "Micro", "Small", ... by the batch's name; nothing for Custom. */
export function SizeTag({ batch }: { batch: Sized }) {
  const label = sizeLabel(batch);
  return label ? (
    <span className="whitespace-nowrap rounded bg-zinc-800 px-1.5 py-0.5 text-[11px] font-medium leading-none text-zinc-300" title={sizeTitle(sizeOf(batch))} data-testid="batch-size">
      {label}
    </span>
  ) : null;
}

/** "min 0,50 per PP" or "avg 1,00 per PP". */
export function StakePer({ batch }: { batch: Pick<PPBatch, 'stake' | 'size' | 'money'> }) {
  return (
    <span data-testid="stake-per-pp">
      {isAverage(sizeOf(batch)) ? 'avg' : 'min'} <span className={MONEY_TEXT[batch.money]}>{formatMoney(batch.stake, batch.money)}</span> per PP
    </span>
  );
}
