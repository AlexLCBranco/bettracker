'use client';

// BT-30: one PP batch. The main view is the LEG list grouped by tier: settle each leg once (W / L / V, keyboard as on
// the Bets page) and every PP follows. The Tickets view lists every PP with its legs as coloured chips. Structure
// (fields, tiers, legs, tickets) changes only after "Edit"; pending legs can be settled any time.

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useApp } from '@/components/AppProvider';
import { Autocomplete } from '@/components/Autocomplete';
import { DateField } from '@/components/DateField';
import { MoneySelect } from '@/components/Money';
import { MONEY_TEXT } from '@/components/moneyStyle';
import { OddsInput } from '@/components/OddsInput';
import { useStoredFlag } from '@/components/Period';
import { useView } from '@/components/useView';
import { isTyping, isUndoKey } from '@/components/Shell';
import { Builder, ShotPlanner, useBatchScheme, type BatchScheme } from './Builder';
import { Board, noHistory, type BoardHistory } from './Board';
import { L, LegForm, LegName } from './LegForm';
import { BatchStats } from './PPStats';
import { ReplaceLeg } from './ReplaceLeg';
import { BetMark, BetThis, PickBar, PickBox } from './BetLegs';
import { bonusMoney } from './Bonus';
import { LadderButton } from './LadderButton';
import { SizeSelect, SizeTag, StakePer } from './Size';
import { formatDate, formatShortDate, parseDateInput } from '@/lib/dates';
import { displayGame } from '@/lib/table';
import { formatMoney, formatOdds, oddsFromText, parseNumber, profitMoney } from '@/lib/money';
import {
  batchSummary,
  batchSystem,
  isAlive,
  legsByTier,
  legText,
  legUse,
  liveParts,
  nextNumber,
  moveBook,
  isMixed,
  overCeiling,
  payWith,
  pickMoney,
  partsOdds,
  pickSize,
  ppId,
  STATUS_LABEL,
  suggestStake,
  typeStake,
  ticketLegs,
  ticketStake,
  ticketView,
  wasText,
  withVoidParts,
  type BatchInput,
  type PPBatch,
  type PPLeg,
  type PPLegResult,
  type PPTicket,
  type TicketStatus,
  type TicketView,
} from '@/lib/pp';
import { missionOfBatch } from '@/lib/missionBonus';
import { sizeOf, stakeLabel, type PPSize } from '@/lib/ppSize';
import { formatPercent } from '@/lib/stats';
import { clashText, mmGroups, repeatText, sameGame, sameGameClashes, shotPairRepeats } from '@/lib/ppBuilder';
import { tierHits } from '@/lib/ppStats';
import { tierBorder, tierKey } from '@/lib/ppTierColor';
import { batchTableHtml, batchTableText } from '@/lib/ppCopy';
import { canReplace, undoOf, undoReplace, type Replaced, type ReplaceUndo } from '@/lib/ppReplace';
import { winKey } from '@/lib/betSource';
import { ppPaid } from '@/lib/ladderStart';
import { betsOnLeg, legPicks, pickKey, type Pick1 } from '@/lib/ppBets';
import { resetCounts, resetLegs, resetQuestion, undoReset } from '@/lib/ppReset';

export type BatchTab = 'legs' | 'tickets';

const inputOf = (b: PPBatch): BatchInput => {
  const { id: _i, createdAt: _c, updatedAt: _u, ...rest } = b;
  void _i;
  void _c;
  void _u;
  return rest;
};

const RESULT_KEYS: { r: PPLegResult; key: string; cls: string; label: string }[] = [
  { r: 'won', key: 'W', cls: 'hover:bg-emerald-600/40 text-emerald-400', label: 'Won' },
  { r: 'lost', key: 'L', cls: 'hover:bg-red-600/40 text-red-400', label: 'Lost' },
  { r: 'void', key: 'V', cls: 'hover:bg-zinc-600/40 text-zinc-300', label: 'Void' },
];
const RESULT_PILL: Record<PPLegResult, string> = {
  pending: 'bg-zinc-700/40 text-zinc-300',
  won: 'bg-emerald-500/15 text-emerald-400',
  lost: 'bg-red-500/15 text-red-400',
  void: 'bg-zinc-500/15 text-zinc-300',
};
const RESULT_EDGE: Record<PPLegResult, string> = {
  pending: 'border-l-[3px] border-l-zinc-800',
  won: 'border-l-[3px] border-l-emerald-500',
  lost: 'border-l-[3px] border-l-red-500',
  void: 'border-l-[3px] border-l-zinc-600',
};
/** A leg on a PP: the result is the fill and the text; the border is its tier (BT-127, `tierBorder`). */
const CHIP: Record<PPLegResult, string> = {
  pending: 'text-zinc-300',
  won: 'bg-emerald-500/20 text-emerald-300',
  lost: 'bg-red-500/20 text-red-300',
  void: 'bg-zinc-700/30 text-zinc-500 line-through',
};
export const STATUS_PILL: Record<TicketStatus, string> = {
  alive: 'bg-zinc-700/40 text-zinc-200',
  'one-away': 'bg-amber-500/15 text-amber-300',
  won: 'bg-emerald-500/15 text-emerald-400',
  dead: 'bg-red-500/15 text-red-400',
  void: 'bg-zinc-500/15 text-zinc-300',
};

/** One step Z puts back: a leg's settle or note, a whole leg (a combo's void parts), a replace (BT-130), or a reset (BT-135: the legs before it). */
type UndoStep = { legId: string; before: Pick<PPLeg, 'result' | 'actual' | 'note'> } | { leg: PPLeg } | { replace: ReplaceUndo } | { reset: PPLeg[] };

/** Extra tabs a later item adds to the batch (BT-31 builder, BT-32 stats). */
export interface ExtraTab {
  id: string;
  label: string;
  render(batch: PPBatch, editing: boolean): ReactNode;
}

