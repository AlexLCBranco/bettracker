'use client';

// BT-104: set a bet's (or a leg's) overtime mark: one click on "OT", then one of the marks that fit the result.

import { useState } from 'react';
import { OVERTIME_HINT, OVERTIME_LABEL, overtimeChoices, type OvertimeMark } from '@/lib/overtime';
import type { Result } from '@/lib/types';

const ON: Record<OvertimeMark, string> = {
  won: 'border-emerald-600 text-emerald-300',
  lost: 'border-red-600 text-red-300',
  decided: 'border-zinc-500 text-zinc-300',
};

export function OvertimePicker({ value, result, onChange, name = '' }: { value: OvertimeMark | null; result: Result; onChange(m: OvertimeMark | null): void; name?: string }) {
  const [open, setOpen] = useState(false);
  const choices = overtimeChoices(result);
  const btn = 'rounded border px-1.5 py-0.5 text-[11px] whitespace-nowrap';
  const of = name ? ` (${name})` : '';
  if (!open)
    return (
      <button
        type="button"
        className={`${btn} ${value ? ON[value] : 'border-zinc-700 text-zinc-400 hover:text-white'}`}
        title={value ? `${OVERTIME_HINT[value]}: click to change` : 'The game went to overtime: mark what it did to this bet'}
        aria-label={`Overtime${of}`}
        aria-expanded={false}
        onClick={() => setOpen(true)}
        data-testid="ot-button"
      >
        {value ? OVERTIME_LABEL[value] : 'OT'}
      </button>
    );
  const pick = (m: OvertimeMark | null) => {
    onChange(m);
    setOpen(false);
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-1" role="group" aria-label={`Overtime${of}`} data-testid="ot-choices">
      {choices.map((m) => (
        <button key={m} type="button" className={`${btn} ${value === m ? ON[m] : 'border-zinc-700 text-zinc-300 hover:text-white'}`} title={OVERTIME_HINT[m]} aria-pressed={value === m} onClick={() => pick(m)}>
          {OVERTIME_LABEL[m]}
        </button>
      ))}
      <button type="button" className={`${btn} border-zinc-800 text-zinc-500 hover:text-white`} title="No overtime mark" onClick={() => pick(null)}>
        No OT
      </button>
    </span>
  );
}
