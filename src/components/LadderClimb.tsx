'use client';

// BT-213: "The climb": one ladder's money, rung after rung, toward its goal. Drawn from src/lib/ladderClimb.ts.

import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { climbText, ladderClimb, stepDraws, stepNames, type ClimbStep } from '@/lib/ladderClimb';
import { startLine } from '@/lib/ladderFrom';
import type { LadderItem } from '@/lib/ladderLog';
import { formatMoney } from '@/lib/money';
import type { RungPays } from '@/lib/nextRung';
import { climbSizes } from '@/lib/rungDraw';
import type { Money } from '@/lib/types';
import { useApp } from './AppProvider';
import { CopyPicture } from './CopyPicture';
import { Name, RungDrawing } from './RungDrawing';
import { useOpenRow } from './useOpenLadder';
import { useView } from './useView';

/** More steps than this have no room for an amount each: only the last one has it, the others say it on hover. */
const LABELLED = 5;
/** More steps than this are too narrow for words: the rungs are named in one line under the title. */
const NAMED = 6;

/** The plot's height in px, and how far it grows for the words: first to have them all in the painted areas, then at all. */
const PLOT = 176;
const PLOT_INSIDE = 264;
const PLOT_MOST = 464;

/** How the words may be broken: each pick on one line, between words, or (the last way out) inside a word. */
type Wrap = 'whole' | 'words' | 'any';
const WRAPS = '[overflow-wrap:anywhere] data-[wrap=whole]:whitespace-nowrap data-[wrap=whole]:[overflow-wrap:normal] data-[wrap=words]:[overflow-wrap:normal]';

/**
 * BT-230: puts each step's words in its painted area; a step too low for them has them over its amount, clear of an amount
 * beside it that is wider than its own step. Nothing is cut: the plot grows until every step has room. BT-280: one size for
 * the whole chart, the largest that fits every rung, in the middle of the painted area where the goal's line leaves it free.
 * `rungs` false: no height gives the room, and the names go in one line instead. BT-249: what started the ladder is put on
 * the first step the same way, at the height and size the rungs gave; `start` false: no room, it has a line of its own.
 * BT-285: `large`: the same in a plot `k` times as large, whose height is set.
 */
