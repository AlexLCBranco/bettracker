'use client';

// BT-352: "Add logged bets…" on a hypothetical mission's card: the log's H$ bets and dutches with a tick and a stake each,
// put on the mission as copies in one undo step. What a copy is: src/lib/missionCopy.ts.

import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { betsOfSource, copyRows, searchRows, type CopyRow } from '@/lib/copyBet';
import { formatDate } from '@/lib/dates';
import { betLabel } from '@/lib/dutch';
import { noteToSave } from '@/lib/dutchCopy';
import { endedText } from '@/lib/ladderFrom';
import { copyMisses, missionCopies, shareOut } from '@/lib/missionCopy';
import { conditionsText, type Mission } from '@/lib/missions';
import { formatMoney, formatOdds } from '@/lib/money';
import type { Bet } from '@/lib/types';
import { readStake } from '@/lib/units';
import { useApp } from './AppProvider';
import { FORM_WINDOW, FormBar } from './FormBar';

/** Bets listed before the search box narrows them; the ticked ones always are. */
const SHOWN = 60;
const round2 = (n: number) => Math.round(n * 100) / 100;
const stakeOf = (r: CopyRow) => round2(betsOfSource(r.from).reduce((s, b) => s + b.stake, 0));
const sameAs = (r: CopyRow) => `${r.text}|${r.odds}|${r.date}`;

