'use client';

// BT-139: the Ladders page's Log: the wins ready to start a ladder, the ladders playing, the finished ones and their
// record (BT-213: on a wide window at the right, under the climb of the ladder selected). The rows, their buttons and the keys are the Bets log's own (BetTable, useSettle, useRollover).

import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { climbDefault } from '@/lib/ladderClimb';
import { ladderGroups, ladderItems, ladderRecord, LADDER_FROM_LABEL, isPlaying, type LadderItem, type LadderTally } from '@/lib/ladderLog';
import { formatMoney, profitMoney, type MoneyScope } from '@/lib/money';
import { MONEY_SCOPE_LABEL } from '@/lib/scope';
import { SETTLE_KEYS } from '@/lib/settle';
import { formatPercent } from '@/lib/stats';
import { rowKey } from '@/lib/dutch';
import { mergeHalves, type DayGroup } from '@/lib/table';
import { asUnitBets, formatUnits } from '@/lib/units';
import { moveKey } from '@/lib/view';
import { useApp } from './AppProvider';
import { BetTable } from './BetTable';
import { useDescriptionControl } from './Description';
import { useFolds } from './useFolds';
import { LadderClimb } from './LadderClimb';
import { LadderReady } from './LadderReady';
import { NewLadder, WaitingLadders } from './NewLadder';
import { useMoneyScope, useUnitsView } from './Money';
import { useToggleNoBrainer } from './NoBrainer';
import { RAIL, useRailRoom, useRailTop } from './railRoom';
import { isTyping } from './Shell';
import { Tile } from './Tile';
import { useRollover } from './useRollover';
import { useView } from './useView';
import { settleBetKey, settleChainKey, useSettle } from './useSettle';

/** Finished ladders shown before "Show all", so the record under them stays in reach. */
const FINISHED_SHOWN = 10;

const keyOf = (x: LadderItem) => `rollover:${x.id}`;

/** Ladders as the bet table takes them: one group with no day heading, so each rung shows its own date. */
const asDays = (items: LadderItem[]): DayGroup[] =>
  items.length ? [{ date: '', flat: true, rows: items.map((x) => ({ kind: 'rollover', rolloverId: x.id, bets: x.bets })), count: 0, nets: [], record: { wins: 0, losses: 0, pending: 0 } }] : [];

export function LadderLog({ openSim }: { openSim(): void }) {
  const { bets, dutchNotes, loaded, form, dutchForm, moneyForm, notify } = useApp();
  const [scope] = useMoneyScope();
  const items = useMemo(() => ladderItems(bets, scope), [bets, scope]);
  const anywhere = useMemo(() => items.length > 0 || ladderItems(bets).length > 0, [items, bets]);
  const playing = useMemo(() => items.filter(isPlaying), [items]);
  const finished = useMemo(() => items.filter((x) => !isPlaying(x)), [items]);
  // BT-212: a ladder drawn in its twin's row is not one the arrows stop on
  const drawnIn = useMemo(() => new Map(mergeHalves([...asDays(playing), ...asDays(finished)].flatMap((d) => d.rows), bets, dutchNotes).flatMap((x) => (x.twin ? [[rowKey(x.twin), rowKey(x.row)] as const] : []))), [playing, finished, bets, dutchNotes]);

  // "View ladder" on a dutch and the mark on a PP open one here: /ladders?sel=rollover:<id>
  const sel = useSearchParams().get('sel');
  // BT-163: kept with the page's view, for the address it was picked on: another ladder's link picks its own
  const [pick, setPick] = useView<{ sel: string | null; key: string | null } | null>('ladder', null);
  const picked = pick && (pick.sel === sel || !sel) ? pick.key : sel;
  const setPicked = (key: string | null) => setPick({ sel, key }, 'quiet');
  const find = (key: string | null) => (key ? items.find((x) => keyOf(x) === key || x.bets.some((b) => `bet:${b.id}` === key)) : undefined);
  const at = find(picked);
  const current = find((at && drawnIn.get(keyOf(at))) ?? picked);
  const selected = !current ? null : current === at ? picked : keyOf(current);
  // BT-154: a row picked by a right-click is under the mouse: scrolling to it would close its menu
  const stay = useRef<string | null>(null);
  const select = (k: string, here = false) => {
    stay.current = here ? k : null;
    setPicked(k);
  };
  useEffect(() => {
    if (selected && stay.current !== selected) document.querySelector(`[data-key="${selected}"]`)?.scrollIntoView({ block: 'nearest' });
    stay.current = null;
  }, [selected]);

  const [all, setAll] = useView('all-finished', false);
  const showAll = all || (!!current && finished.indexOf(current) >= FINISHED_SHOWN);
  const shown = showAll ? finished : finished.slice(0, FINISHED_SHOWN);

  // a settled or undone ladder stays the selected one, wherever it is listed now
  const settle = useSettle({ settled: () => {}, restored: setPicked });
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
      if (k === 'ArrowDown' || k === 'ArrowUp') return act(() => setPicked(moveKey([...playing, ...shown].map(keyOf).filter((x) => !drawnIn.has(x)), current ? keyOf(current) : null, k === 'ArrowDown' ? 1 : -1)));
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

  return (
    <>
    <div className="space-y-4" data-testid="ladder-log">
      <div className="flex items-center justify-end gap-4">
        {items.length > 0 && (
          <label className="flex items-center gap-1.5 text-xs text-zinc-400" title="Show every rung as its main line only (a rung's own arrow still opens it)">
            <input type="checkbox" checked={folds.hide} onChange={(e) => folds.setHide(e.target.checked)} />
            Hide splits
          </label>
        )}
        <button className="btn btn-primary" onClick={() => setAdding(true)}>
          New ladder
        </button>
      </div>
      {adding && <NewLadder rollover={rollover} onClose={() => setAdding(false)} />}
      <LadderReady />
      <WaitingLadders sel={sel} />
      {!items.length ? (
        <section className="card flex flex-col items-center gap-3 p-8 text-center text-sm text-zinc-400" data-testid="ladders-empty">
          <p>{anywhere ? `No ladders in ${MONEY_SCOPE_LABEL[scope]}: the money filter at the top hides the others.` : 'No ladders yet. Press New ladder: start from a win or from any amount.'}</p>
          <button className="btn" onClick={openSim}>
            Plan one in the Sim
          </button>
        </section>
      ) : (
        <>
          <section className="card px-2 pb-2" aria-label="Open ladders" data-testid="ladders-open">
            <h2 className="px-2 pt-3 font-semibold">
              Open <span className="text-sm font-normal text-zinc-500">{playing.length}</span>
            </h2>
            <BetTable {...table} days={asDays(playing)} empty="No ladder is playing." />
          </section>
          <section className="card px-2 pb-2" aria-label="Finished ladders" data-testid="ladders-finished">
            <h2 className="px-2 pt-3 font-semibold">
              Finished <span className="text-sm font-normal text-zinc-500">{finished.length}</span>
            </h2>
            <BetTable {...table} days={asDays(shown)} empty="No ladder has finished yet." />
            {finished.length > shown.length && (
              <button className="mt-2 px-2 text-xs text-zinc-400 hover:text-white" onClick={() => setAll(true)} data-testid="ladders-show-all">
                Show all {finished.length}
              </button>
            )}
          </section>
          {!wide && <Record items={items} scope={scope} />}
        </>
      )}
    </div>
    {wide && items.length > 0 && <LadderRail item={current ?? climbDefault(items)!} items={items} scope={scope} />}
    </>
  );
}

