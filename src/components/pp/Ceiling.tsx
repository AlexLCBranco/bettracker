'use client';

// BT-132: the cost ceiling of a PP batch: the setting (New batch form and Build's Scheme step), and in Build why
// Generate waits and what would make the batch fit.

import { useMemo, useState } from 'react';
import { formatMoney, formatOdds, MONEY_SYMBOL, parseNumber } from '@/lib/money';
import { stakeRule, type BatchInput, type PPBatch } from '@/lib/pp';
import { mostPaid } from '@/lib/ppBonus';
import { type Generated, type PPScheme, type Preview } from '@/lib/ppBuilder';
import { ceilingHelp, longestPP, type Fit } from '@/lib/ppCeiling';
import type { Money } from '@/lib/types';

export const ceilingText = (n: number) => n.toFixed(2).replace('.', ',');

/** The amount typed as a ceiling; null when it is not one (nothing, zero, words). */
export function parseCeiling(text: string): number | null {
  const n = parseNumber(text);
  return n != null && Math.round(n * 100) > 0 ? Math.round(n * 100) / 100 : null;
}

export function CeilingField({ on, text, money, onToggle, onText, onDone }: { on: boolean; text: string; money: Money; onToggle(on: boolean): void; onText(t: string): void; onDone?(): void }) {
  return (
    <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 text-sm text-zinc-300" data-testid="ceiling-field">
      <label className="flex items-center gap-1.5">
        <input type="checkbox" checked={on} onChange={(e) => onToggle(e.target.checked)} />
        Set a cost ceiling?
      </label>
      {on && (
        <span className="flex items-center gap-1.5">
          <span className="text-xs text-zinc-500">{MONEY_SYMBOL[money]}</span>
          <input
            className="field w-24 tabular-nums"
            inputMode="decimal"
            value={text}
            placeholder="10,00"
            aria-label="Cost ceiling"
            title="The most the whole batch may cost: every PP's stake added up"
            onChange={(e) => onText(e.target.value)}
            onBlur={onDone}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && onDone) onDone();
            }}
          />
          <span className="text-xs text-zinc-500">at most, for the whole batch</span>
        </span>
      )}
    </div>
  );
}

export interface CeilingEdit {
  on: boolean;
  text: string;
  /** What counts now: as typed, also before it is saved. */
  value: number | null;
  /** Turned on with no amount yet. */
  missing: boolean;
  toggle(on: boolean): void;
  type(text: string): void;
  done(): void;
}

/** The batch's ceiling while it is being changed in Build: it counts as it is typed and is saved on leaving the box. */
export function useCeiling(batch: PPBatch, save: (p: Partial<BatchInput>) => unknown): CeilingEdit {
  const [draft, setDraft] = useState<string | null>(null);
  // turned off and on again: the amount it had
  const [last, setLast] = useState('');
  const saved = batch.ceiling ?? null;
  const on = draft != null || saved != null;
  const text = draft ?? (saved != null ? ceilingText(saved) : '');
  const value = on ? parseCeiling(text) : null;
  const put = (v: number | null) => {
    setDraft(null);
    if (v !== saved) void save({ ceiling: v });
  };
  return {
    on,
    text,
    value,
    missing: on && value == null,
    toggle: (next) => {
      if (!next) {
        setLast(value != null ? text : '');
        return put(null);
      }
      if (parseCeiling(last) != null) put(parseCeiling(last));
      else setDraft('');
    },
    type: setDraft,
    done: () => {
      if (draft != null && value != null) put(value);
    },
  };
}

