'use client';

// BT-216: the box under UNDENIABLE BULLSHIT: a tick per reason, several allowed, and one line for another one.

import { useState } from 'react';
import { cleanReasons, isBullshitLabel, reasonChoices, reasonKey } from '@/lib/labelReasons';
import { useApp } from './AppProvider';

/** Nothing for any other label. What is being typed is in `value` already, so a save never loses it. */
export function ReasonsBox({ label, value, onChange, name = 'Reasons', focusFirst = false }: { label: string; value: string[]; onChange(v: string[]): void; name?: string; focusFirst?: boolean }) {
  const { bets, dutchNotes } = useApp();
  const [typing, setTyping] = useState('');
  // unticked here, a reason he typed stays in view
  const [seen, setSeen] = useState(value);
  if (!isBullshitLabel(label)) return null;
  const key = reasonKey(typing);
  const ticked = value.filter((r) => reasonKey(r) !== key);
  const choices = reasonChoices(bets, dutchNotes, [...seen, ...ticked]);
  const on = (r: string) => value.some((x) => reasonKey(x) === reasonKey(r));
  const keep = () => {
    if (!key) return;
    setSeen(cleanReasons([...seen, typing]));
    setTyping('');
  };
  return (
    <fieldset className="flex w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded border border-red-500/30 bg-red-500/5 px-2 py-1 text-xs" aria-label={name} data-testid="label-reasons">
      {choices.map((r, i) => (
        <label key={reasonKey(r)} className="flex cursor-pointer items-center gap-1 text-zinc-300">
          <input
            type="checkbox"
            autoFocus={focusFirst && i === 0}
            checked={on(r)}
            onChange={() => {
              setSeen(cleanReasons([...seen, r]));
              onChange(on(r) ? value.filter((x) => reasonKey(x) !== reasonKey(r)) : cleanReasons([...value, r]));
            }}
          />
          {r}
        </label>
      ))}
      <input
        className="field w-44 py-0.5 text-xs"
        value={typing}
        maxLength={80}
        placeholder="another reason"
        aria-label="Another reason"
        onChange={(e) => {
          setTyping(e.target.value);
          onChange(cleanReasons([...ticked, e.target.value]));
        }}
        onBlur={keep}
        onKeyDown={(e) => {
          // Enter makes it a tick; on an empty line it saves, as in any box
          if (e.key !== 'Enter' || e.ctrlKey || e.metaKey || !key) return;
          e.preventDefault();
          e.stopPropagation();
          keep();
        }}
      />
    </fieldset>
  );
}
