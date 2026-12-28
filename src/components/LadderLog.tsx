'use client';

// BT-139: the Ladders page's Log. BT-241: it is about the ladder alive: at the left its money, its rungs, its climb and Take, at
// the right its next rung to type (NextRung); under both the finished ones, a line each, and the record. The rows, their
// buttons and the keys are the Bets log's own (BetTable, useSettle, useRollover).

import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { hadItWon } from '@/lib/ladderAfter';
import { climbDefault } from '@/lib/ladderClimb';
import { ladderGroups, ladderItems, ladderRecord, LADDER_FROM_LABEL, isPlaying, type LadderItem, type LadderTally } from '@/lib/ladderLog';
import { formatMoney, profitMoney, type MoneyScope } from '@/lib/money';
import { chainPill } from '@/lib/cards';
import { canCancel } from '@/lib/ladderCancel';
import { CANCEL_TITLE, CancelledList } from './CancelledLadders';
import { rungNames } from '@/lib/dutchName';
import { LadderLinks } from './LadderLinks';
import { seedParts, startingSeeds } from '@/lib/ladderSeed';
import type { RungPays } from '@/lib/nextRung';
import { ridesNow } from '@/lib/rollover';
import { MONEY_SCOPE_LABEL } from '@/lib/scope';
import { MONEY_TEXT } from './moneyStyle';
import { TONE_BADGE } from './tone';
import { formatDate } from '@/lib/dates';
import { SETTLE_KEYS } from '@/lib/settle';
import { formatPercent } from '@/lib/stats';
import { type DayGroup } from '@/lib/table';
import { asUnitBets, formatUnits } from '@/lib/units';
import { moveKey } from '@/lib/view';
import { useApp } from './AppProvider';
import { BetTable } from './BetTable';
import { useDescriptionControl } from './Description';
import { useFolds } from './useFolds';
import { LadderClimb } from './LadderClimb';
import { LadderReady } from './LadderReady';
import { useNamesApart } from './LadderMoney';
import { NewLadder, WaitingLadders } from './NewLadder';
import { NextRung } from './NextRung';
import { useMoneyScope, useUnitsView } from './Money';
import { useToggleNoBrainer } from './NoBrainer';
import { useRailRoom } from './railRoom';
import { isTyping } from './Shell';
import { Tile } from './Tile';
import { useRollover } from './useRollover';
import { useView } from './useView';
import { settleBetKey, settleChainKey, useSettle } from './useSettle';

/** Finished ladders shown before "Show all", so the record under them stays in reach. */
const FINISHED_SHOWN = 10;

/** BT-264: beside "Take". */
const CANCEL = 'shrink-0 rounded-lg border border-zinc-600 px-4 py-2 text-sm font-semibold text-zinc-200 hover:border-zinc-400 hover:text-white';

const keyOf = (x: LadderItem) => `rollover:${x.id}`;

/** Ladders as the bet table takes them: one group with no day heading, so each rung shows its own date. */
const asDays = (items: LadderItem[]): DayGroup[] =>
  items.length ? [{ date: '', flat: true, rows: items.map((x) => ({ kind: 'rollover', rolloverId: x.id, bets: x.bets })), count: 0, nets: [], record: { wins: 0, losses: 0, pending: 0 }, ends: [] }] : [];

