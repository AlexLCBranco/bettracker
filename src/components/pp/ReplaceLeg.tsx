'use client';

// BT-130: the Replace window: one leg of a batch, every PP it is on, and what happens on each (swap, leave out, keep),
// with odds, return and stake before and after. All the rules are in src/lib/ppReplace.ts; one save for everything.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { MONEY_TEXT } from '@/components/moneyStyle';
import { OddsInput } from '@/components/OddsInput';
import { LegForm, LegName } from './LegForm';
import { formatMoney, formatOdds, oddsFromText, parseNumber, profitMoney } from '@/lib/money';
import { legText, type PPBatch, type PPLeg } from '@/lib/pp';
import { firstChoice, legStart, poolChoices, replaceLeg, ticketStart, weight, type Choice, type Line, type Plan, type Replaced } from '@/lib/ppReplace';

interface Row {
  choice: Choice;
  leg: string;
  stake: string;
  book: string;
}

const CHOICES: { id: Choice; label: string; title: string }[] = [
  { id: 'swap', label: 'Swap', title: 'The new leg takes its place on this PP' },
  { id: 'leave', label: 'Leave out', title: 'It counts as void on this PP: shorter odds, same stake' },
  { id: 'keep', label: 'Keep', title: 'The book took it on this PP: it stays and counts' },
];

/** Typed text → a number; NaN when it does not read; undefined when empty. */
const read = (text: string | undefined, parse: (s: string) => number | null) => (text?.trim() ? (parse(text) ?? NaN) : undefined);