/** Under Generate: stakes lowered to fit, or why it waits and what would fit. `batch`: with the ceiling (and the bonus, BT-134) as typed. */
export function CeilingNotes({ batch, s, gen, pv, missing, setS }: { batch: PPBatch; s: PPScheme; gen: Generated; pv: Preview; missing: boolean; setS(f: (x: PPScheme) => PPScheme): void }) {
  const { ceiling } = batch;
  const rule = stakeRule(batch);
  const most = mostPaid(batch);
  const never = s.count > most;
  const over = never || pv.over > 0;
  const help = useMemo(() => (over ? ceilingHelp(batch, s) : null), [over, batch, s]);
  const f = (n: number) => formatMoney(n, batch.money);
  // with a bonus the ceiling is what he'd add himself
  const mixed = batch.money !== 'bonus' && batch.bonus != null;
  const cost = (x: Pick<Fit, 'total' | 'own'>) => (mixed ? `you add ${f(x.own)}` : f(x.total));
  if (missing)
    return (
      <p className="text-sm text-amber-300" role="alert" data-testid="ceiling-missing">
        Type the cost ceiling, or turn it off.
      </p>
    );
  if (ceiling == null) return null;
  if (!over)
    return pv.lowered && pv.lowered.to !== pv.lowered.from ? (
      <p className="text-sm text-sky-300" data-testid="stakes-lowered">
        Stakes lowered to fit {mixed ? `the ${f(ceiling)} you'd add` : 'your ceiling'}: {rule.kind === 'average' ? `${f(pv.lowered.to)} on average instead of ${f(pv.lowered.from)}` : `from ${f(pv.lowered.to)} instead of ${f(pv.lowered.from)}`}.
      </p>
    ) : null;
  const shot = batch.tiers.at(-1)?.name ?? 'PP shot';
  const long = never ? null : longestPP(batch, gen.tickets);
  const other = help?.withShots;
  return (
    <div className="space-y-1.5 text-sm text-red-300" role="alert" data-testid="over-ceiling">
      <p>
        {never ? (
          <>
            {mixed ? `The bonus of ${formatMoney(batch.bonus!, batch.money === 'real' ? 'bonus' : batch.money)} and ${f(ceiling)} of your own` : `Your ceiling of ${f(ceiling)}`} can never pay for {s.count} PPs: at {f(rule.lowest)} each, {mixed ? 'they pay' : 'it pays'} for {most === 0 ? 'none' : `${most} PP${most === 1 ? '' : 's'} at the very most`}.
          </>
        ) : mixed ? (
          <>
            This batch takes {f(pv.own)} of your own money on top of the bonus{rule.hard ? '' : ', with every stake as low as it can go'}. Add {f(pv.over)} more{help?.fewer ? `, or ${s.count - help.fewer.count} fewer PPs` : ''}.
          </>
        ) : (
          <>
            This batch costs {f(pv.totalStake)}
            {rule.hard ? '' : ' with every stake as low as it can go'}, {f(pv.over)} over your ceiling of {f(ceiling)}.
          </>
        )}
      </p>
      {long && (
        <p className="text-xs text-red-300/90" data-testid="longest-pp">
          PP {long.ticket.number} at {formatOdds(long.odds, 2)} raises every other stake: {long.leg.selection || 'a leg'} at {formatOdds(long.leg.odds, 2)} makes it long.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-1.5" data-testid="ceiling-fix">
        {(help?.fewer || (!never && help?.shuffle)) && <span>What would fit:</span>}
        {help?.fewer && (
          <button type="button" className="chip" onClick={() => setS((x) => ({ ...x, count: help.fewer!.count, seed: help.fewer!.seed }))}>
            {help.fewer.count} PPs ({cost(help.fewer)})
          </button>
        )}
        {!never && help?.shuffle && (
          <button type="button" className="chip" title="Same PPs and legs, drawn again" onClick={() => setS((x) => ({ ...x, seed: help.shuffle!.seed }))}>
            Shuffle to a draw that fits ({cost(help.shuffle)})
          </button>
        )}
        {other && (
          <span>
            No lower number of PPs fits with these legs. {other.count} PPs with {other.shots} {shot}
            {other.shots === 1 ? '' : 's'} would{mixed ? ` (${cost(other)})` : `, for about ${cost(other)}`}: {other.add ? `add ${other.add} at about ${formatOdds(other.odds, 2)}` : `take out ${other.out.map((l) => l.selection || 'a shot').join(', ')}`}.
          </span>
        )}
        {help && !help.fewer && !other && <span>No lower number of PPs fits with these legs: {mixed ? 'add more' : 'raise the ceiling'} or use {shot}s with odds closer together.</span>}
      </div>
    </div>
  );
}
