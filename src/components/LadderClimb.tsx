'use client';

// BT-213: "The climb": one ladder's money, rung after rung, toward its goal. Drawn from src/lib/ladderClimb.ts.

import { useRouter } from 'next/navigation';
import { Fragment, useLayoutEffect, useRef } from 'react';
import { climbText, ladderClimb, stepNames, type ClimbStep, type NamePiece } from '@/lib/ladderClimb';
import { startLine } from '@/lib/ladderFrom';
import type { LadderItem } from '@/lib/ladderLog';
import { formatMoney } from '@/lib/money';
import type { Money } from '@/lib/types';
import { useApp } from './AppProvider';
import { useOpenRow } from './useOpenLadder';

/** More steps than this have no room for an amount each: only the last one has it, the others say it on hover. */
const LABELLED = 5;
/** More steps than this are too narrow for words: the rungs are named in one line under the title. */
const NAMED = 6;

/** The plot's height in px, and how far it grows for the words: first to have them all in the painted areas, then at all. */
const PLOT = 176;
const PLOT_INSIDE = 264;
const PLOT_MOST = 464;
const SIZES = [11, 10, 9];

/**
 * BT-230: puts each step's words in its painted area, smaller where they do not fit. A step too low for them has them over
 * its amount, clear of an amount beside it that is wider than its own step. Nothing is cut: the plot grows until every step
 * has room. `rungs` false: no height gives it, and the names go in one line instead. BT-249: what started the ladder is put on
 * the first step the same way, at the height the rungs gave; `start` false: no room, it has a line of its own.
 */
function fitNames(plot: HTMLElement): { rungs: boolean; start: boolean } {
  const labels = [...plot.querySelectorAll<HTMLElement>('[data-over]')].map((el) => {
    const { left, right } = el.getBoundingClientRect();
    return { el, left, right, height: el.offsetHeight, part: Number(el.dataset.over) / 100 };
  });
  const all = [...plot.querySelectorAll<HTMLElement>('[data-part]')].map((el) => {
    const over = el.parentElement!.querySelector('[data-over]');
    const { left, right } = el.getBoundingClientRect();
    return { el, part: Number(el.dataset.part) / 100, label: labels.find((x) => x.el === over)!.height + 6, beside: labels.filter((x) => x.el !== over && x.left < right - 2 && x.right > left + 2) };
  });
  const start = all.filter((x) => 'start' in x.el.dataset);
  const rungs = all.filter((x) => !start.includes(x));
  const put = (height: number, outside: boolean, steps = rungs) =>
    steps.every(({ el, part, label, beside }) => {
      for (const [room, bottom] of [[height * part - 4, 2], ...(outside ? [[height * (1 - part) - label, height * part + label]] : [])] as [number, number][])
        for (const size of SIZES) {
          el.style.fontSize = `${size}px`;
          el.style.bottom = `${bottom}px`;
          el.dataset.inside = String(bottom === 2);
          const top = bottom + el.offsetHeight;
          if (el.offsetHeight <= room && beside.every((x) => top <= height * x.part || bottom >= height * x.part + x.height + 6)) return true;
        }
      return false;
    });
  const tries = (to: number, outside: boolean) => {
    for (let h = PLOT; h <= to; h += 22) {
      plot.style.height = `${h}px`;
      if (put(h, outside)) return true;
    }
    return false;
  };
  if (tries(PLOT_INSIDE, false) || tries(PLOT_MOST, true)) return { rungs: true, start: put(plot.offsetHeight, true, start) };
  plot.style.height = `${PLOT}px`;
  return { rungs: false, start: false };
}

const LINE: Record<ClimbStep['kind'], string> = { start: 'stroke-indigo-400', done: 'stroke-indigo-400', playing: 'stroke-indigo-300', lost: 'stroke-red-500', next: 'stroke-indigo-300' };

/** An amount in a sentence: never split over two lines. */
const unbroken = (n: number, m: Money) => formatMoney(n, m).replace(/ /g, '\u00a0');

function stepTitle(s: ClimbStep): string {
  const amount = formatMoney(s.amount, s.money);
  const what = { start: `Start: ${amount}`, done: `Rung ${s.rung}: ${amount} after it`, playing: `Rung ${s.rung}, being played: pays ${amount}`, lost: `Rung ${s.rung}: lost`, next: `Rung ${s.rung}, as typed: pays ${amount}` }[s.kind];
  const w = s.woulda;
  // a dutch: what each side would have paid
  const woulda = w && `had it won: ${w.splits.map((x) => formatMoney(x, w.money)).join(' or ')}`;
  return [what, woulda, s.added ? `${formatMoney(s.added, s.money)} added` : ''].filter(Boolean).join(' · ');
}

