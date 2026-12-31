'use client';

import { useState, type ReactNode } from 'react';
import { useApp } from './AppProvider';
import { Autocomplete } from './Autocomplete';
import { DateField } from './DateField';
import { useCopyCards } from './CardsCopy';
import type { Rollover } from './useRollover';
import { isFirst } from '@/lib/twice';
import { useTwice } from './useTwice';
import { SpotBox, useSetSpot } from './Spot';
import { joinPlan } from '@/lib/ladderLegs';
import { dutchJoinPlan } from '@/lib/dutchJoin';
import { markBet } from '@/lib/noBrainer';
import { formatMoney, formatOdds, profitMoney } from '@/lib/money';
import { readStake } from '@/lib/units';
import { parseDateInput } from '@/lib/dates';
import { rowBets, type BetRow } from '@/lib/dutch';
import { betResultChanges, settlePatch } from '@/lib/settle';
import { bulkSettleable, selectionTotals } from '@/lib/selection';
import { RESULT_LABEL, type Bet, type BetInput, type Result } from '@/lib/types';

const SKIP_NOTE = 'dutches, combinations with leg results, rollovers and ladders settle part by part';

/**
 * BT-45: shown while 2 or more rows are selected: their count, total stake, the profit of the settled ones and what the
 * pending ones would pay (following the Real / Hypothetical / Both switch like the stats strip), and the bulk actions.
 * Every action is ONE undo step (Ctrl+Z, or Undo in the note shown after it).
 */
