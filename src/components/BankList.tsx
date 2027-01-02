'use client';

// BT-124, BT-260, BT-320: the banked wins one bet can go on, ticked in a list: a click anywhere on a line only ticks it, the
// button under it adds the bet. In the top bar's odds box (OddsBox.tsx), and (BT-338) in the bet window ("Add to a banked bet…").
import { useState } from 'react';
import type { BankChoice } from '@/lib/bankInto';
import { formatMoney, formatOdds } from '@/lib/money';
import { MONEY_TEXT } from './moneyStyle';

/** `next`: the bet's odds; null while they are not typed (no total is said). `take` (BT-380): exactly so many can be picked, a tick too many takes the oldest off. */
export function BankList({ choices, next, onAdd, addTitle, take }: { choices: BankChoice[]; next: number | null; onAdd(rolloverIds: string[]): void; addTitle(n: number): string; take?: number }) {
  const [ticks, setTicks] = useState<string[]>([]);
  const ticked = choices.map((c) => c.item.rolloverId).filter((id) => ticks.includes(id));
  const tick = (id: string) => setTicks((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...(take ? t.slice(Math.max(0, t.length + 1 - take)) : t), id]));
  return (
    <>
      <p className="px-1 pb-2 text-zinc-400">
        Banked, newest first{next != null && <> · @ {formatOdds(next, 2)} as the next leg</>}
      </p>
      <ul className="max-h-[60vh] space-y-1 overflow-y-auto">
        {choices.map(({ item, label, result }) => (
          <li key={item.rolloverId}>
            <label
              className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 focus-within:bg-zinc-800 hover:bg-zinc-800"
              title={take ? `Tick ${take}, then press the button below` : 'Tick one or several, then press the button below'}
              data-testid="odds-bank-item"
              data-rollover-id={item.rolloverId}
            >
              <input
                type="checkbox"
                className="shrink-0"
                checked={ticks.includes(item.rolloverId)}
                onChange={() => tick(item.rolloverId)}
                onKeyDown={(e) => {
                  // Space is the box's own key
                  if (e.key !== 'Enter' || e.ctrlKey || e.metaKey) return;
                  e.preventDefault();
                  e.stopPropagation();
                  if (!e.repeat) tick(item.rolloverId);
                }}
                aria-label={`Tick ${label || 'banked bet'}`}
              />
              <span className="min-w-0 flex-1 truncate text-zinc-200" data-testid="odds-bank-label">
                {label || 'Banked bet'}
              </span>
              <span className={`shrink-0 font-semibold tabular-nums ${MONEY_TEXT[item.money] || 'text-zinc-100'}`}>{formatMoney(item.amount, item.money)}</span>
              <span className="shrink-0 tabular-nums text-zinc-400">@ {formatOdds(item.odds, 2)}</span>
              {next != null && (
                <>
                  <span className="shrink-0 tabular-nums text-zinc-500">→</span>
                  <span className="shrink-0 font-semibold tabular-nums text-zinc-100" data-testid="odds-bank-total">
                    {formatOdds(result.odds, 2)}
                    {result.tier && <span className="ml-1 rounded bg-sky-500/15 px-1 text-[10px] font-bold uppercase leading-4 tracking-wide text-sky-200">{result.tier}</span>}
                  </span>
                </>
              )}
            </label>
          </li>
        ))}
      </ul>
      {ticked.length >= (take ?? 1) && (
        <button type="button" className="btn btn-primary mt-2 w-full justify-center" onClick={() => onAdd(ticked)} title={addTitle(ticked.length)} data-testid="odds-bank-many">
          Add to {ticked.length} banked {ticked.length === 1 ? 'bet' : 'bets'}
        </button>
      )}
    </>
  );
}