function fitNames(plot: HTMLElement, count: number, goal: number | null, large?: { height: number; k: number }): { rungs: boolean; start: boolean } {
  const k = large?.k ?? 1;
  const lowest = large?.height ?? PLOT;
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
  /** Each one's height at this size; null when one is wider than its step. */
  const measure = (steps: typeof all, size: number, wrap: Wrap) => {
    for (const { el } of steps) {
      el.style.fontSize = `${size}px`;
      el.dataset.wrap = wrap;
    }
    return steps.every(({ el }) => el.scrollWidth <= el.clientWidth) ? steps.map(({ el }) => el.offsetHeight) : null;
  };
  /** Where each one stands in a plot this high; null when one has no room. */
  const places = (steps: typeof all, tall: number[], height: number, outside: boolean) => {
    const out: number[] = [];
    for (const [i, { part, label, beside }] of steps.entries()) {
      const h = tall[i]!;
      const middle = (height * part - h) / 2;
      const crossed = goal != null && height * goal > middle - 3 && height * goal < middle + h + 3;
      const spots = [
        ...(h <= height * part - 4 ? [...(crossed ? [] : [middle]), 2] : []),
        ...(outside && h <= height * (1 - part) - label ? [height * part + label] : []),
      ];
      const at = spots.find((y) => beside.every((x) => y + h <= height * x.part || y >= height * x.part + x.height + 6));
      if (at == null) return null;
      out.push(at);
    }
    return out;
  };
  const put = (steps: typeof all, at: number[]) => steps.forEach(({ el }, i) => (el.style.bottom = `${at[i]}px`));
  const sizes = climbSizes(count, k);
  const passes: [Wrap, number[], number][] = [
    ['whole', sizes.slice(0, Math.round(5 * k)), PLOT_INSIDE],
    ['words', sizes.filter((x) => x >= 12 * k), PLOT_INSIDE],
    ['words', sizes, PLOT_MOST],
    ['any', sizes, PLOT_MOST],
  ];
  for (const [wrap, tries, most] of passes)
    for (const size of tries) {
      const tall = measure(rungs, size, wrap);
      if (!tall) continue;
      for (const outside of [false, true])
        for (let height = lowest; height <= (large ? lowest : most); height += 22) {
          const at = places(rungs, tall, height, outside);
          if (!at) continue;
          plot.style.height = `${height}px`;
          put(rungs, at);
          const fits = (['words', 'any'] as const).some((w) =>
            sizes.some((x) => {
              const first = x <= size && measure(start, x, w);
              const spot = first && places(start, first, height, true);
              if (spot) put(start, spot);
              return !!spot;
            }),
          );
          return { rungs: true, start: fits };
        }
    }
  plot.style.height = `${lowest}px`;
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

const setHeight = (plot: HTMLElement, px: number) => (plot.style.height = `${px}px`);

/** The room left around the large chart, in px. */
const AROUND = 16;

/**
 * BT-285: the large chart as wide and as high as the window allows, in the proportions of the one on the page (`like`).
 * Gives how many times larger it is; the amounts and the lines under it follow `--k`.
 */
function enlarge(card: HTMLElement, plot: HTMLElement, like: HTMLElement): { height: number; k: number } {
  const { offsetWidth: w, offsetHeight: h } = like;
  const sides = card.offsetWidth - plot.offsetWidth;
  const size = (k: number) => {
    card.style.setProperty('--k', String(k));
    card.style.width = `${w * k + sides}px`;
    setHeight(plot, h * k);
    return card.offsetHeight <= window.innerHeight - 2 * AROUND;
  };
  let high = (document.documentElement.clientWidth - 2 * AROUND - sides) / w;
  let low = Math.min(1, high);
  if (!size(high)) {
    for (let i = 0; i < 10; i++) {
      const mid = (low + high) / 2;
      if (size(mid)) low = mid;
      else high = mid;
    }
    size(low);
  } else low = high;
  return { height: h * low, k: low };
}

/** `typed`: what the rung being typed beside it would pay (BT-241). */
export function LadderClimb({ item, typed = null }: { item: LadderItem; typed?: RungPays | null }) {
  // BT-285: a step of ← →, so Back from a rung opened there is the large chart again
  const [big, setBig] = useView<string | null>('climb-big', null);
  const plot = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => {
    setBig(null);
    button.current?.focus({ preventScroll: true });
  };
  return (
    <>
      <Climb
        item={item}
        typed={typed}
        plot={plot}
        action={
          <span className="flex gap-2" data-no-picture>
            <CopyPicture what="The climb" className="" />
            <button ref={button} type="button" className={ACTION} title="Open the climb as large as the window" aria-haspopup="dialog" onClick={() => setBig(item.id)}>
              Bigger
            </button>
          </span>
        }
      />
      {big === item.id && <LargeClimb item={item} typed={typed} like={plot} close={close} />}
    </>
  );
}

const ACTION = 'shrink-0 rounded border border-zinc-700 px-2 py-0.5 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white';

function LargeClimb({ item, typed, like, close }: { item: LadderItem; typed: RungPays | null; like: RefObject<HTMLDivElement | null>; close(): void }) {
  const box = useRef<HTMLDivElement>(null);
  const plot = useRef<HTMLDivElement>(null);
  const closing = useRef(close);
  useEffect(() => {
    closing.current = close;
  });
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    // before the page hears it: there Esc drops the row picked
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      closing.current();
    };
    document.addEventListener('keydown', key, true);
    return () => document.removeEventListener('keydown', key, true);
  }, []);
  return createPortal(
    <div className="fixed inset-0 z-[60] flex overflow-auto bg-black/80" style={{ padding: AROUND }} onClick={(e) => e.target === e.currentTarget && close()} data-testid="climb-over">
      <div ref={box} role="dialog" aria-modal="true" aria-label="The climb, large" tabIndex={-1} className="m-auto outline-none" data-testid="climb-large">
        <Climb
          item={item}
          typed={typed}
          plot={plot}
          like={like}
          action={
            <button type="button" className={ACTION} title="Back to the page (Esc)" onClick={close}>
              Smaller
            </button>
          }
        />
      </div>
    </div>,
    document.body,
  );
}