export function LadderLog({ openSim }: { openSim(): void }) {
  const { bets, dutchNotes, names, loaded, form, dutchForm, moneyForm, notify, waitingLadders, cancelLadderSeed } = useApp();
  const namesOf = useNamesApart();
  const [scope] = useMoneyScope();
  const items = useMemo(() => ladderItems(bets, scope), [bets, scope]);
  const anywhere = useMemo(() => items.length > 0 || ladderItems(bets).length > 0, [items, bets]);
  const playing = useMemo(() => items.filter(isPlaying), [items]);
  const finished = useMemo(() => items.filter((x) => !isPlaying(x)), [items]);

  // "View ladder" on a dutch and the mark on a PP open one here: /ladders?sel=rollover:<id>
  const sel = useSearchParams().get('sel');
  // BT-163: kept with the page's view, for the address it was picked on: another ladder's link picks its own
  const [pick, setPick] = useView<{ sel: string | null; key: string | null } | null>('ladder', null);
  const picked = pick && (pick.sel === sel || !sel) ? pick.key : sel;
  const setPicked = (key: string | null) => setPick({ sel, key }, 'quiet');
  const find = (key: string | null) => (key ? items.find((x) => keyOf(x) === key || x.bets.some((b) => `bet:${b.id}` === key)) : undefined);
  const current = find(picked);
  const selected = current ? picked : null;
  // BT-154: a row picked by a right-click is under the mouse: scrolling to it would close its menu
  const stay = useRef<string | null>(null);
  const select = (k: string, here = false) => {
    stay.current = here ? k : null;
    pickRow(k);
  };
  useEffect(() => {
    if (selected && stay.current !== selected) document.querySelector(`[data-key="${selected}"]`)?.scrollIntoView({ block: 'nearest' });
    stay.current = null;
  }, [selected]);

  // BT-241: the ladder the page is about: the one picked, else the last one picked, else the newest
  const seeds = useMemo(() => startingSeeds(waitingLadders, bets), [waitingLadders, bets]);
  const alive = useMemo(() => [...playing.map((x) => ({ key: keyOf(x), item: x, seed: undefined })), ...seeds.map((s) => ({ key: `rollover:${s.id}`, item: undefined, seed: s }))], [playing, seeds]);
  const [last, setLast] = useView<string | null>('ladder-stage', null);
  const pickedKey = current ? keyOf(current) : picked;
  const stage = alive.find((x) => x.key === pickedKey) ?? alive.find((x) => x.key === last) ?? alive[0];
  /** Another row picked: the ladder on show stays the one it was, while the new pick is not one alive. */
  const pickRow = (key: string | null) => {
    if (stage) setLast(stage.key, 'quiet');
    setPicked(key);
  };
  // a finished one is open while it is the one picked, or by its own click
  const [opened, setOpened] = useView<string[]>('finished-open', []);
  // a ladder that starts while the page is open, whichever way, is the one shown (not the ones another money filter brings)
  const before = useRef<{ scope: MoneyScope; keys: Set<string> } | null>(null);
  useEffect(() => {
    if (!loaded) return;
    const was = before.current;
    // money that was here already (put in a ladder that died since, or back by an undo) starts nothing
    before.current = { scope, keys: new Set([...(was?.keys ?? []), ...alive.map((x) => x.key), ...waitingLadders.map((s) => `rollover:${s.id}`)]) };
    const fresh = was?.scope === scope && alive.find((x) => !was.keys.has(x.key));
    if (!fresh) return;
    // the finished one it was started from stays open
    if (pickedKey && !alive.some((x) => x.key === pickedKey)) setOpened((o) => (o.includes(pickedKey) ? o : [...o, pickedKey]), 'quiet');
    setPick({ sel, key: fresh.key }, 'quiet');
    setLast(fresh.key, 'quiet');
  }, [loaded, scope, alive, waitingLadders, pickedKey, sel, setPick, setLast, setOpened]);
  const [typed, setTyped] = useState<(RungPays & { of: string }) | null>(null);
  const stageKey = stage?.key;
  const onPays = useCallback((p: RungPays | null) => setTyped(p && stageKey ? { ...p, of: stageKey } : null), [stageKey]);

  const [all, setAll] = useView('all-finished', false);
  const showAll = all || (!!current && finished.indexOf(current) >= FINISHED_SHOWN);
  const shown = showAll ? finished : finished.slice(0, FINISHED_SHOWN);

  // a settled or undone ladder stays the selected one, wherever it is listed now
  const settle = useSettle({
    settled: (key) => {
      const x = find(key) ?? stage?.item;
      if (x && x !== current) setPicked(keyOf(x));
    },
    restored: setPicked,
  });
  const rollover = useRollover(settle);
  const toggleNoBrainer = useToggleNoBrainer();
  const { desc } = useDescriptionControl();
  const [adding, setAdding] = useState(false);
  const [annotating, setAnnotating] = useState<string | null>(null);

  // the keys its buttons name, as on the Bets page (Ctrl+Z is the app's own, Shell.tsx)
  const handler = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    handler.current = (e) => {
      if (adding || form || dutchForm || moneyForm || isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement | null)?.closest?.('[role=dialog], [role=menu]')) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const act = (fn: () => void) => {
        e.preventDefault();
        fn();
      };
      if (k === 'z') return act(settle.undo);
      if (k === 'ArrowDown' || k === 'ArrowUp') return act(() => pickRow(moveKey([...alive.flatMap((x) => (x.item ? [x.key] : [])), ...shown.map(keyOf)], current ? keyOf(current) : null, k === 'ArrowDown' ? 1 : -1)));
      if (k === 'Escape') return setPicked(null);
      if (!current || !selected) return;
      const rung = current.bets.find((b) => `bet:${b.id}` === selected);
      if (k === 't') act(() => setAnnotating(selected));
      else if (k === 'd') act(() => desc.toggle(selected, rung ? [rung] : current.bets));
      else if (k === 'a') act(() => rollover.addLeg(current.bets));
      else if (k === 'x') act(() => void toggleNoBrainer(rung ? [rung] : current.bets));
      else if (k in SETTLE_KEYS) act(() => (rung ? settleBetKey(settle, notify, rung, k) : settleChainKey(settle, notify, current.bets, k)));
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => handler.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const wide = useRailRoom();
  // BT-200: every rung as its main line only
  const folds = useFolds('ladders');

  if (!loaded) return <p className="py-10 text-center text-sm text-zinc-500">Loading…</p>;
  const table = { selected, select, settle, annotating, annotate: setAnnotating, rollover, desc, ladderLog: true };

  const show = (key: string) => {
    setPicked(key);
    setLast(key);
  };
  const rides = (x: (typeof alive)[number]) => (x.item ? ridesNow(x.item.summary)! : { amount: x.seed!.amount, money: x.seed!.money });
  const climbed = stage ? stage.item : (current ?? climbDefault(items));
  const summary = stage?.item?.summary;

  return (
    <div className="space-y-4" data-testid="ladder-log">
      <div className="flex flex-wrap items-center justify-end gap-4">
        {alive.length > 1 && (
          <div role="group" aria-label="Which ladder" className="mr-auto flex flex-wrap gap-1.5" data-testid="stage-switch">
            {alive.map((x) => {
              const { amount, money } = rides(x);
              return (
                <button key={x.key} type="button" aria-pressed={x === stage} className={`rounded-md border px-2.5 py-1 text-left text-xs ${x === stage ? 'border-indigo-400 bg-indigo-600/30 text-white' : 'border-zinc-700 text-zinc-300 hover:border-zinc-500 hover:text-white'}`} title={x.item ? rungNames(x.item.bets, dutchNotes, names).join(' → ') : 'Waiting for its first bet'} onClick={() => show(x.key)} data-stage={x.key}>
                  {x.item ? `Ladder ×${x.item.summary.rungs.length}` : 'Waiting'} · <b className="whitespace-nowrap tabular-nums">{formatMoney(amount, money)}</b>
                </button>
              );
            })}
          </div>
        )}
        {items.length > 0 && (
          <label className="flex items-center gap-1.5 text-xs text-zinc-400" title="Show every rung of a finished ladder as its main line only (a rung's own arrow still opens it)">
            <input type="checkbox" checked={folds.hide} onChange={(e) => folds.setHide(e.target.checked)} />
            Hide splits
          </label>
        )}
        {/* with none alive the right column has it */}
        {stage && (
          <button className="btn btn-primary" onClick={() => setAdding(true)}>
            New ladder
          </button>
        )}
      </div>
      {adding && <NewLadder rollover={rollover} onClose={() => setAdding(false)} />}
      {stage && <LadderReady />}
      <WaitingLadders sel={sel} />
      <div className={wide ? 'grid grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] items-start gap-3' : 'space-y-4'} data-testid="ladder-columns">
        <div className="min-w-0 space-y-3">
          {stage?.item && (
            <section className="card px-2 pb-2" aria-label="Ladder alive" data-testid="ladders-open">
              <BetTable {...table} stage days={asDays([stage.item])} />
            </section>
          )}
          {stage?.seed && (
            <section className="card space-y-1 p-4" aria-label="Ladder waiting" data-testid="stage-waiting">
              <h2 className="font-semibold">
                Ladder <span className={`ml-1 rounded-full px-2 py-0.5 align-[1px] text-xs font-medium ${TONE_BADGE.pending}`}>Waiting</span>
                <LadderLinks id={stage.seed.id} className="float-right" />
              </h2>
              <p className={`text-3xl font-bold tabular-nums ${MONEY_TEXT[stage.seed.money] || 'text-zinc-100'}`} data-testid="stage-money">
                {formatMoney(stage.seed.amount, stage.seed.money)}
              </p>
              <p className="text-xs text-zinc-400">Started from: {namesOf([seedParts(stage.seed)])[0]}</p>
              <button type="button" className={CANCEL} title={CANCEL_TITLE} onClick={() => cancelLadderSeed(stage.seed!)} data-testid="cancel-ladder">
                Cancel ladder
              </button>
            </section>
          )}
          {climbed ? (
            <LadderClimb item={climbed} typed={stage && typed?.of === stage.key ? typed : null} />
          ) : (
            !stage && (
              <section className="card flex flex-col items-center gap-3 p-8 text-center text-sm text-zinc-400" data-testid="ladders-empty">
                <p>{anywhere ? `No ladders in ${MONEY_SCOPE_LABEL[scope]}: the money filter at the top hides the others.` : 'No ladders yet. Press New ladder: start from a win or from any amount.'}</p>
                <button className="btn" onClick={openSim}>
                  Plan one in the Sim
                </button>
              </section>
            )
          )}
          {stage?.item && summary?.outcome === 'open' && (
            <div className="flex gap-2">
            <button type="button" className="min-w-0 flex-1 rounded-lg border border-emerald-500/60 bg-emerald-600/20 py-3 text-lg font-semibold text-emerald-200 hover:bg-emerald-600/35" title="Take the money: close the ladder as won at this amount" onClick={() => (setPicked(stage.key), rollover.take(stage.item!.bets))} data-testid="take">
              Take {formatMoney(summary.banked - summary.waits, summary.bankedMoney)}
            </button>
            {canCancel(stage.item.bets) && (
              <button type="button" className={CANCEL} title={CANCEL_TITLE} onClick={() => rollover.cancelLadder(stage.item!.bets)} data-testid="cancel-ladder">
                Cancel ladder
              </button>
            )}
            </div>
          )}
        </div>
        <NextRung item={stage?.item} seed={stage?.seed} rollover={rollover} onPays={onPays} onNew={() => setAdding(true)} />
      </div>
      {items.length > 0 && (
        <>
          <section className="card px-2 pb-2" aria-label="Finished ladders" data-testid="ladders-finished">
            <h2 className="px-2 py-3 font-semibold">
              Finished <span className="text-sm font-normal text-zinc-500">· {finished.length}</span>
            </h2>
            {!finished.length && <p className="px-2 pb-3 text-sm text-zinc-500">No ladder has finished yet.</p>}
            <div className="divide-y divide-zinc-900 border-t border-zinc-900">
              {shown.map((x) => {
                const key = keyOf(x);
                const open = x === current || opened.includes(key);
                return (
                  <FinishedLine
                    key={key}
                    item={x}
                    open={open}
                    onClick={() => {
                      setOpened((o) => (open ? o.filter((k) => k !== key) : [...o, key]));
                      if (open && x === current) pickRow(null);
                      if (!open) pickRow(key);
                    }}
                  >
                    <div className={wide ? 'grid grid-cols-[minmax(0,1416px)_minmax(0,1fr)] items-start gap-3' : 'space-y-3'}>
                      <BetTable {...table} days={asDays([x])} />
                      {/* with no ladder alive the last picked one's climb is at the top */}
                      {(stage || x !== climbed) && <LadderClimb item={x} />}
                    </div>
                  </FinishedLine>
                );
              })}
            </div>
            {finished.length > shown.length && (
              <button className="mt-2 px-2 text-xs text-zinc-400 hover:text-white" onClick={() => setAll(true)} data-testid="ladders-show-all">
                Show all {finished.length}
              </button>
            )}
          </section>
          <Record items={items} scope={scope} />
        </>
      )}
      <CancelledList scope={scope} />
    </div>
  );
}

