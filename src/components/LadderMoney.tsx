'use client';

// BT-180: money put into a ladder that is running: the box that takes a typed amount, and the lines in its history that say
// what was added and where it came from. The rules are src/lib/ladderAdds.ts and src/lib/ladderSeed.ts.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { LadderSeed } from '@/lib/ladderSeed';
import { winNames, winNamesApart } from '@/lib/ladderStart';
import { formatMoney, MONEY_SYMBOL } from '@/lib/money';
import { newRolloverId } from '@/lib/rollover';
import type { LadderAdd, Money } from '@/lib/types';
import { readStake } from '@/lib/units';
import { useApp } from './AppProvider';
import { MONEY_TEXT } from './moneyStyle';

/** Where pieces of a ladder's money came from, in words. */
export function useWinNames() {
  const { bets, batches, dutchNotes, names } = useApp();
  return (parts: Pick<LadderAdd, 'source'>[]) => winNames(parts, { bets, batches, notes: dutchNotes, names });
}

/** BT-189: the same for the waiting amounts of one list, told apart when two came from dutches of one name. */
export function useNamesApart() {
  const { bets, batches, dutchNotes, names } = useApp();
  return (lists: Pick<LadderAdd, 'source'>[][]) => winNamesApart(lists, { bets, batches, notes: dutchNotes, names });
}

/** A typed amount for a running ladder; it is out of the bankroll at once, like a new ladder's start. */
export function AddMoneyForm({ ladder, money, onClose }: { ladder: string; money: Money; onClose(): void }) {
  const { changeLadderSeeds, units } = useApp();
  const [text, setText] = useState('');
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => box.current?.focus(), []);
  const read = readStake(text, money, units.unitSizes);
  const error = !read || (read.ok && !(read.amount > 0)) ? '' : !read.ok ? read.error : read.money !== money ? `This ladder is in ${MONEY_SYMBOL[money]}` : '';
  const amount = read?.ok && read.amount > 0 && !error ? read.amount : null;
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      data-testid="add-money-form"
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (amount == null) return;
        const seed: LadderSeed = { id: newRolloverId(), amount, money, book: '', source: null, goalRungs: null, goalAmount: null, createdAt: new Date().toISOString(), into: ladder };
        changeLadderSeeds(`Added to the ladder: ${formatMoney(amount, money)}`, [seed], []);
        onClose();
      }}
    >
      <input ref={box} className="field w-32 py-0.5 text-xs" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} placeholder={`${MONEY_SYMBOL[money]} amount or "1u"`} aria-label="Money to add" />
      <button type="submit" className="btn py-0.5 text-xs" disabled={amount == null}>
        Add money
      </button>
      <button type="button" className="py-0.5 text-zinc-400 hover:text-white" onClick={onClose}>
        Close
      </button>
      {error && (
        <span role="alert" className="text-red-400">
          {error}
        </span>
      )}
    </form>
  );
}

/** One line of a ladder's history: "+ H$ 1.747,52 from Jenkins 6 ass or 20 pts". `seed`: it still waits for rung `rung`, and can be taken out. */
export function AddedRow({ parts, amount, money, seed, rung, rail, span }: { parts: LadderAdd[]; amount: number; money: Money; seed?: LadderSeed; rung: number; rail: { node: ReactNode; cls: string; end: string }; span: number }) {
  const { removeLadderSeed } = useApp();
  const from = useWinNames();
  return (
    <tr className={`border-b border-zinc-900 text-xs text-zinc-300 ${rail.end}`} data-testid="ladder-added" data-waiting={!!seed || undefined}>
      <td className={`relative px-1 align-top ${rail.cls}`}>{rail.node}</td>
      <td colSpan={span} className="px-2 py-1.5 pl-3 [overflow-wrap:anywhere]">
        <span title="Money put into the ladder: it counts as money put in, never as profit">
          <b className={MONEY_TEXT[money] || 'text-white'}>+ {formatMoney(amount, money)}</b> from {from(parts)}
          {seed && <span className="text-zinc-400"> · goes on rung {rung}</span>}
        </span>
        {seed && (
          <button
            type="button"
            className="ml-2 rounded px-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            title="The money goes back where it came from"
            onClick={(e) => {
              e.stopPropagation();
              removeLadderSeed(seed);
            }}
          >
            Remove
          </button>
        )}
      </td>
    </tr>
  );
}