/** BT-248: a rung's name, a pick that won in green and one that lost in red. */
const Name = ({ pieces }: { pieces: NamePiece[] }) =>
  pieces.map((p, i) => (
    <span key={i} className={p.tone === 'won' ? 'text-emerald-400' : p.tone === 'lost' ? 'text-red-400' : undefined} data-tone={p.tone ?? undefined}>
      {p.text}
    </span>
  ));

/** `typed`: what the rung being typed beside it would pay (BT-241). */
export function LadderClimb({ item, typed = null }: { item: LadderItem; typed?: { amount: number; money: Money } | null }) {
  const { bets: all, batches, dutchNotes, names } = useApp();
  const router = useRouter();
  const openRow = useOpenRow();
  const { steps, goal, top } = ladderClimb(item, typed);
  const n = steps.length;
  const part = (amount: number) => (top > 0 ? (amount / top) * 100 : 0);
  const added = steps.filter((s) => s.added);
  const rungs = stepNames(item, dutchNotes, names);
  const named = n <= NAMED;
  // BT-230: a click opens the rung in the Bets log; the start, what the ladder was started from (no record of it: nothing)
  const start = startLine(item.bets, { bets: all, batches, dutchNotes, names });
  const from = start?.from;
  const openStart = from ? () => (from.row ? openRow(from.row.key, from.row.bets) : router.push(from.path)) : null;
  const opens = (s: ClimbStep) => {
    if (s.kind === 'next') return null;
    if (s.rung) return () => openRow(rungs[s.rung - 1]!.key, item.bets);
    return openStart;
  };
  const plot = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLParagraphElement>(null);
  const startRef = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const el = plot.current;
    if (!el) return;
    if (!named) {
      el.style.height = `${PLOT}px`;
      line.current!.hidden = false;
      if (startRef.current) startRef.current.hidden = false;
      return;
    }
    const fit = () => {
      // hidden words have no size
      el.removeAttribute('data-unnamed');
      el.removeAttribute('data-unstarted');
      const fits = fitNames(el);
      el.toggleAttribute('data-unnamed', !fits.rungs);
      el.toggleAttribute('data-unstarted', !fits.start);
      line.current!.hidden = fits.rungs;
      if (startRef.current) startRef.current.hidden = fits.start;
    };
    fit();
    let width = el.clientWidth;
    const seen = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      fit();
    });
    seen.observe(el);
    // the app's font can come in after the first drawing, with other widths
    let gone = false;
    void document.fonts.ready.then(() => !gone && fit());
    return () => {
      gone = true;
      seen.disconnect();
    };
  });
  return (
    <section className="card p-4" aria-label="The climb" data-testid="ladder-climb" data-ladder={item.id}>
      <h2 className="font-semibold">The climb</h2>
      {/* shown only while the first step has no room for it */}
      {start && (
        <p ref={startRef} className="text-xs text-zinc-300 [overflow-wrap:anywhere]" data-testid="climb-start-line">
          {openStart ? (
            <button type="button" className="text-left underline decoration-zinc-500 underline-offset-2 hover:text-white" title="Open it" onClick={openStart}>
              {start.text}
            </button>
          ) : (
            start.text
          )}
        </p>
      )}
      {/* shown only while the steps do not name themselves */}
      <p ref={line} className="text-xs text-zinc-400 [overflow-wrap:anywhere]" data-testid="climb-name">
        {rungs.map((r, i) => (
          <Fragment key={r.key}>
            {i > 0 && ' → '}
            <Name pieces={r.pieces} />
          </Fragment>
        ))}
      </p>
      {goal && (
        <p className="mt-3 flex items-center justify-end gap-2 text-xs tabular-nums text-zinc-300" data-testid="climb-goal">
          <span aria-hidden className="w-5 border-t border-dashed border-emerald-400" />
          Goal {formatMoney(goal.amount, goal.money)}
        </p>
      )}
      {/* the room over the plot is for the amount on the highest step */}
      <div className={added.length || steps.at(-1)!.woulda ? 'pt-9' : 'pt-5'}>
        <div ref={plot} className="relative h-44 border-b border-zinc-700" data-testid="climb-plot">
          <svg aria-hidden className="absolute inset-0 h-full w-full overflow-visible" viewBox={`0 0 ${n} 100`} preserveAspectRatio="none" fill="none" strokeWidth={2}>
            {steps.map((s, i) => {
              const y = 100 - part(s.amount);
              const from = i ? 100 - part(steps[i - 1]!.amount) : y;
              return (
                <g key={s.rung}>
                  {s.kind !== 'lost' && <rect x={i} y={y} width={1} height={100 - y} className={s.kind === 'playing' || s.kind === 'next' ? 'fill-indigo-400/10' : 'fill-indigo-400/15'} />}
                  <path d={`M${i} ${from}V${y}H${i + 1}`} vectorEffect="non-scaling-stroke" strokeDasharray={s.kind === 'playing' || s.kind === 'next' ? '2 4' : undefined} className={LINE[s.kind]} />
                  {/* BT-274: where it would be had the rung won */}
                  {s.woulda && <path d={`M${i} ${from}V${100 - part(s.woulda.amount)}H${i + 1}`} vectorEffect="non-scaling-stroke" strokeDasharray="2 4" className="stroke-zinc-400" data-testid="climb-woulda-line" />}
                </g>
              );
            })}
            {goal && <path d={`M0 ${100 - part(goal.amount)}H${n}`} vectorEffect="non-scaling-stroke" strokeWidth={1} strokeDasharray="6 4" className="stroke-emerald-400" data-testid="climb-goal-line" />}
          </svg>
          <ol className="absolute inset-0 flex">
            {steps.map((s, i) => {
              const last = i === n - 1;
              const open = opens(s);
              const words = s.rung && s.kind !== 'next' ? rungs[s.rung - 1]! : null;
              const said = [stepTitle(s), s.rung ? null : start?.text, words?.name, words?.game].filter(Boolean).join(' · ');
              const align = i === 0 ? 'left-0' : last ? 'right-0' : 'left-1/2 -translate-x-1/2';
              return (
                <li key={s.rung} className="relative min-w-0 flex-1" data-testid="climb-step" data-kind={s.kind} data-amount={s.amount}>
                  {open ? (
                    <button type="button" className="absolute inset-0 cursor-pointer hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-indigo-400" title={`${said} · ${s.rung || from?.row ? 'open it in the Bets log' : 'open it'}`} onClick={open}>
                      <span className="sr-only">{said}</span>
                    </button>
                  ) : (
                    <span className="absolute inset-0" title={said}>
                      <span className="sr-only">{said}</span>
                    </span>
                  )}
                  {/* the words and the amount let the click through to the step under them */}
                  {named && words && (
                    <span aria-hidden className="pointer-events-none absolute inset-x-0 block px-0.5 text-center [[data-unnamed]_&]:hidden leading-[1.25] [overflow-wrap:anywhere]" data-part={part(s.amount)} data-testid="climb-words">
                      <span className="block font-medium text-zinc-100">
                        <Name pieces={words.pieces} />
                      </span>
                      {words.game && <span className="block text-zinc-400">{words.game}</span>}
                    </span>
                  )}
                  {named && !s.rung && start && (
                    <span aria-hidden className={`pointer-events-none absolute inset-x-0 block px-0.5 text-center [[data-unstarted]_&]:hidden leading-[1.25] text-zinc-200 [overflow-wrap:anywhere] ${from ? 'underline decoration-zinc-500 underline-offset-2' : ''}`} data-part={part(s.amount)} data-start data-testid="climb-start">
                      {start.text}
                    </span>
                  )}
                  <span aria-hidden data-over={part(s.amount)} className={`pointer-events-none absolute mb-1 whitespace-nowrap text-center text-[11px] leading-4 tabular-nums text-zinc-200 ${align}`} style={{ bottom: `${part(s.amount)}%` }}>
                    {s.added > 0 && (
                      <span className="block text-indigo-200" data-testid="climb-added">
                        {n <= LABELLED || last ? `+${formatMoney(s.added, s.money)}` : '+'}
                      </span>
                    )}
                    {(n <= LABELLED || last) && <span className={s.kind === 'lost' ? 'text-red-400' : ''}>{s.kind === 'lost' ? 'Lost' : formatMoney(s.amount, s.money)}</span>}
                  </span>
                  {s.woulda && (
                    <span aria-hidden data-over={part(s.woulda.amount)} className={`pointer-events-none absolute mb-1 whitespace-nowrap text-center text-[11px] leading-4 tabular-nums text-zinc-400 ${align}`} style={{ bottom: `${part(s.woulda.amount)}%` }} data-testid="climb-woulda">
                      <span className="block">{formatMoney(s.woulda.amount, s.woulda.money)}</span>
                      <span className="block">had it won</span>
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
        <div aria-hidden className="flex text-center text-[11px] leading-5 text-zinc-500">
          {steps.map((s) => (
            <span key={s.rung} className="min-w-0 flex-1">
              {s.rung ? (n <= LABELLED ? `Rung ${s.rung}` : s.rung) : n <= 2 * LABELLED ? 'Start' : ''}
            </span>
          ))}
        </div>
      </div>
      <p className="mt-2 text-sm text-zinc-200" data-testid="climb-text">
        {climbText(item, unbroken)}
      </p>
      {added.length > 0 && (
        <p className="mt-1 text-xs text-zinc-400" data-testid="climb-added-text">
          Added on the way: {added.map((s) => `${formatMoney(s.added, s.money)} at rung ${s.rung}`).join(' · ')}
        </p>
      )}
    </section>
  );
}