export function MissionCopy({ mission: m, left, onClose }: { mission: Mission; left: number; onClose(): void }) {
  const { bets: log, missionBets, names, dutchNotes, units, restore, remove, recordUndo, undoGroup, saveDutchNote, notify } = useApp();
  const [search, setSearch] = useState('');
  /** The ticked rows and the stake typed for each. */
  const [stakes, setStakes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const onEscape = useEffectEvent(onClose);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && onEscape();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, []);

  const all = useMemo(() => copyRows(log.filter((b) => b.money === 'hypothetical'), [], names, null, dutchNotes), [log, names, dutchNotes]);
  const there = useMemo(() => new Set(copyRows(missionBets.filter((b) => b.source?.kind === 'mission' && b.source.mission === m.id), [], names, null, dutchNotes).map(sameAs)), [missionBets, m.id, names, dutchNotes]);
  const found = searchRows(all, search);
  const isOn = (r: CopyRow) => r.key in stakes;
  const shown = [...all.filter((r) => isOn(r) && !found.slice(0, SHOWN).includes(r)), ...found.slice(0, SHOWN)];

  const picked = all.filter(isOn).map((row) => {
    const read = readStake(stakes[row.key]!, 'hypothetical', units.unitSizes);
    const bets = betsOfSource(row.from);
    const stake = read?.ok && read.money === 'hypothetical' && read.amount >= bets.length / 100 ? read.amount : null;
    const copies = stake == null ? [] : missionCopies(m, bets, stake);
    const misses = copyMisses(m, copies);
    return { row, stake, copies, misses, counts: round2(copies.reduce((s, b, i) => s + (misses[i]!.length ? 0 : b.stake), 0)) };
  });
  const sum = round2(picked.reduce((s, p) => s + p.counts, 0));
  // a dutch with one side refused still goes: the card says why that side does not count
  const problem = !picked.length ? 'Tick the bets to put on the mission' : picked.some((p) => p.stake == null) ? 'Type a stake for each ticked bet' : picked.some((p) => !p.counts) ? 'A ticked bet does not count: untick it' : '';
  const byStake = m.targetKind === 'stake' && left > 0;

  const tick = (r: CopyRow, on: boolean) =>
    setStakes((s) => {
      const { [r.key]: _, ...rest } = s;
      void _;
      return on ? { ...rest, [r.key]: String(stakeOf(r)) } : rest;
    });
  const share = () => {
    const each = shareOut(left, picked.map(() => 1));
    setStakes(Object.fromEntries(picked.map((p, i) => [p.row.key, String(each[i])])));
  };

  const add = async () => {
    if (busy || problem) return;
    setBusy(true);
    const copies = picked.flatMap((p) => p.copies);
    const what = `On the mission: ${picked.length} logged ${picked.length === 1 ? 'bet' : 'bets'}`;
    try {
      await undoGroup(what, undefined, async () => {
        await restore(copies);
        recordUndo({ label: what, revert: () => Promise.all(copies.map((b) => remove(b.id, false))) });
        for (const { row, copies: mine } of picked) {
          const note = row.from.kind === 'dutch' && dutchNotes[row.from.dutch];
          if (!note) continue;
          const { dutchId: _, ...texts } = note;
          void _;
          const patch = noteToSave(texts);
          if (patch) await saveDutchNote(mine[0]!.dutchId!, patch);
        }
      });
      notify(what, 'ok', true);
      onClose();
    } catch {
      // the error is already shown
      setBusy(false);
    }
  };

  const conditions = conditionsText(m);
  const why = (copies: Bet[], misses: string[][]) => copies.flatMap((b, i) => (misses[i]!.length ? [`${copies.length > 1 ? `${b.betText || betLabel(b)}: ` : ''}${misses[i]!.join(', ')}`] : []));
  return (
    <div className={FORM_WINDOW} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Add logged bets" className="card w-full max-w-4xl space-y-4 p-5">
        <div>
          <h2 className="text-lg font-semibold">Add logged bets</h2>
          <p className="text-sm text-zinc-400 [overflow-wrap:anywhere]">
            {m.book} · {m.task}
            {conditions && ` · Only: ${conditions}`}
          </p>
          <p className="text-xs text-zinc-500">Each one goes on the mission as a copy, with its result and dates and the stake you type. The bet in your log stays as it is.</p>
        </div>
        <input autoFocus type="search" className="field w-full" placeholder="Search your H$ bets and dutches" aria-label="Search logged bets" value={search} onChange={(e) => setSearch(e.target.value)} />
        <ul aria-label="Logged bets" className="divide-y divide-zinc-800 rounded-md border border-zinc-800">
          {shown.map((r) => {
            const p = picked.find((x) => x.row === r);
            const lines = p ? why(p.copies, p.misses) : [];
            return (
              <li key={r.key} className={`flex items-start gap-3 px-3 py-1.5 text-sm ${p ? 'bg-emerald-500/10' : ''}`} data-testid="mission-copy-row">
                <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                  <input type="checkbox" className="mt-1 accent-emerald-500" checked={!!p} onChange={(e) => tick(r, e.target.checked)} aria-label={r.text} />
                  <span className="min-w-0 text-zinc-200 [overflow-wrap:anywhere]">
                    {r.from.kind === 'dutch' && <span className="mr-1.5 rounded bg-sky-500/20 px-1 text-xs font-semibold text-sky-300">Dutch</span>}
                    {r.text} <span className="text-zinc-400">{r.odds != null && `@ ${formatOdds(r.odds, 2)}`}</span>
                    <span className="text-xs text-zinc-500"> · {r.settled ? endedText(betsOfSource(r.from)) : 'pending'}</span>
                    {there.has(sameAs(r)) && <span className="text-xs text-amber-300"> · already on this mission</span>}
                    <span className="block text-xs text-zinc-500">{[r.date && formatDate(r.date), r.game, formatMoney(stakeOf(r), 'hypothetical')].filter(Boolean).join(' · ')}</span>
                    {lines.map((l) => (
                      <span key={l} className="block text-xs text-amber-300" data-testid="mission-copy-miss">
                        Does not count: {l}
                      </span>
                    ))}
                  </span>
                </label>
                {p && <input className="field w-28 shrink-0 py-0.5 text-right tabular-nums" inputMode="decimal" value={stakes[r.key]} onChange={(e) => setStakes((s) => ({ ...s, [r.key]: e.target.value }))} aria-label={`Stake of ${r.text}`} title='What it has on this mission: an amount, or units ("1u")' />}
              </li>
            );
          })}
          {!shown.length && <li className="px-3 py-4 text-center text-sm text-zinc-500">{all.length ? 'No bet matches.' : 'No H$ bets in your log.'}</li>}
        </ul>
        {found.length > SHOWN && (
          <p className="text-xs text-zinc-500">
            {SHOWN} of {found.length} shown. Search to find an older one.
          </p>
        )}
        <FormBar>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex flex-wrap items-center gap-3 text-sm text-zinc-300">
              <span className="tabular-nums" data-testid="mission-copy-sum">
                {formatMoney(sum, 'hypothetical')} ticked{byStake && ` · the mission needs ${formatMoney(left, 'hypothetical')}`}
              </span>
              {byStake && picked.length > 0 && (
                <button type="button" className="btn py-1 text-xs" onClick={share} title="What the mission still needs, the same on every ticked bet">
                  Share it evenly
                </button>
              )}
            </span>
            <span className="flex items-center gap-2">
              {problem && <span className="text-xs text-zinc-500">{problem}</span>}
              <button type="button" className="btn" onClick={onClose}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" disabled={busy || !!problem} onClick={() => void add()}>
                Add to the mission
              </button>
            </span>
          </div>
        </FormBar>
      </div>
    </div>
  );
}