export function BulkBar({ rows, rollover, clear, fmt }: { rows: BetRow[]; rollover: Rollover; clear(): void; fmt(n: number, signed?: boolean): string }) {
  const { update, remove, dropLadderSeed, undoGroup, recordUndo, settleAlso, notify, askBoth, suggestFor, listFor, units } = useApp();
  const [mode, setMode] = useState<null | 'label' | 'date' | 'book' | 'ladder' | 'spot'>(null);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  // the ladder copies the picks and the ticked bets stay
  const [keep, setKeep] = useState(true);
  // BT-212: with both of a bet logged twice ticked, a ladder or a dutch is made of one of each
  const twice = useTwice();
  const setSpot = useSetSpot();
  const picked = new Set(rows.flatMap(rowBets).map((b) => b.id));
  const singles = rows.filter((r) => isFirst(rowBets(r)) || !twice.twins(rowBets(r))?.every((x) => picked.has(x.id)));
  // BT-252: the other one of a bet logged twice, when only one of the two is ticked
  const left = rows.filter((r) => twice.twins(rowBets(r))?.some((x) => !picked.has(x.id)));
  const t = selectionTotals(rows);
  const bets = rows.flatMap(rowBets);
  const settleable = bulkSettleable(rows);
  // BT-75: only the selected rows, as a picture of cards
  const cards = useCopyCards();

  // the ticked bets as one ladder, or as legs of the ladder ticked with them
  const plan = mode === 'ladder' ? joinPlan(singles, keep) : null;
  const typedStake = plan?.ok && plan.stakeFree ? readStake(text, plan.money, units.unitSizes) : null;
  const ladderStake = plan?.ok ? (plan.stakeFree ? (typedStake?.ok && typedStake.amount > 0 && typedStake.money === plan.money ? typedStake.amount : null) : plan.stake) : null;
  const openLadder = () => {
    const p = joinPlan(singles, true);
    if (!p.ok) return notify(p.error, 'error');
    setText('');
    setKeep(true);
    setMode('ladder');
  };

  const run = async (label: string, fn: () => Promise<unknown>) => {
    await undoGroup(label, undefined, fn);
    notify(label);
  };
  const patchAll = (label: string, patch: (b: Bet) => Partial<BetInput> | null) =>
    run(label, () =>
      Promise.all(
        bets.map((b) => {
          const p = patch(b);
          return p ? update(b.id, p, {}).catch(() => undefined) : undefined;
        }),
      ),
    );

  const settleAll = async (r: Result) => {
    const { bets: ok, skipped } = settleable;
    const skip = skipped ? ` · ${skipped} skipped: ${SKIP_NOTE}` : '';
    setNote(skipped ? `${skipped} skipped: ${SKIP_NOTE}` : '');
    if (!ok.length) return notify(`Nothing to settle in bulk${skip}`, 'error');
    const label = `${RESULT_LABEL[r]}: ${ok.length} ${ok.length === 1 ? 'bet' : 'bets'}${skip}`;
    let said = '';
    await undoGroup(label, undefined, async () => {
      let saves: Promise<unknown>[] = [];
      // BT-336: the same picks on bets that are not ticked too
      const also = settleAlso(() => {
        saves = ok.flatMap((b) => betResultChanges([b], b, r).map((c) => update(c.id, settlePatch(c), {}).catch(() => undefined)));
      });
      if (also) {
        recordUndo({ label, revert: also.revert });
        said = ` · ${also.said}`;
      }
      await Promise.all(saves);
    });
    notify(`${label}${said}`);
  };

  const apply = async () => {
    const v = text.trim();
    if (mode === 'ladder') {
      if (!plan?.ok) return notify(plan?.error ?? 'Pick the bets again', 'error');
      if (ladderStake == null) return notify('Type the ladder’s stake', 'error');
      clear();
      return rollover.join(plan, ladderStake);
    }
    if (mode === 'label') await patchAll(v ? `Label "${v}" on ${bets.length} bets` : `Label cleared on ${bets.length} bets`, (b) => (b.label === v ? null : { label: v }));
    if (mode === 'book') {
      if (!v) return notify('Type a book', 'error');
      await patchAll(`Book ${v} on ${bets.length} bets`, (b) => (b.book === v ? null : { book: v }));
    }
    if (mode === 'spot') {
      if (!v) return notify('Pick or type a spot', 'error');
      setSpot(bets, v);
    }
    if (mode === 'date') {
      const d = parseDateInput(v);
      if (!d) return notify('Game date: use dd/mm/yyyy', 'error');
      await patchAll(`Game date set on ${bets.length} bets`, (b) => (b.gameDate === d ? null : { gameDate: d }));
    }
    setMode(null);
    setText('');
  };

  // a dutch made on the fly: the ticked bets (logged one by one) become one dutch, or join the dutch ticked with them
  const makeDutch = async () => {
    const p = dutchJoinPlan(singles);
    if (!p.ok) return notify(p.error, 'error');
    const id = p.dutchId ?? crypto.randomUUID();
    // BT-212: when every pick is two bets, they make two dutches the same
    const on = p.dutchId ? twice.twins(singles.flatMap(rowBets).filter((b) => b.dutchId === p.dutchId)) : null;
    const others = p.join.map((b) => twice.twins([b])?.[0]);
    const id2 = p.dutchId ? on?.[0]!.dutchId : crypto.randomUUID();
    let too = id2 && others.every((b) => b) ? (others as Bet[]) : [];
    if (too.some((b) => !picked.has(b.id))) {
      const answer = await askBoth('Make dutch');
      if (!answer) return;
      if (answer === 'one') too = [];
    }
    clear();
    await run(p.dutchId ? `Added ${p.join.length} ${p.join.length === 1 ? 'bet' : 'bets'} to the dutch` : `Made a dutch of ${p.size} bets`, () =>
      Promise.all([...p.join.map((b) => ({ id: b.id, dutchId: id })), ...too.map((b) => ({ id: b.id, dutchId: id2! }))].map((x) => update(x.id, { dutchId: x.dutchId }, {}).catch(() => undefined))),
    );
  };

  const del = async () => {
    const answer = left.length ? await askBoth('Delete') : 'one';
    if (!answer) return;
    if (!left.length && !window.confirm(`Delete ${t.rows} selected ${t.rows === 1 ? 'row' : 'rows'} (${bets.length} ${bets.length === 1 ? 'bet' : 'bets'})? Ctrl+Z undoes it.`)) return;
    const gone = [...rows.map((r) => ({ kind: r.kind, bets: rowBets(r) })), ...(answer === 'both' ? left.map((r) => ({ kind: r.kind, bets: twice.twins(rowBets(r))! })) : [])];
    const all = gone.flatMap((r) => r.bets);
    clear();
    await run(`Deleted ${gone.length} rows (${all.length} bets)`, () => {
      // a whole ladder goes with the money it was started with
      for (const r of gone) if (r.kind === 'rollover') dropLadderSeed(r.bets[0]!.rolloverId!);
      return Promise.all(all.map((b) => remove(b.id, {})));
    });
  };

  const tone = (n: number) => (n > 0 ? 'text-emerald-400' : n < 0 ? 'text-red-400' : 'text-zinc-300');
  return (
    <div
      role="region"
      aria-label="Selected bets"
      className="fixed bottom-4 left-1/2 z-30 flex max-w-[calc(100vw-10rem)] -translate-x-1/2 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-sky-700/60 bg-zinc-900/95 px-3 py-2 text-xs shadow-2xl"
      data-testid="bulk-bar"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <span className="font-semibold text-sky-200" data-testid="bulk-count">
        {t.rows} selected
      </span>
      <Fig label="stake" testId="bulk-stake">
        {fmt(t.stake)}
      </Fig>
      {t.settled > 0 && (
        <Fig label="settled" testId="bulk-profit">
          <span className={tone(t.settledProfit)}>{fmt(t.settledProfit, true)}</span>
        </Fig>
      )}
      {t.pending > 0 && (
        <Fig label="pending pays" testId="bulk-pays">
          {fmt(t.pendingPays)}
        </Fig>
      )}
      <span className="h-4 border-l border-zinc-700" aria-hidden />
      {mode ? (
        <form
          className="flex items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            void apply();
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Escape' || e.defaultPrevented) return;
            e.stopPropagation();
            setMode(null);
          }}
        >
          {mode === 'ladder' ? (
            <span className="flex items-center gap-1.5 text-zinc-300" data-testid="bulk-ladder">
              {!plan?.ok ? (
                <span className="text-amber-300">{plan?.error}</span>
              ) : (
                <>
                  {plan.stakeFree && (
                    <>
                      Ladder stake:
                      <input autoFocus className="field w-24 py-0.5 text-xs" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} onFocus={(e) => e.target.select()} aria-label="Ladder stake" />
                    </>
                  )}
                  <span title="One stake on all the legs: one miss ends it. Ctrl+Z undoes it.">
                    {plan.legs} legs @ <b>{formatOdds(plan.odds, 2)}</b>
                    {ladderStake != null && <> · {formatMoney(ladderStake, plan.money)} pays {formatMoney(Math.round(ladderStake * (plan.odds - (plan.money === 'bonus' ? 1 : 0)) * 100) / 100, profitMoney(plan.money))}</>}
                  </span>
                  <label className="flex items-center gap-1" title="On: the ladder copies the picks. Off: the ticked bets become the ladder and leave the log.">
                    <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
                    Keep the bets too
                  </label>
                </>
              )}
            </span>
          ) : mode === 'book' ? (
            <Autocomplete autoFocus className="field w-40 py-0.5 text-xs" value={text} onChange={setText} openList={() => listFor('book')} getSuggestions={(q) => suggestFor('book', q)} aria-label="Bulk book" />
          ) : mode === 'spot' ? (
            <SpotBox autoFocus small chips={4} value={text} onChange={setText} label="Bulk spot" />
          ) : mode === 'date' ? (
            <DateField autoFocus small className="w-40" value={text} onChange={setText} aria-label="Bulk game date" />
          ) : (
            <input
              autoFocus
              className="field w-40 py-0.5 text-xs"
              value={text}
              placeholder="empty clears it"
              onChange={(e) => setText(e.target.value)}
              aria-label="Bulk label"
            />
          )}
          <button type="submit" className="whitespace-nowrap rounded px-1.5 py-0.5 font-semibold text-sky-200 hover:bg-sky-700/40">
            {mode === 'ladder' ? (plan?.ok && plan.kind !== 'start' ? 'Add to ladder' : 'Start ladder') : 'Apply'}
          </button>
          <Btn onClick={() => setMode(null)}>Cancel</Btn>
        </form>
      ) : (
        <span className="flex flex-wrap items-center gap-1">
          <Btn onClick={() => void settleAll('won')} cls="text-emerald-300 hover:bg-emerald-600/30" title={`Settle the ${settleable.bets.length} pending plain bets as won`}>
            Won
          </Btn>
          <Btn onClick={() => void settleAll('lost')} cls="text-red-300 hover:bg-red-600/30" title={`Settle the ${settleable.bets.length} pending plain bets as lost`}>
            Lost
          </Btn>
          <Btn onClick={() => void settleAll('void')} title={`Settle the ${settleable.bets.length} pending plain bets as void`}>
            Void
          </Btn>
          <span className="h-4 border-l border-zinc-700" aria-hidden />
          <Btn onClick={openLadder} cls="text-indigo-200 hover:bg-indigo-600/30" title="Make a ladder of the ticked bets' picks, or add them to the ladder ticked with them: one stake, the odds multiply">
            Ladder…
          </Btn>
          <Btn onClick={() => void makeDutch()} cls="text-cyan-200 hover:bg-cyan-600/30" title="Join the ticked bets into one dutch (or add them to the dutch ticked with them): stakes, odds and results stay; it counts as one bet. Ctrl+Z undoes it.">
            Make dutch
          </Btn>
          <Btn onClick={() => setMode('label')}>Label…</Btn>
          <Btn onClick={() => setMode('spot')} title="The same spot on every pick of the ticked bets">Spot…</Btn>
          <Btn onClick={() => setMode('date')}>Game date…</Btn>
          <Btn onClick={() => setMode('book')}>Book…</Btn>
          <Btn onClick={() => void patchAll(`No brainer on ${bets.length} bets`, (b) => (b.noBrainer ? null : markBet(b, true)))} cls="text-yellow-300 hover:bg-yellow-600/30">
            NB on
          </Btn>
          <Btn onClick={() => void patchAll(`No brainer off on ${bets.length} bets`, (b) => (b.noBrainer || b.legs.some((l) => l.noBrainer) ? markBet(b, false) : null))}>NB off</Btn>
          <Btn onClick={() => void cards.copy(rows)} title="Copy the selected bets as a picture of cards (paste it on the whiteboard)">
            {cards.busy ? 'Copying…' : 'Copy cards'}
          </Btn>
          <Btn onClick={() => void del()} cls="text-red-300 hover:bg-red-600/30">
            Delete
          </Btn>
        </span>
      )}
      <button className="ml-1 rounded px-1 text-zinc-500 hover:text-white" onClick={clear} aria-label="Clear selection" title="Clear selection (Esc)">
        ✕
      </button>
      {note && (
        <span className="basis-full text-[11px] text-amber-300" data-testid="bulk-note">
          {note}
        </span>
      )}
    </div>
  );
}

function Fig({ label, testId, children }: { label: string; testId: string; children: ReactNode }) {
  return (
    <span className="whitespace-nowrap text-zinc-400" data-testid={testId}>
      <span className="font-semibold tabular-nums text-zinc-100">{children}</span> {label}
    </span>
  );
}

function Btn({ onClick, cls = 'text-zinc-300 hover:bg-zinc-700', title, children }: { onClick(): void; cls?: string; title?: string; children: ReactNode }) {
  return (
    <button type="button" className={`whitespace-nowrap rounded px-1.5 py-0.5 font-semibold ${cls}`} onClick={onClick} title={title}>
      {children}
    </button>
  );
}