/** BT-241: a finished ladder as one line; a click opens what it had: its rows, buttons and climb. */
function FinishedLine({ item, open, onClick, children }: { item: LadderItem; open: boolean; onClick(): void; children: ReactNode }) {
  const { dutchNotes, names } = useApp();
  const [unitsView] = useUnitsView();
  const s = item.summary;
  const pill = chainPill(s, unitsView);
  const last = item.bets.at(-1)!;
  const u = unitsView ? asUnitBets(item.bets) : null;
  const net = u ? formatUnits(ladderItems(u.bets)[0]!.summary.profit / u.per, true) : formatMoney(s.profit, profitMoney(item.bets[0]!.money), true);
  // BT-274
  const woulda = s.outcome === 'lost' ? hadItWon(u?.bets ?? item.bets) : null;
  return (
    <div data-testid="finished-ladder" data-ladder={item.id} data-open={open || undefined}>
      <div className="flex items-baseline hover:bg-zinc-900/60">
      <button type="button" className="grid min-w-0 flex-1 grid-cols-[1rem_5.5rem_6rem_minmax(0,1fr)_auto_10rem] items-baseline gap-x-3 px-2 py-1.5 text-left text-sm" aria-expanded={open} title={open ? 'Close it' : 'Open it: its rungs, buttons and climb'} onClick={onClick} data-testid="finished-line">
        <span aria-hidden className="text-xs text-zinc-500">{open ? '▾' : '▸'}</span>
        <span className="whitespace-nowrap font-semibold text-zinc-100">Ladder ×{s.rungs.length}</span>
        <span className="whitespace-nowrap tabular-nums text-zinc-400">{formatDate(last.gameDate || last.placedDate)}</span>
        <span className="text-zinc-300 [overflow-wrap:anywhere]">
          {rungNames(item.bets, dutchNotes, names).join(' → ')}
          {woulda && (
            <span className="ml-2 inline-block whitespace-nowrap text-xs tabular-nums text-zinc-400" title="Had the rung it died on won" data-testid="finished-woulda">
              woulda been {u ? formatUnits(woulda.amount / u.per) : formatMoney(woulda.amount, woulda.money)}
            </span>
          )}
        </span>
        <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${TONE_BADGE[pill.tone]}`}>{pill.label}</span>
        <span className={`whitespace-nowrap text-right font-semibold tabular-nums ${tone(s.profit)}`}>{net}</span>
      </button>
      <LadderLinks id={item.id} className="mr-1" />
      </div>
      {open && <div className="pb-3">{children}</div>}
    </div>
  );
}

const tone = (n: number) => (n > 0 ? 'text-emerald-400' : n < 0 ? 'text-red-400' : 'text-zinc-400');

/** One block per money shown, never added together. */
function Record({ items, scope }: { items: LadderItem[]; scope: MoneyScope }) {
  const groups = ladderGroups(items, scope);
  return (
    <section className="card space-y-5 p-5" aria-label="Record" data-testid="ladder-report">
      <div>
        <h2 className="font-semibold">Record</h2>
        <p className="text-xs text-zinc-500">
          Each ladder is one bet: its first stake in, its final payout out. Won, lost, cashed and net profit count finished ladders only. Net profit leaves out a dutch&apos;s extra win that died on a ladder; the net counting wins put in takes it off too. Rungs climbed = rungs that did not lose.
        </p>
      </div>
      {groups.map((g) => (
        <MoneyRecord key={g.money} {...g} titled={groups.length > 1} />
      ))}
    </section>
  );
}

const counts = (t: LadderTally) => [t.even > 0 && `${t.even} even`, t.playing > 0 && `${t.playing} playing`].filter(Boolean).join(' · ');

function MoneyRecord({ money, items, titled }: { money: Exclude<MoneyScope, 'both'>; items: LadderItem[]; titled: boolean }) {
  // BT-38: in units when every rung has a unit size
  const [unitsView] = useUnitsView();
  const r = useMemo(() => {
    const u = unitsView ? asUnitBets(items.flatMap((x) => x.bets)) : null;
    return { per: u?.per, ...ladderRecord(u ? ladderItems(u.bets) : items) };
  }, [items, unitsView]);
  const fmt = (n: number) => (r.per ? formatUnits(n / r.per, true) : formatMoney(n, profitMoney(money), true));
  const { best, avgRungs, reachedGoal, withGoal } = r.report;
  return (
    <div className="space-y-4" data-testid="ladder-record" data-money={money}>
      {titled && <h3 className={`text-sm font-medium ${money === 'hypothetical' ? 'text-violet-300' : 'text-zinc-300'}`}>{MONEY_SCOPE_LABEL[money]}</h3>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Won / lost / cashed" value={`${r.won} / ${r.lost} / ${r.cashed}`} sub={[`${formatPercent(r.winRate)} won`, counts(r)].filter(Boolean).join(' · ')} testId="ladders-record" />
        <Tile label="Ladders started" value={String(r.started)} sub="each counted as one bet" testId="ladders-started" />
        <Tile label="Net profit" value={<span className={tone(r.netProfit)}>{fmt(r.netProfit)}</span>} sub="finished ladders" testId="ladders-net" />
        {/* BT-229 */}
        <Tile label="Net counting wins put in" value={<span className={tone(r.netWithWins)}>{fmt(r.netWithWins)}</span>} sub="wins lost on ladders taken off" testId="ladders-net-wins" />
        <Tile label="Wins put in and lost" value={r.per ? formatUnits(r.winsLost / r.per) : formatMoney(r.winsLost, profitMoney(money))} sub="a dutch's extra win, on dead ladders" testId="ladders-wins-lost" />
        <Tile label="Average rungs climbed" value={avgRungs == null ? '-' : avgRungs.toFixed(1)} sub="per ladder" testId="ladders-rungs" />
        <Tile label="Best ladder" value={best ? fmt(best.profit) : '-'} sub={best ? `${best.rungs} ${best.rungs === 1 ? 'rung' : 'rungs'}` : 'none finished yet'} testId="ladders-best" />
        <Tile label="Reached their goal" value={String(reachedGoal)} sub={`of ${withGoal} with a goal`} testId="ladders-goal" />
      </div>
      <table className="w-full max-w-3xl text-sm" aria-label="By where they came from">
        <thead>
          <tr className="border-b border-zinc-800 text-left text-xs text-zinc-400">
            <th className="py-2 pr-3 font-medium">Came from</th>
            {['Started', 'Playing', 'Won', 'Lost', 'Cashed', 'Net profit'].map((h) => (
              <th key={h} className="px-3 py-2 text-right font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {r.from.map((f) => (
            <tr key={f.kind} className={`border-b border-zinc-900 tabular-nums ${f.started ? '' : 'text-zinc-600'}`} data-testid="ladders-from" data-from={f.kind}>
              <td className="py-2 pr-3">{LADDER_FROM_LABEL[f.kind]}</td>
              {[f.started, f.playing, f.won, f.lost, f.cashed].map((n, i) => (
                <td key={i} className="px-3 py-2 text-right">
                  {n}
                </td>
              ))}
              <td className={`px-3 py-2 text-right ${f.started > f.playing ? tone(f.netProfit) : ''}`}>{f.started > f.playing ? fmt(f.netProfit) : '-'}
                {f.winsLost > 0 && (
                  <span className="block text-[10px] leading-4 text-zinc-400" title="Wins put in and lost" data-testid="from-wins-lost">
                    {r.per ? formatUnits(f.winsLost / r.per) : formatMoney(f.winsLost, profitMoney(money))} of wins lost
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