export function BatchView({ id, extraTabs = [] }: { id: string; extraTabs?: ExtraTab[] }) {
  const { batches, loaded, saveBatch, patchPPLeg, removeBatch, notify, notifyAction, offerResult, form, dutchForm, moneyForm } = useApp();
  const params = useSearchParams();
  const router = useRouter();
  const batch = batches.find((b) => b.id === id);
  const [editing, setEditing] = useView('editing', params.get('edit') === '1');
  const [tab, setTab] = useView<string>('tab', params.get('tab') ?? (batch?.board && !batch.tickets.length ? 'board' : 'legs'));
  const [selected, pickLeg] = useView<string | null>('leg', null);
  const setSelected = (id: string | null) => pickLeg(id, 'quiet');
  const [annotating, setAnnotating] = useState<string | null>(null);
  const [legFilter, setLegFilter] = useView<string | null>('leg-filter', null);
  const [undo, setUndo] = useState<UndoStep[]>([]);
  // BT-130: the leg in the Replace window, and the combo V is asking about
  const [replacing, setReplacing] = useState<string | null>(null);
  const [voiding, setVoiding] = useState<string | null>(null);
  // BT-136: what is ticked to bet (`pickKey`)
  const [picked, setPicked] = useState<string[]>([]);
  const dropAction = useRef<(() => void) | null>(null);
  const undoNow = useRef(() => {});
  useEffect(() => () => dropAction.current?.(), []);
  const scheme = useBatchScheme(batch);
  // PP board: the board's own undo, kept while he looks at another tab
  const [boardSteps, setBoardSteps] = useState<BoardHistory>(noHistory);

  const groups = useMemo(() => (batch ? legsByTier(batch) : []), [batch]);
  const order = useMemo(() => groups.flatMap((g) => g.legs.map((l) => l.id)), [groups]);

  const save = (patch: Partial<BatchInput>) => (batch ? saveBatch({ ...inputOf(batch), ...patch }, batch.id).catch(() => undefined) : undefined);
  // a settled leg changes from its result pill (as on the Bets page); W / L / V keys only settle pending ones outside Edit
  const settle = (leg: PPLeg, r: PPLegResult, fromPill = false) => {
    if (!batch) return;
    if (leg.result === r) return;
    if (leg.result !== 'pending' && !editing && !fromPill) return notify('Already settled: change it on its result pill', 'error');
    if (r === 'void' && leg.parts.length && !fromPill && voiding !== leg.id) return setVoiding(leg.id);
    setVoiding(null);
    // a combo whose every part was void counts with all of them again
    if (leg.parts.length && leg.parts.every((x) => x.void)) return saveLeg(leg, { ...withVoidParts(leg, []), result: r }, true);
    setUndo((u) => [...u, { legId: leg.id, before: { result: leg.result, actual: leg.actual, note: leg.note } }]);
    void patchPPLeg(batch.id, leg.id, { result: r });
    settled({ ...leg, result: r });
  };
  // after a settle: the next leg is selected, and the notice of a void offers Replace when a PP could take another leg
  const settled = (leg: PPLeg) => {
    if (!batch) return;
    const r = leg.result;
    // BT-136: offered to the bets logged from it, never done by itself
    if (r !== 'pending') offerResult('bets', [{ batch: batch.id, leg: leg.id }]);
    const n = order.indexOf(leg.id);
    if (selected === leg.id) setSelected(order[n + 1] ?? order[n - 1] ?? leg.id);
    const text = `${r === 'pending' ? 'Back to pending' : r[0]!.toUpperCase() + r.slice(1)}: ${leg.selection || 'leg'}`;
    const legs = batch.legs.map((l) => (l.id === leg.id ? leg : l));
    if (r === 'void' && canReplace({ legs, tickets: batch.tickets }, leg.id)) dropAction.current = notifyAction(text, { label: 'Replace', run: () => setReplacing(leg.id) });
    else notify(text);
  };
  /** A change to a leg that is more than its result: a combo's void parts and the price they leave. */
  const saveLeg = (before: PPLeg, after: PPLeg, settle: boolean) => {
    if (!batch) return;
    setUndo((u) => [...u, { leg: before }]);
    void save({ legs: batch.legs.map((l) => (l.id === after.id ? after : l)) });
    if (settle) return settled(after);
    offerResult('bets', [{ batch: batch.id, leg: after.id }]);
    notify(`${after.parts.some((x) => x.void) ? 'Void' : 'No void parts'}: ${legText(after)}`);
  };
  const voidParts = (leg: PPLeg, flags: boolean[], price: number | null) => {
    setVoiding(null);
    const after = withVoidParts(leg, flags, price);
    saveLeg(leg, after, after.result === 'void');
  };
  const saveReplace = async (leg: PPLeg, r: Replaced) => {
    if (!batch) return;
    const step = undoOf(batch, r);
    if (!step.tickets.length && !step.added.length && !step.removed) return setReplacing(null);
    await saveBatch({ ...inputOf(batch), legs: r.legs, tickets: r.tickets }, batch.id, true);
    setReplacing(null);
    setUndo((u) => [...u, { replace: step }]);
    const n = step.tickets.length;
    dropAction.current = notifyAction(`Replaced ${leg.selection || 'leg'}: ${n} ${n === 1 ? 'PP' : 'PPs'} changed`, { label: 'Undo', run: () => undoNow.current() });
  };
  /** BT-135: every settled leg back to pending, in one save and one undo step. */
  const resetResults = () => {
    if (!batch || !window.confirm(resetQuestion(batch.legs))) return;
    const step: UndoStep = { reset: batch.legs };
    const n = resetCounts(batch.legs).settled;
    setVoiding(null);
    setUndo((u) => [...u, step]);
    saveBatch({ ...inputOf(batch), legs: resetLegs(batch.legs) }, batch.id, 'at-once').catch((e: Error) => {
      setUndo((u) => u.filter((x) => x !== step));
      notify(`Results not reset: ${e.message}`, 'error');
    });
    dropAction.current = notifyAction(`${n} ${n === 1 ? 'leg' : 'legs'} back to pending`, { label: 'Undo', run: () => undoNow.current() });
  };
  const annotate = (leg: PPLeg, patch: Pick<PPLeg, 'actual' | 'note'>) => {
    if (!batch) return;
    if (patch.actual === leg.actual && patch.note === leg.note) return;
    // a notice's Undo would now undo this instead
    dropAction.current?.();
    setUndo((u) => [...u, { legId: leg.id, before: { result: leg.result, actual: leg.actual, note: leg.note } }]);
    void patchPPLeg(batch.id, leg.id, patch);
  };
  const doUndo = () => {
    const last = undo.at(-1);
    if (!last || !batch) return;
    setUndo((u) => u.slice(0, -1));
    if ('replace' in last || 'reset' in last) {
      // all or nothing too: refused or failed, the step stays to be tried again
      const undone = 'reset' in last ? saveBatch({ ...inputOf(batch), legs: undoReset(batch.legs, last.reset) }, batch.id, 'at-once') : saveBatch({ ...inputOf(batch), ...undoReplace(batch, last.replace) }, batch.id, true);
      undone.then(
        () => notify('Undone'),
        (e: Error) => {
          setUndo((u) => [...u, last]);
          notify(`Not undone: ${e.message}`, 'error');
        },
      );
      return;
    }
    if ('leg' in last) void save({ legs: batch.legs.map((l) => (l.id === last.leg.id ? last.leg : l)) });
    else void patchPPLeg(batch.id, last.legId, last.before);
    setSelected('leg' in last ? last.leg.id : last.legId);
    notify('Undone');
  };
  useEffect(() => {
    undoNow.current = doUndo;
  });

  const handler = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    handler.current = (e) => {
      if (!batch || form || dutchForm || moneyForm || replacing || (isTyping(e) && (e.target as HTMLInputElement).type !== 'checkbox')) return;
      if ((e.target as HTMLElement | null)?.closest?.('[role=dialog], [role=menu]')) return;
      if (tab !== 'legs' && tab !== 'tickets') return;
      if (isUndoKey(e)) {
        e.preventDefault();
        return doUndo();
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      // the Tickets tab only undoes (BT-130: a replace is read there)
      if (tab !== 'legs' && k !== 'z') return;
      if (k === 'ArrowDown' || k === 'ArrowUp') {
        e.preventDefault();
        const i = selected ? order.indexOf(selected) : -1;
        const next = i < 0 ? order[0] : order[Math.max(0, Math.min(order.length - 1, i + (k === 'ArrowDown' ? 1 : -1)))];
        setSelected(next ?? null);
        return;
      }
      if (k === 'z') {
        e.preventDefault();
        return doUndo();
      }
      if (k === 'Escape') return setSelected(null);
      const leg = batch.legs.find((l) => l.id === selected);
      if (!leg) return;
      if (k === 'w' || k === 'l' || k === 'v') {
        e.preventDefault();
        settle(leg, k === 'w' ? 'won' : k === 'l' ? 'lost' : 'void');
      } else if (k === 't') {
        e.preventDefault();
        setAnnotating(leg.id);
      }
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => handler.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    if (selected) document.querySelector(`[data-leg-id="${selected}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  if (!loaded) return <p className="py-10 text-center text-sm text-zinc-500">Loading…</p>;
  if (!batch)
    return (
      <p className="py-10 text-center text-sm text-zinc-500">
        This batch does not exist (any more). <Link href="/pp" className="text-emerald-400 hover:underline">All batches</Link>
      </p>
    );

  const tabs: { id: string; label: string }[] = [{ id: 'board', label: 'Board' }, { id: 'legs', label: `Legs · ${batch.legs.length}` }, { id: 'tickets', label: `Tickets · ${batch.tickets.length}` }, { id: 'build', label: 'Build' }, { id: 'stats', label: 'Stats' }, ...extraTabs.map((t) => ({ id: t.id, label: t.label }))];
  const replacingLeg = batch.legs.find((l) => l.id === replacing);
  const del = async () => {
    if (!window.confirm(`Delete ${batch.name} with its ${batch.legs.length} legs and ${batch.tickets.length} PPs? This cannot be undone.`)) return;
    await removeBatch(batch).catch(() => undefined);
    router.push('/pp');
  };

  return (
    <div className="space-y-3" data-testid="batch" data-editing={editing || undefined}>
      <Header batch={batch} editing={editing} save={save} />
      <div className="flex items-center gap-1 border-b border-zinc-800" role="tablist" aria-label="Batch view">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            className={`-mb-px border-b-2 px-3 py-1.5 text-sm ${tab === t.id ? 'border-emerald-500 font-semibold text-white' : 'border-transparent text-zinc-400 hover:text-white'}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
        <span className="ml-auto flex items-center gap-2 pb-1">
          {undo.length > 0 && <span className="text-xs text-zinc-500">{'replace' in undo.at(-1)! ? 'Z undoes the replace' : 'reset' in undo.at(-1)! ? 'Z undoes the reset' : 'Z undoes the last settle'}</span>}
          {editing && (
            <button className="btn text-xs text-red-300" onClick={() => void del()}>
              Delete batch
            </button>
          )}
          <button className={`btn text-xs ${editing ? 'btn-primary' : ''}`} onClick={() => setEditing((e) => !e, 'quiet')} data-testid="edit-toggle">
            {editing ? 'Done' : 'Edit'}
          </button>
        </span>
      </div>
      {tab === 'board' && <Board batch={batch} save={save} scheme={scheme!} steps={boardSteps} setSteps={setBoardSteps} showPPs={() => setTab('build')} />}
      {tab === 'legs' && (
        <LegsView batch={batch} groups={groups} editing={editing} save={save} selected={selected} select={setSelected} settle={settle} annotating={annotating} setAnnotating={setAnnotating} annotate={annotate} showTickets={(legId) => { setLegFilter(legId); setTab('tickets'); }} scheme={scheme!} replace={setReplacing} voiding={voiding} setVoiding={setVoiding} voidParts={voidParts} resetResults={resetResults} picked={picked} setPicked={setPicked} />
      )}
      {tab === 'tickets' && <TicketsView batch={batch} editing={editing} save={save} legFilter={legFilter} setLegFilter={setLegFilter} />}
      {tab === 'build' && (
        <Builder
          batch={batch}
          save={save}
          scheme={scheme!}
          editPool={() => {
            setTab('legs');
            setEditing(true, 'quiet');
          }}
        />
      )}
      {tab === 'stats' && <BatchStats batch={batch} />}
      {extraTabs.map((t) => tab === t.id && <Fragment key={t.id}>{t.render(batch, editing)}</Fragment>)}
      {replacingLeg && <ReplaceLeg key={replacingLeg.id} batch={batch} leg={replacingLeg} onClose={() => setReplacing(null)} onSave={(r) => saveReplace(replacingLeg, r)} />}
    </div>
  );
}

/** The system the PPs were built with: legs per PP of each tier, "3 mjmj → 1 mj → 2 shot". */
function BatchSystem({ batch }: { batch: PPBatch }) {
  const sys = batchSystem(batch);
  if (!sys.length) return null;
  const n = (g: (typeof sys)[number]) => (g.min === g.max ? `${g.max}` : `${g.min}–${g.max}`);
  return (
    <div className="flex flex-wrap items-baseline gap-x-1.5 text-sm text-zinc-400" data-testid="batch-system" title={`Legs of each tier on every PP. In the pool: ${sys.map((g) => `${g.pool} ${g.tier.name}`).join(', ')}`}>
      {sys.map((g, i) => (
        <span key={g.tier.id || '-'} className="whitespace-nowrap">
          {i > 0 && <span className="mr-1.5 text-zinc-600">→</span>}
          <span className="font-semibold tabular-nums text-zinc-100">{n(g)}</span> <span title={g.tier.name}>{g.short}</span>
          <span className="text-xs text-zinc-600"> /{g.pool}</span>
        </span>
      ))}
      <span className="ml-1 text-xs text-zinc-500">per PP</span>
    </div>
  );
}

function Header({ batch, editing, save }:{ batch: PPBatch; editing: boolean; save(p: Partial<BatchInput>): unknown }) {
  const { suggestFor, listFor, lowestBets, batches, missions, notify } = useApp();
  const from = missionOfBatch(batch, missions, batches);
  const size = sizeOf(batch);
  // BT-133: a size has its own ceiling: say so when picking one changes it
  const changeSize = (next: PPSize) => {
    const patch = pickSize(batch, next, lowestBets, batches);
    void save(patch);
    const before = batch.ceiling ?? null;
    if ('ceiling' in patch && (patch.ceiling ?? null) !== before) notify(patch.ceiling != null ? `Cost ceiling now ${formatMoney(patch.ceiling, batch.money)}, as your last batch of this size` : `Cost ceiling of ${formatMoney(before!, batch.money)} turned off: your last batch of this size has none`);
  };
  const s = batchSummary(batch);
  const hits = tierHits(batch);
  const over = overCeiling(batch);
  const pm = profitMoney(batch.money);
  const mixed = isMixed(batch);
  return (
    <div className="space-y-2">
      <div className="text-xs text-zinc-500">
        <Link href="/pp" className="hover:text-white">
          PP
        </Link>{' '}
        ›
      </div>
      {editing ? (
        <div className="card grid grid-cols-2 items-end gap-3 p-3 md:grid-cols-4 xl:grid-cols-8" data-testid="batch-fields">
          <Commit key={`Name-${batch.name}`} label="Name" value={batch.name} onSave={(v) => save({ name: v || batch.name })} />
          <Commit key={`Placed date-${formatDate(batch.placedDate)}`} label="Placed date" value={formatDate(batch.placedDate)} date onSave={(v) => save({ placedDate: parseDateInput(v) ?? batch.placedDate })} />
          <Commit key={`Book-${batch.book}`} label="Book" value={batch.book} openList={() => listFor('book')} suggest={(q) => suggestFor('book', q)} onSave={(v) => save(moveBook(batch, v, lowestBets))} />
          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-xs text-zinc-400">Size</span>
            <SizeSelect value={size} onChange={changeSize} />
          </label>
          <Commit key={`${stakeLabel(size)}-${String(batch.stake)}`} label={stakeLabel(size)} value={String(batch.stake)} onSave={(v) => parseNumber(v) != null && save(typeStake(batch, parseNumber(v)!))} />
          <Commit key={`Target odds-${String(batch.targetOdds)}`} label="Target odds" value={String(batch.targetOdds)} onSave={(v) => save({ targetOdds: parseNumber(v) ?? batch.targetOdds })} />
          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-xs text-zinc-400">Money</span>
            <MoneySelect value={batch.money} onChange={(m) => save(pickMoney(batch, m))} />
          </label>
          <Commit key={`Notes-${batch.notes}`} label="Notes" value={batch.notes} onSave={(v) => save({ notes: v })} />
        </div>
      ) : (
        <div>
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h1 className="text-2xl font-bold [overflow-wrap:anywhere]">{batch.name}</h1>
            <SizeTag batch={batch} />
            <BatchSystem batch={batch} />
          </div>
          <p className="text-sm text-zinc-400">
            {formatDate(batch.placedDate)} · {batch.book || 'no book'} · <StakePer batch={batch} /> · target {formatOdds(batch.targetOdds, 2)}
            {batch.notes && <span className="text-zinc-500"> · {batch.notes}</span>}
          </p>
          {from && (
            <p className="text-sm text-zinc-400 [overflow-wrap:anywhere]" data-testid="batch-mission">
              Bonus from mission: <span className="text-zinc-200">{from.task}</span> ({formatMoney(from.rewardAmount, from.rewardMoney)}{from.hypoBonus && ' bonus'})
            </p>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-400" data-testid="batch-summary">
        <span>
          PPs <b className="text-zinc-100">{s.tickets}</b>
        </span>
        <span>
          Won <b className="text-emerald-400" data-testid="sum-won">{s.won}</b>
        </span>
        <span>
          Alive <b className="text-zinc-100" data-testid="sum-alive">{s.alive}</b>
          {s.oneAway > 0 && <span className="text-amber-300"> ({s.oneAway} one leg away)</span>}
        </span>
        <span>
          Dead <b className="text-red-400" data-testid="sum-dead">{s.dead}</b>
        </span>
        <span>
          Staked <b className={MONEY_TEXT[batch.money] || 'text-zinc-100'}>{formatMoney(s.staked, batch.money)}</b>
          {mixed && (
            <span data-testid="staked-split">
              {' '}
              · bonus <b className={MONEY_TEXT[bonusMoney(batch)]}>{formatMoney(s.stakedBonus, bonusMoney(batch))}</b> · yours <b className="text-zinc-100">{formatMoney(s.stakedOwn, batch.money)}</b>
            </span>
          )}
          {over && (
            <span className="text-amber-300" data-testid="over-ceiling-note">
              {' '}
              · all {s.tickets} PPs cost {formatMoney(over.total, batch.money)}{mixed ? ' of your own' : ''}, {formatMoney(over.over, batch.money)} over {batch.bonus != null ? "what you'd add" : 'your ceiling'}
            </span>
          )}
        </span>
        <span>
          Returned <b className="text-zinc-100" data-testid="sum-returned">{formatMoney(s.returned, pm)}</b>
        </span>
        <span>
          Profit <b className={s.profit > 0 ? 'text-emerald-400' : s.profit < 0 ? 'text-red-400' : 'text-zinc-300'} data-testid="sum-profit">{formatMoney(s.profit, pm, true)}</b>
        </span>
        {(batch.money === 'bonus' || mixed) && (
          <span title="Real money won / bonus spent" data-testid="sum-converted">
            Bonus converted <b className="text-amber-300">{formatPercent(s.converted)}</b>
            {mixed && s.converted != null && ` (${formatMoney(s.bonusWon, pm)})`}
          </span>
        )}
        {hits.length > 0 && (
          <div className="flex basis-full flex-wrap items-baseline gap-x-5 gap-y-1" data-testid="tier-hits" title="Legs won out of legs won or lost, each leg counted once. Void legs do not count.">
            <span className="text-zinc-500">Legs won</span>
            {hits.map((h) => (
              <span key={h.key} data-testid="tier-hit">
                {h.label} <b className="tabular-nums text-zinc-100">{h.rate}</b>
                {h.left > 0 && <span className="text-[11px] text-zinc-500"> · {h.left} left</span>}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** A field that saves when it loses focus or on Enter. */
function Commit({ label, value, onSave, suggest, openList, date }: { label: string; value: string; onSave(v: string): unknown; suggest?(q: string): string[]; openList?(): string[]; date?: boolean }) {
  const [v, setV] = useState(value);
  const commit = () => v.trim() !== value.trim() && onSave(v.trim());
  return (
    <label className="flex min-w-0 flex-col gap-1" onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()}>
      <span className="text-xs text-zinc-400">{label}</span>
      {suggest ? <Autocomplete value={v} onChange={setV} openList={openList} getSuggestions={suggest} aria-label={label} /> : date ? <DateField value={v} onChange={setV} onStep={onSave} aria-label={label} /> : <input className="field" value={v} onChange={(e) => setV(e.target.value)} aria-label={label} />}
    </label>
  );
}

interface LegsProps {
  batch: PPBatch;
  groups: ReturnType<typeof legsByTier>;
  editing: boolean;
  save(p: Partial<BatchInput>): unknown;
  selected: string | null;
  select(id: string | null): void;
  settle(leg: PPLeg, r: PPLegResult, fromPill?: boolean): void;
  annotating: string | null;
  setAnnotating(id: string | null): void;
  annotate(leg: PPLeg, p: Pick<PPLeg, 'actual' | 'note'>): void;
  showTickets(legId: string): void;
  scheme: BatchScheme;
  replace(legId: string): void;
  voiding: string | null;
  setVoiding(id: string | null): void;
  voidParts(leg: PPLeg, flags: boolean[], price: number | null): void;
  resetResults(): void;
  picked: string[];
  setPicked(keys: string[]): void;
}

/** A settled leg's result: click it to change (Pending / Won / Lost / Void), as the result pill on the Bets page. */
function LegResultPill({ result, onPick }: { result: PPLegResult; onPick(r: PPLegResult): void }) {
  const [open, setOpen] = useState(false);
  const label = (r: PPLegResult) => r[0]!.toUpperCase() + r.slice(1);
  if (open)
    return (
      <select
        autoFocus
        className="field w-24 py-0.5 text-xs"
        aria-label="Leg result"
        defaultValue={result}
        onClick={(e) => e.stopPropagation()}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') setOpen(false);
        }}
        onChange={(e) => {
          setOpen(false);
          onPick(e.target.value as PPLegResult);
        }}
      >
        {(['pending', 'won', 'lost', 'void'] as const).map((r) => (
          <option key={r} value={r}>
            {label(r)}
          </option>
        ))}
      </select>
    );
  return (
    <button
      className={`rounded-full px-2 py-0.5 text-xs font-medium hover:brightness-125 ${RESULT_PILL[result]}`}
      title="Click to change"
      data-testid="leg-result"
      onClick={(e) => {
        e.stopPropagation();
        setOpen(true);
      }}
    >
      {label(result)}
    </button>
  );
}

function LegsView({ batch, groups, editing, save, selected, select, settle, annotating, setAnnotating, annotate, showTickets, scheme, replace, voiding, setVoiding, voidParts, resetResults, picked, setPicked }: LegsProps) {
  const { bets } = useApp();
  const logged = useMemo(() => new Map(batch.legs.map((l) => [l.id, betsOnLeg(bets, batch.id, l)])), [bets, batch]);
  // BT-136: ticks on legs settled, voided or removed since no longer count
  const shown = groups.flatMap((g) => g.legs);
  const ticks = shown.flatMap(legPicks).filter((p) => picked.includes(pickKey(p)));
  const ticked = new Set(ticks.map(pickKey));
  const tick = (ps: Pick1[], on: boolean) => {
    const keys = ps.map(pickKey);
    setPicked([...[...ticked].filter((k) => !keys.includes(k)), ...(on ? keys : [])]);
  };
  const use = useMemo(() => legUse(batch), [batch]);
  const [edit, setEdit] = useState<string | null>(null);
  const tierName = new Map(batch.tiers.map((t) => [t.id, t.name]));
  const removeLeg = (leg: PPLeg) => {
    const on = use.get(leg.id)?.on ?? 0;
    if (on && !window.confirm(`Remove "${leg.selection}"? It is on ${on} PPs: it is taken off them (a PP left with no legs is deleted).`)) return;
    void save({
      legs: batch.legs.filter((l) => l.id !== leg.id),
      tickets: batch.tickets.map((t) => ({ ...t, legIds: t.legIds.filter((x) => x !== leg.id) })).filter((t) => t.legIds.length),
    });
  };
  return (
    <div className="space-y-3">
      {/* on the left: away from W / L / V and "Delete batch" */}
      {resetCounts(batch.legs).settled > 0 && (
        <button className="btn text-xs" title="Every leg of this batch back to pending" onClick={resetResults} data-testid="reset-results">
          Reset results
        </button>
      )}
      {editing && <TierEditor batch={batch} save={save} />}
      {editing && <ShotPlanner batch={batch} scheme={scheme} />}
      {editing && <LegForm batch={batch} onSave={(leg) => void save({ legs: [...batch.legs, leg] })} />}
      {!batch.legs.length && <p className="py-6 text-center text-sm text-zinc-500">No legs yet. {editing ? 'Add the pool above.' : 'Press Edit to add the pool.'}</p>}
      <PickBar batch={batch} legs={shown} picks={ticks} onClear={() => setPicked([])} />
      {groups.map(
        (g) =>
          g.legs.length > 0 && (
            <section key={g.tier.id || 'none'} className="card px-2 pb-1" data-testid="tier-group" data-tier={g.tier.name}>
              <h2 className="px-1 py-2 text-sm font-semibold text-zinc-200">
                {g.tier.name} <span className="font-normal text-zinc-500">· {g.legs.length} {g.legs.length === 1 ? 'leg' : 'legs'}</span>
              </h2>
              <table className="w-full table-fixed text-sm">
                <colgroup>
                  <col />
                  <col className="w-[72px] slim:w-[52px]" />
                  <col className="w-[170px] half:w-[130px] slim:w-[74px]" />
                  <col className="w-[260px] slim:w-[136px]" />
                </colgroup>
                <tbody>
                  {g.legs.map((l) => {
                    const u = use.get(l.id)!;
                    const can = legPicks(l);
                    if (edit === l.id)
                      return (
                        <tr key={l.id}>
                          <td colSpan={4} className="py-1">
                            <LegForm
                              batch={batch}
                              leg={l}
                              onSave={(leg) => {
                                const legs = batch.legs.map((x) => (x.id === l.id ? leg : x));
                                // the builder never puts two legs from one game on a PP; an edited leg can, so it asks first
                                const clashes = sameGameClashes({ legs, tickets: batch.tickets }, leg.id);
                                if (clashes.length && !window.confirm(`Same game on one PP: ${clashText(clashes)}.\n\nSave anyway? The PPs stay as they are and are marked "same game".`)) return;
                                void save({ legs });
                                setEdit(null);
                              }}
                              onCancel={() => setEdit(null)}
                            />
                          </td>
                        </tr>
                      );
                    return (
                      <Fragment key={l.id}>
                        <tr
                          className="group border-t border-zinc-900 hover:bg-zinc-900/50 data-[selected]:bg-emerald-500/[0.07]"
                          data-testid="pp-leg"
                          data-leg-id={l.id}
                          data-result={l.result}
                          data-selected={selected === l.id || undefined}
                          onClick={() => select(l.id)}
                        >
                          <td className={`px-2 py-1.5 align-top ${RESULT_EDGE[l.result]}`}>
                            <div className="flex flex-wrap items-baseline gap-x-1.5">
                              {can.length > 0 && <PickBox on={can.every((p) => ticked.has(pickKey(p)))} some={can.some((p) => ticked.has(pickKey(p)))} label={`Pick ${l.selection || 'leg'}`} onChange={(on) => tick(can, on)} />}
                              <span className="font-semibold text-zinc-100 [overflow-wrap:anywhere]" data-testid="leg-selection">
                                {l.selection ? <LegName leg={l} /> : '(no selection)'}
                              </span>
                              {l.actual && <span className="text-zinc-400" data-testid="leg-actual">→ {l.actual}</span>}
                              <span className="rounded bg-sky-500/10 px-1 text-[10px] font-bold uppercase leading-4 tracking-wide text-sky-300">{tierName.get(l.tier) ?? 'No tier'}</span>
                              {l.parts.length > 0 && (
                                <span className="rounded bg-violet-500/15 px-1 text-[10px] font-bold uppercase leading-4 tracking-wide text-violet-300" data-testid="leg-combo">
                                  combo · {l.parts.length}
                                </span>
                              )}
                              {u.decides > 0 && l.result === 'pending' && (
                                <span className="rounded bg-amber-500/15 px-1 text-[10px] font-bold uppercase leading-4 tracking-wide text-amber-300" data-testid="decides" title="The last pending leg of these PPs: its result decides them">
                                  decides {u.decides} {u.decides === 1 ? 'PP' : 'PPs'}
                                </span>
                              )}
                              <BetMark on={logged.get(l.id) ?? []} />
                            </div>
                            <div className="text-[11px] leading-5 text-zinc-500 [overflow-wrap:anywhere]">
                              {l.parts.length ? (
                                <span data-testid="leg-parts">{l.parts.map((x, i) => { const about = [displayGame(x.game, x.sport), x.sport, x.date && formatShortDate(x.date)].filter(Boolean).join(' · '); const text = `${x.selection} @ ${formatOdds(x.odds, 2)}${about ? ` (${about})` : ''}`; return <Fragment key={i}>{i > 0 && ' · '}{l.result === 'pending' && !x.void && <><PickBox on={ticked.has(pickKey({ leg: l.id, part: i }))} label={`Pick part ${x.selection || i + 1}`} onChange={(on) => tick([{ leg: l.id, part: i }], on)} />{' '}</>}{x.void ? <><s>{text}</s> void</> : text}</Fragment>; })}</span>
                              ) : (
                                [displayGame(l.game, l.sport), l.sport, l.market].filter(Boolean).join(' · ')
                              )}
                              {l.note && <span className="italic text-zinc-400" data-testid="leg-note"> · {l.note}</span>}
                            </div>
                            {annotating === l.id && <LegAnnotator leg={l} onSave={(p) => { annotate(l, p); setAnnotating(null); }} onClose={() => setAnnotating(null)} />}
                            {voiding === l.id && <VoidChooser leg={l} onWhole={() => settle(l, 'void')} onParts={(flags, price) => voidParts(l, flags, price)} onClose={() => setVoiding(null)} />}
                          </td>
                          <td className="whitespace-nowrap px-2 py-1.5 text-right align-top tabular-nums text-zinc-200" data-testid="leg-odds">
                            {formatOdds(l.odds)}
                            {l.fullOdds != null && l.odds === partsOdds(liveParts(l.parts)) && <div className="text-[10px] text-zinc-500">estimated</div>}
                          </td>
                          <td className="whitespace-nowrap px-2 py-1.5 align-top text-xs text-zinc-400 slim:whitespace-normal">
                            <button className="text-left hover:text-white hover:underline" onClick={(e) => { e.stopPropagation(); showTickets(l.id); }} title="Show the PPs with this leg" data-testid="leg-use">
                              on {u.on} {u.on === 1 ? 'PP' : 'PPs'} · {u.alive} alive
                            </button>
                          </td>
                          <td className="whitespace-nowrap px-2 py-1 text-right align-top">
                            <span className="inline-flex items-center gap-0.5 slim:flex-wrap slim:justify-end">
                              {can.length > 0 && (
                                <span className="mr-5 slim:mr-0">
                                  <BetThis batch={batch} legs={[l]} what={l.selection || 'this leg'} />
                                </span>
                              )}
                              {l.result === 'pending' ? (
                                RESULT_KEYS.map(({ r, key, cls, label }) => (
                                  <button key={r} className={`rounded px-1.5 py-0.5 text-xs font-semibold ${cls}`} title={`${label} (${key})`} aria-label={`Mark ${label}`} onClick={(e) => { e.stopPropagation(); settle(l, r); }}>
                                    {key}
                                  </button>
                                ))
                              ) : (
                                <LegResultPill result={l.result} onPick={(r) => settle(l, r, true)} />
                              )}
                              {u.on > 0 && (l.result === 'pending' || l.result === 'void') && (
                                <button className="rounded px-1 py-0.5 text-sm leading-none text-zinc-400 hover:bg-zinc-800 hover:text-white" title="Replace this leg on its PPs (blocked, void, or its odds moved)" aria-label="Replace leg" onClick={(e) => { e.stopPropagation(); replace(l.id); }}>
                                  ⇄
                                </button>
                              )}
                              {editing && l.result !== 'pending' && (
                                <button className="rounded px-1 text-xs text-zinc-400 hover:text-white" title="Back to pending" aria-label="Back to pending" onClick={(e) => { e.stopPropagation(); settle(l, 'pending'); }}>
                                  ?
                                </button>
                              )}
                              <button className="rounded px-1 py-0.5 text-[11px] text-zinc-500 opacity-0 hover:text-white group-hover:opacity-100" title="Actual and note (T)" onClick={(e) => { e.stopPropagation(); select(l.id); setAnnotating(l.id); }}>
                                T
                              </button>
                              {editing && (
                                <>
                                  <button className="rounded px-1 text-xs text-zinc-400 hover:text-white" aria-label="Edit leg" title="Edit leg" onClick={(e) => { e.stopPropagation(); setEdit(l.id); }}>
                                    ✎
                                  </button>
                                  <button className="rounded px-1 text-xs text-red-300 hover:text-red-200" aria-label="Remove leg" title="Remove leg" onClick={(e) => { e.stopPropagation(); removeLeg(l); }}>
                                    ✕
                                  </button>
                                </>
                              )}
                            </span>
                          </td>
                        </tr>
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </section>
          ),
      )}
      {batch.legs.length > 0 && <p className="text-xs text-zinc-500">Keys: ↑ ↓ move · W L V settle · T actual and note · Z undo</p>}
    </div>
  );
}

/** BT-130: V on a combo asks: the whole leg, or which part(s), and the price the book gives for what is left. Esc closes. */
function VoidChooser({ leg, onWhole, onParts, onClose }: { leg: PPLeg; onWhole(): void; onParts(flags: boolean[], price: number | null): void; onClose(): void }) {
  const [flags, setFlags] = useState(leg.parts.map((x) => !!x.void));
  const [price, setPrice] = useState(leg.fullOdds ? String(leg.odds) : '');
  const [error, setError] = useState('');
  const some = flags.some(Boolean);
  const all = flags.every(Boolean);
  const estimate = partsOdds(leg.parts.filter((_, i) => !flags[i]));
  const save = () => {
    const p = price.trim() ? oddsFromText(price) : null;
    if (price.trim() && p == null) return setError('Odds must be above 1');
    onParts(flags, p);
  };
  return (
    <div
      role="group"
      aria-label="What is void"
      className="mt-1 flex flex-wrap items-center gap-2 text-xs"
      data-testid="void-chooser"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') onClose();
      }}
    >
      <span className="text-zinc-400">Void:</span>
      <button autoFocus type="button" className="btn py-0.5 text-xs" onClick={onWhole}>
        The whole leg
      </button>
      <span className="text-zinc-500">or only</span>
      {leg.parts.map((x, i) => (
        <button
          key={i}
          type="button"
          className={`chip ${flags[i] ? 'border-zinc-400 text-zinc-400 line-through' : ''}`}
          aria-pressed={flags[i]}
          onClick={() => {
            setFlags((f) => f.map((v, j) => (j === i ? !v : v)));
            // a price typed for other parts no longer fits
            setPrice('');
          }}
        >
          {x.selection}
        </button>
      ))}
      {some && !all && <OddsInput className="field w-24 py-0.5 text-xs" value={price} placeholder={`${estimate.toFixed(2)} est.`} onChange={setPrice} aria-label="Odds of the remaining parts" />}
      <button type="button" className="btn btn-primary py-0.5 text-xs" onClick={save} disabled={!some && !leg.parts.some((x) => x.void)}>
        Save
      </button>
      <button type="button" className="text-zinc-400 hover:text-white" onClick={onClose}>
        Cancel
      </button>
      {error && (
        <span role="alert" className="text-red-400">
          {error}
        </span>
      )}
    </div>
  );
}

/** T: what actually happened and his note on the leg. Enter saves, Esc closes. */
function LegAnnotator({ leg, onSave, onClose }: { leg: PPLeg; onSave(p: Pick<PPLeg, 'actual' | 'note'>): void; onClose(): void }) {
  const [actual, setActual] = useState(leg.actual);
  const [note, setNote] = useState(leg.note);
  return (
    <form
      className="mt-1 flex flex-wrap items-center gap-2"
      onClick={(e) => e.stopPropagation()}
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ actual: actual.trim(), note: note.trim() });
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <input autoFocus className="field w-40 py-0.5 text-xs" placeholder="actual: 11, 111-112" value={actual} onChange={(e) => setActual(e.target.value)} aria-label="Actual" />
      <input className="field min-w-0 flex-1 py-0.5 text-xs" placeholder="note: confidence, theory" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Leg note" />
      <button type="submit" className="btn py-0.5 text-xs">
        Save
      </button>
    </form>
  );
}

/** Tiers: rename, add a level ("Major 2"), remove an empty one. Ordered most confident first. */
function TierEditor({ batch, save }: { batch: PPBatch; save(p: Partial<BatchInput>): unknown }) {
  const add = () => {
    const majors = batch.tiers.filter((t) => /^major/i.test(t.name) && !/major-major/i.test(t.name)).length;
    const tier = { id: ppId('tier'), name: `Major ${majors + 1}` };
    // a new level goes before the last tier (PP shot)
    const at = Math.max(0, batch.tiers.length - 1);
    void save({ tiers: [...batch.tiers.slice(0, at), tier, ...batch.tiers.slice(at)] });
  };
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs" data-testid="tier-editor">
      <span className="text-zinc-500">Tiers:</span>
      {batch.tiers.map((t) => {
        const used = batch.legs.some((l) => l.tier === t.id);
        return (
          <span key={t.id} className="inline-flex items-center gap-0.5">
            <TierName key={t.name} value={t.name} onSave={(name) => void save({ tiers: batch.tiers.map((x) => (x.id === t.id ? { ...x, name } : x)) })} />
            {!used && batch.tiers.length > 1 && (
              <button className="px-1 text-zinc-500 hover:text-red-300" aria-label={`Remove tier ${t.name}`} onClick={() => void save({ tiers: batch.tiers.filter((x) => x.id !== t.id) })}>
                ✕
              </button>
            )}
          </span>
        );
      })}
      <button className="chip" onClick={add}>
        + Add level
      </button>
    </div>
  );
}

function TierName({ value, onSave }: { value: string; onSave(v: string): void }) {
  const [v, setV] = useState(value);
  const commit = () => v.trim() && v.trim() !== value && onSave(v.trim());
  return <input className="field w-32 py-0.5 text-xs" value={v} onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()} aria-label={`Tier name ${value}`} />;
}

type Filter = 'all' | 'alive' | 'one-away' | 'won' | 'dead';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'alive', label: 'Alive' },
  { id: 'one-away', label: 'One leg away' },
  { id: 'won', label: 'Won' },
  { id: 'dead', label: 'Dead' },
];
type Sort = 'number' | 'odds' | 'left';
const LEG_RESULT: Record<PPLegResult, string> = { pending: 'Pending', won: 'Won', lost: 'Lost', void: 'Void' };

/** BT-128: the Tickets tab shows cards instead of rows; remembered. */
const CARDS_KEY = 'bettracker:pp-cards';

const matches = (v: TicketView, f: Filter) => f === 'all' || (f === 'alive' ? isAlive(v.status) : v.status === f);

function TicketsView({ batch, editing, save, legFilter, setLegFilter }: { batch: PPBatch; editing: boolean; save(p: Partial<BatchInput>): unknown; legFilter: string | null; setLegFilter(id: string | null): void }) {
  const [filter, setFilter] = useView<Filter>('show', 'all');
  const [sort, setSort] = useView<Sort>('sort', 'number');
  const [edit, setEdit] = useState<string | 'new' | null>(null);
  const [cards, setCards] = useStoredFlag(CARDS_KEY);
  const views = useMemo(() => batch.tickets.map((t) => ticketView(t, batch)), [batch]);
  const shown = useMemo(() => {
    const list = views.filter((v) => matches(v, filter) && (!legFilter || v.ticket.legIds.includes(legFilter)));
    return [...list].sort((a, b) => (sort === 'odds' ? b.odds - a.odds : sort === 'left' ? a.left - b.left : 0) || a.ticket.number - b.ticket.number);
  }, [views, filter, sort, legFilter]);
  const leg = legFilter ? batch.legs.find((l) => l.id === legFilter) : undefined;
  const pm = profitMoney(batch.money);
  const clashes = useMemo(() => sameGameClashes(batch), [batch]);
  const clashOf = new Map(clashes.map((c) => [c.ticket.id, c]));
  const repeats = useMemo(() => shotPairRepeats(batch), [batch]);
  const key = useMemo(() => tierKey(batch), [batch]);
  const tierName = new Map(batch.tiers.map((t) => [t.id, t.name]));
  const repeatOn = (n: number) => repeats.filter((x) => x.numbers.includes(n));
  const { notify, startedLadders } = useApp();
  const ladders = useMemo(
    () =>
      new Map(
        batch.tickets.flatMap((t) => {
          const id = startedLadders.get(winKey({ kind: 'pp-win', batch: batch.id, ticket: t.id }));
          return id ? [[t.id, id] as const] : [];
        }),
      ),
    [batch, startedLadders],
  );
  // every PP of the batch (not only the filtered ones): HTML for apps that paste tables, plain text for the rest
  const copyTable = async () => {
    const text = batchTableText(batch);
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([batchTableHtml(batch)], { type: 'text/html' }) })]);
      } else await navigator.clipboard.writeText(text);
      notify(`Copied ${batch.tickets.length} PP${batch.tickets.length === 1 ? '' : 's'}`);
    } catch {
      notify('Could not copy to the clipboard', 'error');
    }
  };
  const saveTicket = (t: PPTicket) => {
    void save({ tickets: [...batch.tickets.filter((x) => x.id !== t.id), t].sort((a, b) => a.number - b.number) });
    setEdit(null);
  };
  // the parts of a PP the rows and the cards (BT-128) share
  const marks = (v: TicketView) => (
    <>
      {!v.ticket.placed && <div className="text-[10px] font-normal text-zinc-500">not placed</div>}
      {clashOf.has(v.ticket.id) && (
        <div className="text-[10px] font-normal text-amber-300" data-testid="ticket-same-game" title={clashText([clashOf.get(v.ticket.id)!])}>
          ⚠ same game
        </div>
      )}
      {repeatOn(v.ticket.number).length > 0 && (
        <div className="text-[10px] font-normal text-amber-300" data-testid="ticket-shot-repeat" title={repeatText(repeatOn(v.ticket.number))}>
          ⚠ shots repeat
        </div>
      )}
    </>
  );
  const mixed = isMixed(batch);
  /** BT-134: the stake in the money that paid it; where there are both kinds, which. */
  const stakeOf = (v: TicketView) => (
    <>
      <span className={MONEY_TEXT[v.money] || 'text-zinc-200'} data-testid="ticket-stake">
        {formatMoney(v.stake, v.money)}
      </span>
      {mixed && (
        <div className="text-[10px] text-zinc-500" data-testid="ticket-paid-by">
          {v.bonus ? 'bonus' : 'yours'}
        </div>
      )}
    </>
  );
  const payout = (v: TicketView) => (v.result === 'pending' ? formatMoney(v.potential, pm) : <span className={v.profit > 0 ? 'text-emerald-400' : v.profit < 0 ? 'text-red-400' : 'text-zinc-400'}>{formatMoney(v.profit, pm, true)}</span>);
  const status = (v: TicketView) => (
    <>
      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_PILL[v.status]}`} data-testid="ticket-status">
        {STATUS_LABEL[v.status]}
      </span>
      {v.status !== 'won' && v.status !== 'dead' && v.status !== 'void' && <div className="mt-0.5 text-[10px] text-zinc-500">{v.left} left</div>}
    </>
  );
  /** BT-136: the PP's pending legs as a real bet, at its own prices. */
  const betThis = (v: TicketView) => <BetThis batch={batch} legs={v.legs} what={v.legs.every((l) => l.result === 'pending') ? `PP ${v.ticket.number}'s legs` : `the pending legs of PP ${v.ticket.number}`} />;
  /** BT-137: a won PP starts a ladder, or opens the one it started (which stays when the win is gone). */
  const ladder = (v: TicketView) => {
    const id = ladders.get(v.ticket.id);
    return (id || ppPaid(v) != null) && <LadderButton batch={batch} view={v} ladderId={id} />;
  };
  const tools = (v: TicketView) => (
    <>
      <button className="rounded px-1 text-xs text-zinc-400 hover:text-white" aria-label={`Edit PP ${v.ticket.number}`} onClick={() => setEdit(v.ticket.id)}>
        ✎
      </button>
      <button className="rounded px-1 text-xs text-red-300" aria-label={`Delete PP ${v.ticket.number}`} onClick={() => window.confirm(`Delete PP ${v.ticket.number}?`) && void save({ tickets: batch.tickets.filter((t) => t.id !== v.ticket.id) })}>
        ✕
      </button>
    </>
  );
  /** BT-130: what the swapped-in legs replaced. */
  const was = (v: TicketView) =>
    wasText(v.ticket) && (
      <div className="mt-1 text-[11px] text-zinc-500 [overflow-wrap:anywhere]" data-testid="ticket-was">
        was {wasText(v.ticket)}
      </div>
    );
  const legProps = (l: PPLeg, v: TicketView) => ({
    title: `${legText(l)} @ ${formatOdds(l.odds)} · ${tierName.get(l.tier) ?? 'No tier'} · ${v.ticket.out?.includes(l.id) ? 'left out of this PP' : l.result} · click: the PPs with this leg`,
    onClick: () => setLegFilter(l.id),
    'data-testid': 'ticket-leg',
    'data-result': l.result,
    'data-tier': tierName.get(l.tier) ?? 'No tier',
  });
  const legTone = (l: PPLeg) => `rounded border-2 ${tierBorder(batch.tiers, l.tier)} ${CHIP[l.result]} ${legFilter === l.id ? 'ring-1 ring-sky-400 ring-offset-2 ring-offset-zinc-950' : ''} hover:brightness-125`;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => {
          const n = views.filter((v) => matches(v, f.id) && (!legFilter || v.ticket.legIds.includes(legFilter))).length;
          return (
            <button key={f.id} className={`chip text-sm ${filter === f.id ? 'border-emerald-500 bg-emerald-500/15 text-white' : ''}`} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label} <span className="text-zinc-500">{n}</span>
            </button>
          );
        })}
        {leg && (
          <span className="chip border-sky-500 text-sky-200" data-testid="leg-filter">
            with {leg.selection}
            <button className="ml-1 text-sky-300 hover:text-white" aria-label="Clear the leg filter" onClick={() => setLegFilter(null)}>
              ✕
            </button>
          </span>
        )}
        <label className="ml-auto flex items-center gap-1.5 text-xs text-zinc-400">
          Sort
          <select className="field w-32 py-0.5 text-xs" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort tickets">
            <option value="number">Number</option>
            <option value="odds">Odds</option>
            <option value="left">Legs left</option>
          </select>
        </label>
        {batch.tickets.length > 0 && (
          <div role="group" aria-label="PP view" className="flex gap-1">
            {[false, true].map((c) => (
              <button key={String(c)} className={`chip text-sm ${cards === c ? 'border-emerald-500 bg-emerald-500/15 text-white' : ''}`} aria-pressed={cards === c} onClick={() => setCards(c)}>
                {c ? 'Cards' : 'Rows'}
              </button>
            ))}
          </div>
        )}
        {batch.tickets.length > 0 && (
          <button className="btn text-xs" onClick={copyTable} title="Every PP of this batch as a table, to paste and recheck later">
            Copy table
          </button>
        )}
        {editing && (
          <button className="btn text-xs" onClick={() => setEdit('new')}>
            + Add PP
          </button>
        )}
      </div>
      {clashes.length > 0 && (
        <p role="alert" className="rounded-md border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-xs text-amber-200" data-testid="same-game-warning">
          ⚠ Two legs from the same game on one PP: {clashText(clashes)}. Check with the book that it took them (or swap a leg).
        </p>
      )}
      {repeats.length > 0 && (
        <p role="alert" className="rounded-md border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-xs text-amber-200" data-testid="shot-repeat-warning">
          ⚠ Two {batch.tiers.at(-1)?.name ?? 'PP shot'}s share one PP at most, but these are together on more: {repeatText(repeats)}.
        </p>
      )}
      {edit && (
        <TicketEditor
          batch={batch}
          ticket={edit === 'new' ? undefined : batch.tickets.find((t) => t.id === edit)}
          onSave={saveTicket}
          onCancel={() => setEdit(null)}
        />
      )}
      {key.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400" data-testid="tier-key">
          <span className="text-zinc-500">Leg borders:</span>
          {key.map(({ tier, border }) => (
            <span key={tier.id} className="inline-flex items-center gap-1.5" data-testid="tier-key-item" data-tier={tier.name}>
              <span aria-hidden className={`h-3.5 w-5 rounded border-2 ${border}`} />
              {tier.name}
            </span>
          ))}
        </div>
      )}
      {cards && shown.length > 0 ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,270px),1fr))] items-start gap-3" data-testid="ticket-cards">
          {shown.map((v) => (
            <article key={v.ticket.id} className="card space-y-2 p-3 text-sm" aria-label={`PP ${v.ticket.number}`} data-testid="ticket-card" data-number={v.ticket.number} data-status={v.status}>
              <div className="flex items-start justify-between gap-2">
                <div className="font-semibold text-zinc-200">
                  PP {v.ticket.number}
                  {marks(v)}
                </div>
                <div className="flex items-start gap-1">
                  <div className="space-y-1 text-right">
                    {status(v)}
                    <div>{betThis(v)}</div>
                    <div>{ladder(v)}</div>
                  </div>
                  {editing && <div className="whitespace-nowrap">{tools(v)}</div>}
                </div>
              </div>
              <div className="space-y-1">
                {v.legs.map((l) => (
                  <button key={l.id} className={`flex w-full items-baseline gap-2 px-2 py-0.5 text-left text-xs ${legTone(l)}`} {...legProps(l, v)}>
                    <span className="min-w-0 flex-1 break-words">
                      <LegName leg={l} />
                    </span>
                    <span className="shrink-0 tabular-nums">{formatOdds(l.odds, 2)}</span>
                    <span className="w-12 shrink-0 text-right text-[10px]">{LEG_RESULT[l.result]}</span>
                  </button>
                ))}
                {was(v)}
              </div>
              <dl className="grid grid-cols-3 gap-2 border-t border-zinc-800 pt-2 tabular-nums">
                <div>
                  <dt className="text-[11px] text-zinc-500">Odds</dt>
                  <dd className="text-zinc-200" data-testid="ticket-odds">
                    {formatOdds(v.odds, 2)}
                    <div className="text-[10px] text-zinc-500">{v.estimated ? 'estimated' : 'book’s price'}</div>
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-zinc-500">Stake</dt>
                  <dd>{stakeOf(v)}</dd>
                </div>
                <div className="text-right">
                  <dt className="text-[11px] text-zinc-500">{v.result === 'pending' ? 'Potential' : 'Profit'}</dt>
                  <dd className="text-zinc-300" data-testid="ticket-potential">
                    {payout(v)}
                  </dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
      ) : (
        <section className="card px-2">
          {shown.length === 0 ? (
            <p className="py-8 text-center text-sm text-zinc-500">{batch.tickets.length ? 'No PPs match.' : editing ? 'No PPs yet: add them with “+ Add PP”.' : 'No PPs yet. Press Edit to add them.'}</p>
          ) : (
            <table className="w-full table-fixed text-sm" data-testid="tickets">
              <colgroup>
                <col className="w-16 slim:w-12" />
                <col />
                <col className="w-[88px] slim:w-[66px]" />
                <col className="w-[100px] slim:w-[82px]" />
                <col className="w-[120px] slim:w-[86px]" />
                <col className="w-[120px] slim:w-[96px]" />
                {editing && <col className="w-16 slim:w-14" />}
              </colgroup>
              <thead>
                <tr className="text-left text-[11px] text-zinc-500">
                  <th className="px-2 py-2 font-medium">PP</th>
                  <th className="px-2 py-2 font-medium">Legs</th>
                  <th className="px-2 py-2 text-right font-medium">Odds</th>
                  <th className="px-2 py-2 text-right font-medium">Stake</th>
                  <th className="px-2 py-2 text-right font-medium">Potential</th>
                  <th className="px-2 py-2 font-medium">Status</th>
                  {editing && <th />}
                </tr>
              </thead>
              <tbody>
                {shown.map((v) => (
                  <tr key={v.ticket.id} className="border-t border-zinc-900 align-top" data-testid="ticket" data-number={v.ticket.number} data-status={v.status}>
                    <td className="px-2 py-1.5 font-semibold text-zinc-200">
                      PP {v.ticket.number}
                      {marks(v)}
                    </td>
                    <td className="px-2 py-1.5">
                      <div className="flex flex-wrap gap-1">
                        {v.legs.map((l) => (
                          <button key={l.id} className={`px-1.5 text-[11px] leading-5 ${legTone(l)}`} {...legProps(l, v)}>
                            <LegName leg={l} />
                          </button>
                        ))}
                      </div>
                      {was(v)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-zinc-200" data-testid="ticket-odds">
                      {formatOdds(v.odds, 2)}
                      {v.estimated && <div className="text-[10px] text-zinc-500">estimated</div>}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">{stakeOf(v)}</td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-zinc-300" data-testid="ticket-potential">
                      {payout(v)}
                    </td>
                    <td className="px-2 py-1.5">
                      {status(v)}
                      <div className="mt-1">{betThis(v)}</div>
                      <div className="mt-1">{ladder(v)}</div>
                    </td>
                    {editing && (
                      <td className="whitespace-nowrap px-1 py-1.5 text-right">
                        {tools(v)}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </div>
  );
}

/** A PP by hand: pick its legs from the pool; the book's price and whether it is placed are optional. */
function TicketEditor({ batch, ticket, onSave, onCancel }: { batch: PPBatch; ticket?: PPTicket; onSave(t: PPTicket): void; onCancel(): void }) {
  // a new PP starts with the Major-majors, one per game
  const [legIds, setLegIds] = useState<string[]>(ticket?.legIds ?? mmGroups(batch.legs, batch.tiers).map((g) => g[0]!.id));
  const [odds, setOdds] = useState(ticket?.oddsOverride != null ? String(ticket.oddsOverride) : '');
  const [placed, setPlaced] = useState(ticket?.placed ?? true);
  const [stake, setStake] = useState(ticket ? String(ticketStake(ticket, batch)) : '');
  // BT-134: on the bonus or his own; a PP not placed yet keeps what a win brings in
  const [bonus, setBonus] = useState(!!ticket?.bonus);
  const pickBonus = (on: boolean) => {
    setBonus(on);
    if (ticket && !ticket.placed) setStake(String(ticketStake(payWith(ticket, batch, on), batch)));
  };
  const [error, setError] = useState('');
  const groups = legsByTier({ ...batch, tickets: [] });
  // BT-130: at this PP's own prices, without the legs left out of it
  const estimate = ticketLegs({ ...(ticket ?? { id: '', number: 0, placed: true, oddsOverride: null, stake: null }), legIds }, batch.legs.filter((l) => !ticket?.out?.includes(l.id))).reduce((p, l) => p * l.odds, 1);
  const legOf = (id: string) => batch.legs.find((l) => l.id === id);
  // empty stake: what pays the same as the batch's other PPs at this price (never under what the size allows)
  const price = (odds.trim() ? oddsFromText(odds) : null) ?? estimate;
  const suggested = suggestStake(price, { ...batch, tickets: batch.tickets.filter((x) => x.id !== ticket?.id) }, bonus || batch.money === 'bonus');
  // picking a leg takes out any other leg from its game: two legs from the same game are never on one PP
  const toggle = (id: string) =>
    setLegIds((ids) => {
      if (ids.includes(id)) return ids.filter((x) => x !== id);
      const l = legOf(id);
      return [...ids.filter((x) => !(l && legOf(x) && sameGame(l, legOf(x)!))), id];
    });
  const submit = () => {
    if (!legIds.length) return setError('Pick at least one leg');
    const picked = legIds.map(legOf).filter((l): l is PPLeg => !!l);
    if (picked.some((a, i) => picked.some((b, j) => j > i && sameGame(a, b)))) return setError('Two legs from the same game cannot be on one PP');
    const ov = odds.trim() ? oddsFromText(odds) : null;
    if (odds.trim() && ov == null) return setError('Odds must be above 1');
    const st = stake.trim() ? parseNumber(stake) : suggested;
    if (st == null || st <= 0) return setError('Stake must be above 0');
    const order = batch.legs.map((l) => l.id);
    const { bonus: _was, ...kept } = ticket ?? {};
    void _was;
    const t: PPTicket = { ...kept, ...(bonus ? { bonus: true } : {}), id: ticket?.id ?? ppId('pp'), number: ticket?.number ?? nextNumber(batch.tickets), legIds: [...legIds].sort((a, b) => order.indexOf(a) - order.indexOf(b)), placed, oddsOverride: ov, stake: st };
    const same = batch.tickets.find((x) => x.id !== t.id && x.legIds.length === t.legIds.length && x.legIds.every((id) => t.legIds.includes(id)));
    if (same && !window.confirm(`PP ${same.number} has exactly these legs. Save anyway?`)) return;
    onSave(t);
  };
  return (
    <form
      className="card space-y-2 p-3"
      aria-label={ticket ? `Edit PP ${ticket.number}` : 'New PP'}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}
    >
      <div className="text-sm font-semibold">{ticket ? `PP ${ticket.number}` : `New PP ${nextNumber(batch.tickets)}`}</div>
      {groups.map((g) => (
        <div key={g.tier.id} className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="w-24 shrink-0 text-zinc-500">{g.tier.name}</span>
          {g.legs.map((l) => (
            <label key={l.id} className={`chip cursor-pointer ${legIds.includes(l.id) ? 'border-emerald-500 bg-emerald-500/15 text-white' : ''}`}>
              <input type="checkbox" className="sr-only" checked={legIds.includes(l.id)} onChange={() => toggle(l.id)} aria-label={`Leg ${l.selection}`} />
              {l.selection} <span className="text-zinc-500">{formatOdds(l.odds, 2)}</span>
            </label>
          ))}
        </div>
      ))}
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <span className="text-zinc-400">
          {legIds.length} legs · estimated <b className="text-zinc-100">{formatOdds(estimate, 2)}</b>
        </span>
        <L label="Book's odds (optional)">
          <OddsInput value={odds} onChange={setOdds} aria-label="PP odds" className="field w-28" />
        </L>
        <L label="Stake">
          <input className="field w-24" inputMode="decimal" value={stake} placeholder={suggested.toFixed(2)} onChange={(e) => setStake(e.target.value)} aria-label="PP stake" />
        </L>
        <label className="flex items-center gap-1.5 pb-1.5 text-zinc-300">
          <input type="checkbox" checked={placed} onChange={(e) => setPlaced(e.target.checked)} aria-label="Placed" />
          Placed
        </label>
        {isMixed(batch) && (
          <label className="flex items-center gap-1.5 pb-1.5 text-zinc-300">
            <input type="checkbox" checked={bonus} onChange={(e) => pickBonus(e.target.checked)} aria-label="On the bonus" />
            On the bonus
          </label>
        )}
        <span className="ml-auto flex gap-1">
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Save PP
          </button>
        </span>
      </div>
      {error && (
        <p role="alert" className="text-xs text-red-400">
          {error}
        </p>
      )}
    </form>
  );
}