export function ReplaceLeg({ batch, leg, onSave, onClose }: { batch: PPBatch; leg: PPLeg; onSave(r: Replaced): Promise<void>; onClose(): void }) {
  const { nba } = useApp();
  const [now] = useState(() => Date.now());
  const [main, setMain] = useState<string | null>(null);
  const [typed, setTyped] = useState<PPLeg[]>([]);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [form, setForm] = useState<string | null>('new');
  const [removeOld, setRemoveOld] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  // what each PP starts with is fixed when the window opens: a reload of the batch never changes a choice on screen
  const [rows, setRows] = useState<Record<string, Row>>(() =>
    Object.fromEntries(
      batch.tickets
        .filter((t) => t.legIds.includes(leg.id))
        .map((t) => [t.id, { choice: firstChoice(t, batch, leg.id, nba, now) ?? 'leave', leg: '', stake: '', book: '' }]),
    ),
  );
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), []);

  const isVoid = leg.result === 'void';
  const rowOf = (id: string): Row => {
    const r = rows[id] ?? { choice: isVoid ? 'leave' : 'keep', leg: '', stake: '', book: '' };
    return isVoid && r.choice === 'keep' ? { ...r, choice: 'leave' } : r;
  };
  const setRow = (id: string, patch: Partial<Row>) => {
    setError('');
    setRows((x) => ({ ...x, [id]: { ...rowOf(id), ...patch } }));
  };
  const planWith = (choices: (id: string) => Choice): Plan => ({
    legId: leg.id,
    main,
    typed,
    removeOld,
    prices: Object.fromEntries(Object.entries(prices).flatMap(([id, v]) => (v.trim() ? [[id, oddsFromText(v) ?? NaN]] : []))),
    lines: Object.fromEntries(
      batch.tickets
        .filter((t) => t.legIds.includes(leg.id))
        .map((t) => {
          const r = rowOf(t.id);
          return [t.id, { choice: choices(t.id), leg: r.leg || undefined, stake: read(r.stake, parseNumber), bookOdds: read(r.book, oddsFromText) }];
        }),
    ),
  });
  const plan = planWith((id) => rowOf(id).choice);
  const result = replaceLeg(batch, plan);
  const { lines } = result;

  const pool = useMemo(() => poolChoices(batch, leg.id, nba, now), [batch, leg.id, nba, now]);
  const tierName = new Map(batch.tiers.map((t) => [t.id, t.name]));
  const byId = new Map([...batch.legs, ...typed].map((l) => [l.id, l]));
  const onText = (id: string) => {
    const w = weight(batch, plan, id);
    return `on ${w.now} → ${w.after} PPs`;
  };
  const option = (l: PPLeg) => (
    <option key={l.id} value={l.id}>
      {`${legText(l)} @ ${formatOdds(l.odds, 2)} · ${tierName.get(l.tier) ?? 'No tier'} · ${onText(l.id)}`}
    </option>
  );
  const options = (
    <>
      {typed.length > 0 && <optgroup label="Typed here">{typed.map(option)}</optgroup>}
      {!isVoid && <option value={leg.id}>The same leg at a new price</option>}
      {batch.tiers.map((t) => {
        const legs = pool.filter((l) => l.tier === t.id);
        return (
          legs.length > 0 && (
            <optgroup key={t.id} label={`Pool: ${t.name}`}>
              {legs.map(option)}
            </optgroup>
          )
        );
      })}
    </>
  );

  const swapping = lines.filter((l) => l.choice === 'swap' && !l.lock);
  const going = [...new Set([main ?? '', ...swapping.map((l) => rowOf(l.ticket.id).leg)])].map((id) => byId.get(id)).filter((l): l is PPLeg => !!l);
  const locked = new Set(lines.filter((l) => l.lock).map((l) => l.ticket.id));

  const setAll = (some: Line[], choice: Choice) => {
    setError('');
    setRows((x) => ({ ...x, ...Object.fromEntries(some.map((l) => [l.ticket.id, { ...rowOf(l.ticket.id), choice }])) }));
  };
  const swapAll = () => {
    const tried = replaceLeg(batch, planWith((id) => (locked.has(id) ? rowOf(id).choice : 'swap'))).lines;
    setAll(
      tried.filter((l) => !l.lock && !l.barred),
      'swap',
    );
  };
  const leaveAll = () =>
    setAll(
      lines.filter((l) => l.lock !== 'dead'),
      'leave',
    );
  const save = async () => {
    if (saving) return;
    const bad = lines.find((l) => l.error);
    if (bad) return setError(`PP ${bad.ticket.number}: ${bad.error}`);
    setError('');
    setSaving(true);
    try {
      await onSave(result);
    } catch (e) {
      setError(`Nothing was saved: ${(e as Error).message}. Your choices are still here: check the PPs and save again.`);
      setSaving(false);
    }
  };

  const pm = profitMoney(batch.money);
  const count = (c: Choice) => lines.filter((l) => l.choice === c && !(c === 'swap' && l.lock)).length;
  const state = (l: Line) => {
    if (l.lock === 'dead') return 'already dead';
    if (l.lock === 'decided') return 'already decided';
    const s = ticketStart(l.ticket, batch, nba, now);
    return s.state === 'started' ? s.why : s.state === 'unknown' ? 'start not known' : 'not started';
  };
  const change = (a: string, b: string) =>
    a === b ? (
      a
    ) : (
      <>
        {a} <span className="text-zinc-500">→</span> <b className="text-zinc-100">{b}</b>
      </>
    );

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/70 p-4 pt-10">
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label={`Replace ${legText(leg)}`}
        tabIndex={-1}
        className="card w-full max-w-6xl space-y-3 bg-zinc-950 p-4 outline-none"
        onKeyDown={(e) => {
          // the page's own keys (W L V Z N ...) stay out of this window
          e.stopPropagation();
          if (e.key === 'Escape' && !saving) onClose();
        }}
      >
        <div className="flex items-baseline gap-2">
          <h2 className="text-lg font-semibold [overflow-wrap:anywhere]">
            Replace <LegName leg={leg} />{' '}
            <span className="text-sm font-normal text-zinc-400">
              @ {formatOdds(leg.odds, 2)} · {isVoid ? 'void' : 'pending'} · on {lines.length} {lines.length === 1 ? 'PP' : 'PPs'}
            </span>
          </h2>
          <button type="button" className="ml-auto text-zinc-400 hover:text-white" aria-label="Close" onClick={onClose} disabled={saving}>
            ✕
          </button>
        </div>

        <section className="space-y-2" aria-label="New leg">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-zinc-400">New leg</span>
            <select
              className="field min-w-0 max-w-xl flex-1"
              value={main ?? ''}
              onChange={(e) => {
                setError('');
                setMain(e.target.value || null);
                if (e.target.value) setForm(null);
              }}
              aria-label="New leg from the pool"
            >
              <option value="">Pick from the pool, or type one…</option>
              {options}
            </select>
            {form !== 'new' && (
              <button type="button" className="btn text-xs" onClick={() => setForm('new')}>
                + Type a new leg
              </button>
            )}
          </div>
          {form && (
            <LegForm
              key={form}
              batch={batch}
              name="New leg"
              action="Use this leg"
              tier={leg.tier}
              leg={form === 'new' ? undefined : typed.find((l) => l.id === form)}
              onSave={(l) => {
                setError('');
                setTyped((x) => (x.some((y) => y.id === l.id) ? x.map((y) => (y.id === l.id ? l : y)) : [...x, l]));
                setMain((m) => m ?? l.id);
                setForm(null);
              }}
            />
          )}
          {going.map((l) => {
            const own = typed.some((x) => x.id === l.id);
            return (
              <div key={l.id} className="flex flex-wrap items-center gap-2 text-xs text-zinc-400" data-testid="replace-in">
                <span className="font-semibold text-zinc-100">
                  <LegName leg={l} />
                </span>
                {own ? (
                  <>
                    <span className="tabular-nums">@ {formatOdds(l.odds, 2)}</span>
                    <button type="button" className="hover:text-white" aria-label={`Edit ${l.selection}`} onClick={() => setForm(l.id)}>
                      ✎
                    </button>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1" title="For the swapped PPs only: the PPs that already have this leg keep the price they were placed at">
                    @
                    <OddsInput
                      className="field w-20 py-0.5 text-xs"
                      value={prices[l.id] ?? l.odds.toFixed(2)}
                      onChange={(v) => {
                        setError('');
                        setPrices((p) => ({ ...p, [l.id]: v }));
                      }}
                      aria-label={`Odds of ${l.selection} on the swapped PPs`}
                    />
                    on the swapped PPs
                  </span>
                )}
                <span data-testid="replace-weight">{onText(l.id)}</span>
                {legStart(l, batch.placedDate, nba, now).state === 'unknown' && <span className="text-zinc-500">start not known</span>}
              </div>
            );
          })}
        </section>

        <section className="space-y-2" aria-label="PPs">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="chip text-xs" onClick={swapAll}>
              Swap all that can
            </button>
            <button type="button" className="chip text-xs" onClick={leaveAll}>
              Leave out all
            </button>
          </div>
          <div className="max-h-[50vh] overflow-auto rounded border border-zinc-800">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-zinc-950">
                <tr className="text-left text-[11px] text-zinc-500">
                  <th className="px-2 py-1.5 font-medium">PP</th>
                  <th className="px-2 py-1.5 font-medium">What happens</th>
                  <th className="px-2 py-1.5 font-medium">New leg</th>
                  <th className="px-2 py-1.5 text-right font-medium">Odds</th>
                  <th className="px-2 py-1.5 text-right font-medium">Return</th>
                  <th className="px-2 py-1.5 text-right font-medium">Stake</th>
                  <th className="px-2 py-1.5 text-right font-medium">Book’s odds</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => {
                  const t = l.ticket;
                  const r = rowOf(t.id);
                  const n = `PP ${t.number}`;
                  const swap = l.choice === 'swap' && !l.lock;
                  return (
                    <tr key={t.id} className={`border-t border-zinc-900 align-top ${l.lock === 'dead' ? 'opacity-50' : ''}`} data-testid="replace-line" data-number={t.number} data-choice={l.choice ?? 'none'}>
                      <td className="px-2 py-1.5">
                        <div className="whitespace-nowrap font-semibold text-zinc-200">{n}</div>
                        <div className="text-[11px] text-zinc-500">{t.placed ? 'placed' : 'not placed'}</div>
                      </td>
                      <td className="px-2 py-1.5">
                        {l.lock !== 'dead' && (
                          <div role="group" aria-label={`${n} choice`} className="flex gap-1">
                            {CHOICES.filter((c) => !(c.id === 'keep' && isVoid) && !(c.id === 'swap' && l.lock)).map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                title={c.title}
                                className={`chip whitespace-nowrap text-xs ${l.choice === c.id ? 'border-emerald-500 bg-emerald-500/15 text-white' : ''}`}
                                aria-pressed={l.choice === c.id}
                                onClick={() => setRow(t.id, { choice: c.id })}
                              >
                                {c.label}
                              </button>
                            ))}
                          </div>
                        )}
                        <div className="mt-0.5 text-[11px] text-zinc-500" data-testid="replace-state">
                          {state(l)}
                        </div>
                        {l.error && (
                          <div className="text-[11px] text-red-400" data-testid="replace-error">
                            {l.error}
                          </div>
                        )}
                        {l.warnings.map((w) => (
                          <div key={w} className="text-[11px] text-amber-300" data-testid="replace-warning">
                            ⚠ {w}
                          </div>
                        ))}
                        {l.cleared != null && (
                          <div className="text-[11px] text-amber-300" data-testid="replace-cleared">
                            The book’s {formatOdds(l.cleared, 2)} was for the old legs: cleared
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-1.5">
                        {swap && (
                          <select className="field w-44 py-0.5 text-xs" value={r.leg} onChange={(e) => setRow(t.id, { leg: e.target.value })} aria-label={`${n} new leg`}>
                            <option value="">{main && byId.has(main) ? `As above: ${legText(byId.get(main)!)}` : 'As above'}</option>
                            {options}
                          </select>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-zinc-400" data-testid="replace-odds">
                        {change(formatOdds(l.before.odds, 2), formatOdds(l.after.odds, 2))}
                        {l.after.estimated && <div className="text-[10px] text-zinc-500">estimated</div>}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-zinc-400" data-testid="replace-return">
                        {change(formatMoney(l.before.potential, pm), formatMoney(l.after.potential, pm))}
                      </td>
                      <td className={`whitespace-nowrap px-2 py-1.5 text-right tabular-nums ${MONEY_TEXT[l.after.money] || 'text-zinc-200'}`}>
                        {swap ? (
                          <input
                            className="field w-20 py-0.5 text-right text-xs"
                            inputMode="decimal"
                            value={r.stake}
                            placeholder={l.suggested.toFixed(2)}
                            onChange={(e) => setRow(t.id, { stake: e.target.value })}
                            aria-label={`${n} stake`}
                          />
                        ) : (
                          formatMoney(l.stake, l.after.money)
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        {swap && <OddsInput className="field w-20 py-0.5 text-right text-xs" value={r.book} onChange={(v) => setRow(t.id, { book: v })} placeholder="optional" aria-label={`${n} book odds`} />}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <div className="flex flex-wrap items-center gap-3">
          {result.orphan && (
            <label className="flex items-center gap-1.5 text-xs text-amber-200" data-testid="replace-orphan">
              <input type="checkbox" checked={removeOld} onChange={(e) => setRemoveOld(e.target.checked)} />
              {legText(leg)} is on no PP any more. Remove it from the pool too?
            </label>
          )}
          {error && (
            <p role="alert" className="text-xs text-red-400">
              {error}
            </p>
          )}
          <span className="ml-auto flex gap-2">
            <button type="button" className="btn" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={saving} data-testid="replace-save">
              {saving ? 'Saving…' : `Save: ${[`${count('swap')} swapped`, `${count('leave')} left out`, ...(isVoid ? [] : [`${count('keep')} kept`])].join(', ')}`}
            </button>
          </span>
        </div>
      </div>
    </div>
  );
}