/** `like`: this is the large one, in the proportions of that plot. */
function Climb({ item, typed, plot, like, action }: { item: LadderItem; typed: RungPays | null; plot: RefObject<HTMLDivElement | null>; like?: RefObject<HTMLDivElement | null>; action: ReactNode }) {
  const { bets: all, batches, dutchNotes, names } = useApp();
  const router = useRouter();
  const openRow = useOpenRow();
  const { steps, goal, top } = ladderClimb(item, typed);
  const n = steps.length;
  const part = (amount: number) => (top > 0 ? (amount / top) * 100 : 0);
  const added = steps.filter((s) => s.added);
  const rungs = stepNames(item, dutchNotes, names);
  const draws = stepDraws(steps, rungs, typed, names);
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
  const card = useRef<HTMLElement>(null);
  const line = useRef<HTMLParagraphElement>(null);
  const startRef = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const el = plot.current;
    if (!el) return;
    const small = like?.current;
    line.current!.hidden = named;
    if (startRef.current) startRef.current.hidden = named;
    if (!named && !small) {
      setHeight(el, PLOT);
      return;
    }
    const fit = () => {
      const large = small ? enlarge(card.current!, el, small) : undefined;
      if (!named) return;
      // hidden words have no size
      el.removeAttribute('data-unnamed');
      el.removeAttribute('data-unstarted');
      const fits = fitNames(el, n - 1, goal && part(goal.amount) / 100, large);
      el.toggleAttribute('data-unnamed', !fits.rungs);
      el.toggleAttribute('data-unstarted', !fits.start);
      line.current!.hidden = fits.rungs;
      if (startRef.current) startRef.current.hidden = fits.start;
    };
    fit();
    // the large one follows the window and the one on the page
    const watched = small ?? el;
    let width = watched.clientWidth;
    const seen = new ResizeObserver(() => {
      if (watched.clientWidth === width) return;
      width = watched.clientWidth;
      fit();
    });
    seen.observe(watched);
    if (small) window.addEventListener('resize', fit);
    // the app's font can come in after the first drawing, with other widths
    let gone = false;
    void document.fonts.ready.then(() => !gone && fit());
    return () => {
      gone = true;
      seen.disconnect();
      window.removeEventListener('resize', fit);
    };
  });
  return (
    <section ref={card} className={`card p-4 ${like ? 'w-[calc(100vw-32px)] bg-zinc-950' : ''}`} aria-label="The climb" data-testid={like ? 'ladder-climb-large' : 'ladder-climb'} data-ladder={item.id}>
      <div className="flex items-center justify-between gap-3">
        <h2 className={`font-semibold ${like ? 'text-xl' : ''}`}>The climb</h2>
        {action}
      </div>
      {/* shown only while the first step has no room for it */}
      {start && (
        <p ref={startRef} className={`${like ? 'text-base' : 'text-xs'} text-zinc-300 [overflow-wrap:anywhere]`} data-testid="climb-start-line">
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
      <p ref={line} className={`${like ? 'text-base' : 'text-xs'} text-zinc-400 [overflow-wrap:anywhere]`} data-testid="climb-name">
        {rungs.map((r, i) => (
          <Fragment key={r.key}>
            {i > 0 && ' → '}
            <Name pieces={r.pieces} />
          </Fragment>
        ))}
      </p>
      {goal && (
        <p className={`mt-3 flex items-center justify-end gap-2 ${like ? 'text-base' : 'text-xs'} tabular-nums text-zinc-300`} data-testid="climb-goal">
          <span aria-hidden className="w-5 border-t border-dashed border-emerald-400" />
          Goal {formatMoney(goal.amount, goal.money)}
        </p>
      )}
      {/* the room over the plot is for the amount on the highest step */}
      <div className={added.length || steps.at(-1)!.woulda ? 'pt-[calc(36px*var(--k,1))]' : 'pt-[calc(20px*var(--k,1))]'}>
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
                <li key={s.rung} className="group relative min-w-0 flex-1" data-testid="climb-step" data-kind={s.kind} data-amount={s.amount}>
                  {open ? (
                    <button type="button" className="absolute inset-0 cursor-pointer hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-indigo-400" title={named || !s.rung ? `${said} · ${s.rung || from?.row ? 'open it in the Bets log' : 'open it'}` : undefined} onClick={open}>
                      <span className="sr-only">{said}</span>
                    </button>
                  ) : (
                    <span className="absolute inset-0" title={named || !draws[i] ? said : undefined}>
                      <span className="sr-only">{said}</span>
                    </span>
                  )}
                  {/* the words and the amount let the click through to the step under them */}
                  {named && draws[i] && (
                    <span aria-hidden className={`pointer-events-none absolute inset-x-0 block px-0.5 [[data-unnamed]_&]:hidden leading-[1.25] ${WRAPS}`} data-part={part(s.amount)} data-testid="climb-words">
                      <RungDrawing draw={draws[i]} />
                    </span>
                  )}
                  {/* BT-280: too many rungs for words: the one pointed at is drawn beside its step */}
                  {!named && draws[i] && (
                    <span aria-hidden className={`pointer-events-none absolute top-0 z-20 mx-2 hidden w-max max-w-72 rounded-md border border-zinc-600 bg-zinc-950 p-2 ${like ? 'text-lg leading-7' : 'text-xs leading-5'} text-zinc-300 shadow-xl [overflow-wrap:anywhere] [animation:rested_0s_300ms_both] group-focus-within:block group-hover:block ${i < n / 2 ? 'left-full' : 'right-full'}`} data-testid="climb-popup">
                      <span className="mb-1 block text-center">{stepTitle(s)}</span>
                      <RungDrawing draw={draws[i]} />
                      {words?.game && <span className="mt-1 block text-center text-zinc-400">{words.game}</span>}
                    </span>
                  )}
                  {named && !s.rung && start && (
                    <span aria-hidden className={`pointer-events-none absolute inset-x-0 block px-0.5 text-center [[data-unstarted]_&]:hidden leading-[1.25] text-zinc-200 ${WRAPS} ${from ? 'underline decoration-zinc-500 underline-offset-2' : ''}`} data-part={part(s.amount)} data-start data-testid="climb-start">
                      {start.text}
                    </span>
                  )}
                  <span aria-hidden data-over={part(s.amount)} className={`pointer-events-none absolute mb-1 whitespace-nowrap text-center text-[calc(11px*var(--k,1))] leading-[calc(16px*var(--k,1))] tabular-nums text-zinc-200 ${align}`} style={{ bottom: `${part(s.amount)}%` }}>
                    {s.added > 0 && (
                      <span className="block text-indigo-200" data-testid="climb-added">
                        {n <= LABELLED || last ? `+${formatMoney(s.added, s.money)}` : '+'}
                      </span>
                    )}
                    {(n <= LABELLED || last) && <span className={s.kind === 'lost' ? 'text-red-400' : ''}>{s.kind === 'lost' ? 'Lost' : formatMoney(s.amount, s.money)}</span>}
                  </span>
                  {s.woulda && (
                    <span aria-hidden data-over={part(s.woulda.amount)} className={`pointer-events-none absolute mb-1 whitespace-nowrap text-center text-[calc(11px*var(--k,1))] leading-[calc(16px*var(--k,1))] tabular-nums text-zinc-400 ${align}`} style={{ bottom: `${part(s.woulda.amount)}%` }} data-testid="climb-woulda">
                      <span className="block">{formatMoney(s.woulda.amount, s.woulda.money)}</span>
                      <span className="block">had it won</span>
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
        <div aria-hidden className="flex text-center text-[calc(11px*var(--k,1))] leading-[calc(20px*var(--k,1))] text-zinc-500">
          {steps.map((s) => (
            <span key={s.rung} className="min-w-0 flex-1">
              {s.rung ? (n <= LABELLED ? `Rung ${s.rung}` : s.rung) : n <= 2 * LABELLED ? 'Start' : ''}
            </span>
          ))}
        </div>
      </div>
      <p className={`mt-2 ${like ? 'text-lg' : 'text-sm'} text-zinc-200`} data-testid="climb-text">
        {climbText(item, unbroken)}
      </p>
      {added.length > 0 && (
        <p className={`mt-1 ${like ? 'text-base' : 'text-xs'} text-zinc-400`} data-testid="climb-added-text">
          Added on the way: {added.map((s) => `${formatMoney(s.added, s.money)} at rung ${s.rung}`).join(' · ')}
        </p>
      )}
    </section>
  );
}