const tone = (n: number) => (n > 0 ? 'text-emerald-400' : n < 0 ? 'text-red-400' : 'text-zinc-400');

/** BT-213: right of the lists on a wide window, in view while they scroll (a cell of the page's grid, `ladders/page.tsx`): one ladder's climb, then the record. */
function LadderRail({ item, items, scope }: { item: LadderItem; items: LadderItem[]; scope: MoneyScope }) {
  const box = useRailTop(item.id);
  return (
    <aside ref={box} className={`${RAIL} col-start-2 row-span-3 row-start-1 space-y-3`} aria-label="Ladder" data-testid="ladder-rail">
      <LadderClimb item={item} />
      <Record items={items} scope={scope} narrow />
    </aside>
  );
}

/** One block per money shown, never added together. `narrow`: in the column at the right. */
function Record({ items, scope, narrow = false }: { items: LadderItem[]; scope: MoneyScope; narrow?: boolean }) {
  const groups = ladderGroups(items, scope);
  return (
    <section className={`card space-y-5 ${narrow ? 'p-4' : 'p-5'}`} aria-label="Record" data-testid="ladder-report">
      <div>
        <h2 className="font-semibold">{narrow ? 'Your ladders' : 'Record'}</h2>
        <p className="text-xs text-zinc-500">
          Each ladder is one bet: its first stake in, its final payout out. Won, lost, cashed and net profit count finished ladders only. Net profit leaves out a dutch&apos;s extra win that died on a ladder; the net counting wins put in takes it off too. Rungs climbed = rungs that did not lose.
        </p>
      </div>
      {groups.map((g) => (
        <MoneyRecord key={g.money} {...g} titled={groups.length > 1} narrow={narrow} />
      ))}
    </section>
  );
}

const counts = (t: LadderTally) => [t.even > 0 && `${t.even} even`, t.playing > 0 && `${t.playing} playing`].filter(Boolean).join(' · ');

function MoneyRecord({ money, items, titled, narrow }: { money: Exclude<MoneyScope, 'both'>; items: LadderItem[]; titled: boolean; narrow: boolean }) {
  // six columns of figures in 288px
  const pad = narrow ? 'px-0.5' : 'px-3';
  const head = narrow ? 'text-[10px]' : 'text-xs';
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
      <div className={narrow ? 'grid grid-cols-2 gap-2 [&>div]:p-3 [&_[data-testid$=-value]]:text-lg' : 'grid gap-4 sm:grid-cols-2 xl:grid-cols-4'}>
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
      <table className={`w-full max-w-3xl ${narrow ? 'text-[11px]' : 'text-sm'}`} aria-label="By where they came from">
        <thead>
          <tr className={`border-b border-zinc-800 text-left ${head} text-zinc-400`}>
            <th className={`py-2 ${narrow ? 'pr-1' : 'pr-3'} font-medium`}>Came from</th>
            {['Started', 'Playing', 'Won', 'Lost', 'Cashed', 'Net profit'].map((h) => (
              <th key={h} className={`${pad} py-2 text-right font-medium`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {r.from.map((f) => (
            <tr key={f.kind} className={`border-b border-zinc-900 tabular-nums ${f.started ? '' : 'text-zinc-600'}`} data-testid="ladders-from" data-from={f.kind}>
              <td className={`py-2 ${narrow ? 'pr-1' : 'pr-3'}`}>{LADDER_FROM_LABEL[f.kind]}</td>
              {[f.started, f.playing, f.won, f.lost, f.cashed].map((n, i) => (
                <td key={i} className={`${pad} py-2 text-right`}>
                  {n}
                </td>
              ))}
              <td className={`${pad} py-2 text-right ${f.started > f.playing ? tone(f.netProfit) : ''}`}>{f.started > f.playing ? fmt(f.netProfit) : '-'}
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
