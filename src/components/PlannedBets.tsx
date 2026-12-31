'use client';

// BT-142: the planned bets as rows of the bet table (same columns), on their own tab (BT-164), and the form that adds one: always there as that tab's first line (BT-181).
import { Fragment, useState, type ReactNode } from 'react';
import { formatDate, todayISO } from '@/lib/dates';
import { pickForm } from '@/lib/planForm';
import { notPlaced, plannedShown } from '@/lib/plannedBets';
import { useApp } from './AppProvider';
import { PlanForm, PlannedDay, PlannedOdds } from './LadderPlan';
import { SpotChip } from './SpotChip';
import { SkipAsk } from './Skipped';
import { ConfidenceMark } from './Confidence';
import { GameLinkMarks } from './GameLinkMarks';
import { angleText, boardLinkMark } from '@/lib/angle';
import { skipPick } from '@/lib/skipForm';
import type { SkipResult } from '@/lib/skippedBets';
import type { PlannedBet } from '@/lib/types';

/** Table rows, null when there is nothing to show, and whether any is a planned bet. `list`: the Planned tab (the form opens on every tab). */
export function usePlannedRows(list: boolean, text: string, cols: number): { rows: ReactNode; any: boolean } {
  const { plannedBets, savePlannedBet, removePlannedBet, planOpen, setPlanOpen, openNew, saveSkippedBet, undoGroup, notify, defaults, units } = useApp();
  const [editing, setEditing] = useState<string | null>(null);
  // BT-146: the one being skipped, waiting for its why
  const [skipping, setSkipping] = useState<string | null>(null);
  const skip = (p: PlannedBet, why: string, result: SkipResult) => {
    const v = skipPick(p, why, { book: defaults.book, sport: defaults.sport, money: defaults.money ?? 'real' }, units.unitSizes);
    if (!v.ok) return notify(v.error, 'error');
    setSkipping(null);
    void undoGroup(`Skipped: ${p.selection}`, undefined, async () => {
      removePlannedBet(p, { skip: v.value.id });
      saveSkippedBet({ ...v.value, result });
    });
  };
  const today = todayISO();
  const all = list ? plannedShown(plannedBets, text) : [];
  // BT-165: the ones whose day is over, never placed or skipped, under "Earlier"
  const late = all.filter((p) => notPlaced(p, today));
  const shown = [...all.filter((p) => !notPlaced(p, today)), ...late];
  if (!list && !planOpen) return { rows: null, any: false };
  const cell = 'border-y border-dashed border-zinc-700 px-2 py-1.5';
  const rows = (
    <>
      {(list || planOpen) && (
        <tr data-testid="plan-line">
          <td />
          <td colSpan={cols - 1} className="px-2 py-2">
            <PlanForm stay line={list} focus={list && planOpen} startDay={formatDate(today)} onSave={(p) => savePlannedBet({ ...p, createdAt: new Date().toISOString() })} onClose={() => setPlanOpen(false)} />
          </td>
        </tr>
      )}
      {shown.map((p) => {
        const over = late.includes(p);
        const row = editing === p.id ? (
          <tr>
            <td />
            <td colSpan={cols - 1} className="px-2 py-2">
              <PlanForm
                pick={p}
                onSave={(next) => {
                  savePlannedBet({ ...p, ...next }, p);
                  setEditing(null);
                }}
                onClose={() => setEditing(null)}
              />
            </td>
          </tr>
        ) : (
          <tr className="align-top" data-testid="planned-bet" data-over={over || undefined}>
            {/* as wide as a bet row's edge, so the columns are where the other tabs have them */}
            <td className={`${cell} border-l-[3px] border-l-zinc-700`} />
            <td className={cell}>
              <span className="flex flex-wrap items-baseline gap-x-2">
                {over ? <span className="text-xs text-zinc-500">Not placed</span> : <span className="text-[10px] font-bold uppercase tracking-wide text-zinc-400">Planned</span>}
                <button type="button" className={`min-w-0 text-left ${over ? 'text-zinc-500' : 'text-zinc-200'} [overflow-wrap:anywhere] hover:underline`} title="Change it" onClick={() => setEditing(p.id)}>
                  {p.selection}
                </button>
                <span className="text-xs">
                  <PlannedDay date={p.date} settled={over} />
                </span>
                <SpotChip spot={p.spot} className="" />
                <ConfidenceMark bet={p} />
                {p.board && <GameLinkMarks links={[boardLinkMark(p.board)]} />}
              </span>
              {/* BT-183: what a pick from the whiteboard's Angle card says; BT-291: the why typed here */}
              {(p.game || angleText(p) || p.why) && (
                <div className="mt-0.5 text-xs text-zinc-500 [overflow-wrap:anywhere]" data-testid="planned-reason">
                  {[p.game, angleText(p), p.why].filter(Boolean).join(' · ')}
                </div>
              )}
              {skipping === p.id && <SkipAsk over={over} onSkip={(why, result) => skip(p, why, result)} onClose={() => setSkipping(null)} />}
            </td>
            <td className={cell} />
            <td className={`${cell} text-right tabular-nums ${over ? 'text-zinc-500' : 'text-zinc-400'}`}>
              {/* "no odds yet" is wider than the column: it runs into the empty stake */}
              <span className={p.odds == null ? '-ml-10 whitespace-nowrap text-xs slim:ml-0 slim:whitespace-normal' : 'whitespace-nowrap'}><PlannedOdds p={p} /></span>
            </td>
            <td className={cell} />
            <td className={cell} />
            <td className={`${cell} border-r text-right text-xs`}>
              {!over && (
                <button type="button" className="rounded px-1.5 font-semibold text-indigo-200 hover:bg-indigo-600/30" title="Open the bet form with it; saving the bet takes it off the plan" onClick={() => openNew(pickForm([p]), undefined, undefined, undefined, p)}>
                  Place
                </button>
              )}
              <button type="button" className="ml-1 rounded px-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white" title="You are not placing it: write down why" aria-label={`Skip ${p.selection}`} onClick={() => setSkipping(p.id)}>
                Skip
              </button>
              <button type="button" className="ml-1 rounded px-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white" title="Take it off the plan" aria-label={`Remove planned ${p.selection}`} onClick={() => removePlannedBet(p)}>
                ✕
              </button>
            </td>
          </tr>
        );
        return (
          <Fragment key={p.id}>
            {p === late[0] && (
              <tr data-testid="planned-earlier">
                <td colSpan={cols} className="px-2 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                  Earlier
                </td>
              </tr>
            )}
            {row}
          </Fragment>
        );
      })}
      <tr aria-hidden>
        <td colSpan={cols} className="h-2.5 p-0" />
      </tr>
    </>
  );
  return { rows, any: shown.length > 0 };
}
