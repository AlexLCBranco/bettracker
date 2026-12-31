'use client';

// BT-69: the Analytics Calendar tab: one month as a grid of Monday-to-Sunday weeks, each day green or red with its
// net, a Week column on the right. Figures from `calendarMonth` (src/lib/calendar.ts).
// BT-92: the grid fills the window (its weeks share the height) and each day has small buttons at its bottom.
// BT-91: a click on a day opens its panel on the right (src/components/DayPanel.tsx; BT-119: a drawer over the grid).

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { OnlyTag } from './OnlySituation';
import { barBottom } from './narrow';
import { useApp } from './AppProvider';
import { BankedLine, BankedList } from './BankedDay';
import { BigDayChip } from './BigDay';
import { DayPanel } from './DayPanel';
import { LadderEnds } from './LadderEnds';
import { useView } from './useView';
import { useFillHeight } from './useFillHeight';
import { betCountText, betDays, dayButtons, stepDay, type DayButton } from '@/lib/dayPanel';
import { footballDayUrl, nbaSlateUrl, whiteboardDayUrl } from '@/lib/dayLinks';
import { addMonths, calendarMonth, monthTitle, type CalendarDay } from '@/lib/calendar';
import { formatDayHeader } from '@/lib/dates';
import { firstLine } from '@/lib/dayNotes';
import { endPieces } from '@/lib/ladderEnds';
import { formatPercent } from '@/lib/stats';
import type { Bet, Money } from '@/lib/types';

/** BT-163: the opened day in the page's view (`useView`). */
export const OPEN_DAY = 'day';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
// the fill by strength 1-4 (whole class names, so Tailwind sees them)
const GREEN = ['', 'bg-emerald-500/10', 'bg-emerald-500/20', 'bg-emerald-500/30', 'bg-emerald-500/45'];
const RED = ['', 'bg-red-500/10', 'bg-red-500/20', 'bg-red-500/30', 'bg-red-500/45'];
const netTone = (n: number | null) => (n == null || n === 0 ? 'text-zinc-300' : n > 0 ? 'text-emerald-300' : 'text-red-300');
const toneName = (n: number | null) => (n == null ? 'none' : n > 0 ? 'green' : n < 0 ? 'red' : 'even');
const record = (w: number, l: number) => (w + l > 0 ? `${w}W-${l}L` : '');

interface Props {
  /** The bets of the money shown. */
  bets: Bet[];
  /** The figures are in units (`fmt` then writes units). */
  units: boolean;
  month: string;
  today: string;
  setMonth(month: string | null): void;
  /** `money`: the money the amount is in, when it is not the page's own. */
  fmt(n: number, signed?: boolean, money?: Money): string;
  /** BT-91: a card click: the Bets page address to open. */
  openHref(href: string): void;
  openWeek(monday: string): void;
}

export function CalendarView({ bets, units, month, today, setMonth, fmt, openHref, openWeek }: Props) {
  const cal = useMemo(() => calendarMonth(bets, month, today, units), [bets, month, today, units]);
  // BT-91: the day whose panel is open
  const [open, setOpen] = useView<string | null>(OPEN_DAY, null);
  const days = useMemo(() => betDays(bets), [bets]);
  const openDay = open ? (cal.weeks.flatMap((w) => w.days).find((d) => d.date === open) ?? null) : null;
  const toggleDay = (date: string) => setOpen((o) => (o === date ? null : date));
  // BT-93: the days' notes (a cell shows its Note button)
  const { dayNotes } = useApp();
  const stepTo = (delta: -1 | 1) => {
    if (!open) return;
    const next = stepDay(days, open, delta);
    if (!next) return;
    setOpen(next);
    if (next.slice(0, 7) !== month) setMonth(next.slice(0, 7) === thisMonth ? null : next.slice(0, 7));
  };
  const body = useRef<HTMLDivElement>(null);
  const height = useFillHeight(body);
  const thisMonth = today.slice(0, 7);
  const go = (n: number) => {
    const m = addMonths(month, n);
    setMonth(m === thisMonth ? null : m);
  };

  // ← / → change month when no input has focus
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Escape') return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.defaultPrevented) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return;
      // BT-91: with a day open, the arrows move between days with bets and Esc closes it
      if (e.key === 'Escape') {
        if (!open || document.querySelector('[role=dialog]')) return;
        e.preventDefault();
        setOpen(null);
        return;
      }
      e.preventDefault();
      if (open) stepTo(e.key === 'ArrowLeft' ? -1 : 1);
      else go(e.key === 'ArrowLeft' ? -1 : 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    // BT-92: the calendar fills the window: little room below it, and a right gutter wide enough for the version mark
    <section className="calendar card -mb-7 pb-1.5 pl-5 pr-12 pt-5" data-testid="calendar">
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        <div className="flex items-center gap-1">
          <button className="btn px-2" onClick={() => go(-1)} aria-label="Previous month" title="Previous month (←)" data-testid="cal-prev">
            ‹
          </button>
          <h2 className="w-40 text-center font-semibold" data-testid="cal-title">
            {monthTitle(month)}
          </h2>
          <OnlyTag />
          <button className="btn px-2" onClick={() => go(1)} aria-label="Next month" title="Next month (→)" data-testid="cal-next">
            ›
          </button>
        </div>
        <span className={`text-lg font-bold tabular-nums ${netTone(cal.net)}`} data-testid="cal-month-net">
          {cal.net == null ? '-' : fmt(cal.net, true)}
        </span>
        <span className="text-sm tabular-nums text-zinc-400" data-testid="cal-month-record">
          {record(cal.wins, cal.losses) || 'no settled bets'}
          <LadderEnds ends={cal.ends} lead=" · " />
        </span>
        <span className="text-sm tabular-nums text-zinc-400" data-testid="cal-month-days">
          <span className="text-emerald-400">{cal.greenDays}</span> green · <span className="text-red-400">{cal.redDays}</span> red
        </span>
        <BankedLine wins={cal.banked} sum className="text-sm" testId="cal-month-banked" />
        {month !== thisMonth && (
          <button className="btn ml-auto text-sm" onClick={() => setMonth(null)} data-testid="cal-this-month">
            This month
          </button>
        )}
      </div>

      <div ref={body} className="cal-body flex gap-3" style={{ height, ...({ '--weeks': cal.weeks.length } as CSSProperties) }} data-testid="cal-body">
        {/* BT-92: the weeks share the height evenly */}
        <div
          className="cal-grid grid min-w-0 flex-1 gap-1"
          style={{ gridTemplateColumns: 'repeat(7, minmax(0, 1fr)) 8.5rem', gridTemplateRows: `auto repeat(${cal.weeks.length}, minmax(0, 1fr))` }}
          role="grid"
          aria-label={`Calendar ${monthTitle(month)}`}
          data-testid="cal-grid"
        >
          {[...WEEKDAYS, 'Week'].map((d) => (
            <div key={d} className={`pb-0.5 text-center text-xs text-zinc-500 ${d === 'Week' ? 'cal-week-head pl-2' : ''}`}>
              {d}
            </div>
          ))}
          {cal.weeks.map((w) => {
            const weekNet = w.net == null ? '' : fmt(w.net, true);
            return (
            <div key={w.from} className="contents" role="row">
              {w.days.map((d, di) => (
                <DayCell key={d.date} d={d} fmt={fmt} open={() => toggleDay(d.date)} show={() => setOpen(d.date)} note={dayNotes[d.date] ?? ''} isOpen={d.date === open} col={di} />
              ))}
              <button
                className={`ml-1 flex min-h-0 flex-col items-end justify-center rounded-md border border-zinc-800 bg-zinc-950 px-1.5 text-right ${w.bets + w.ladders ? 'hover:border-zinc-600' : 'cursor-default'}`}
                onClick={w.bets + w.ladders ? () => openWeek(w.from) : undefined}
                disabled={!(w.bets + w.ladders)}
                aria-label={`Week of ${formatDayHeader(w.from)}`}
                title={w.bets + w.ladders ? 'Show this week’s bets' : undefined}
                data-testid="cal-week"
                data-week={w.from}
              >
                {/* tight lines, never a second one for the amount: four lines must fit a six-week month on a small laptop */}
                <span className={`whitespace-nowrap font-semibold leading-[22px] tabular-nums ${weekNet.length > 12 ? 'text-base tracking-tight' : 'text-lg'} ${netTone(w.net)}`} data-testid="cal-week-net">
                  {weekNet}
                </span>
                <span className="flex flex-wrap items-baseline justify-end gap-x-1.5 leading-4">
                  <span className="whitespace-nowrap text-xs tabular-nums text-zinc-500">{record(w.wins, w.losses)}</span>
                  {w.bets + w.ladders > 0 && <span className="whitespace-nowrap text-[11px] leading-4 tabular-nums text-zinc-600">{betCountText(w.bets, w.ladders)}</span>}
                </span>
                <LadderEnds ends={w.ends} className="text-right text-[11px] leading-[14px]" />
                <BankedLine wins={w.banked} sum className="text-right text-[11px] leading-[14px]" testId="cal-week-banked" />
              </button>
            </div>
            );
          })}
        </div>
        {open && (
          <DayPanel
            date={open}
            day={openDay}
            bets={bets}
            fmt={fmt}
            close={() => setOpen(null)}
            step={stepTo}
            canStep={{ prev: !!stepDay(days, open, -1), next: !!stepDay(days, open, 1) }}
            open={openHref}
          />
        )}
      </div>
    </section>
  );
}

const ICON: Record<Exclude<DayButton, 'bets'>, ReactNode> = {
  // a basketball
  nba: (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden>
      <circle cx="8" cy="8" r="6.3" />
      <path d="M1.7 8h12.6M8 1.7v12.6M3.4 3.6c2.2 2 2.2 6.8 0 8.8M12.6 3.6c-2.2 2-2.2 6.8 0 8.8" />
    </svg>
  ),
  // a football
  football: (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden>
      <circle cx="8" cy="8" r="6.3" />
      <path d="M8 5.2l2.6 1.9-1 3H6.4l-1-3zM8 5.2V1.8M10.6 7.1l3.3-1M9.6 10.1l2 2.7M6.4 10.1l-2 2.7M5.4 7.1l-3.3-1" />
    </svg>
  ),
  // a whiteboard
  board: (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden>
      <rect x="1.8" y="2.5" width="12.4" height="8.5" rx="1" />
      <path d="M5 14l1.5-3M11 14l-1.5-3M4.5 6.5l2 1.5 2.5-3 2.5 2" />
    </svg>
  ),
  // a note
  note: (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden>
      <path d="M3 1.8h7l3 3v9.4H3z M10 1.8v3h3 M5.5 8h5 M5.5 10.6h5" />
    </svg>
  ),
};

interface CellProps {
  d: CalendarDay;
  fmt(n: number, signed?: boolean, money?: Money): string;
  open(): void;
  /** BT-93: opens the panel (never closes it). */
  show(): void;
  /** BT-93: the day's note, '' when none. */
  note: string;
  isOpen: boolean;
  /** The day of the week, 0 = Monday: what opens on a day at the side starts at its own edge, or it would run off the page. */
  col: number;
}

function DayCell({ d, fmt, open, show, note, isOpen, col }: CellProps) {
  const fill = d.net == null || d.net === 0 ? '' : (d.net > 0 ? GREEN : RED)[d.strength];
  const settled = d.net != null;
  // BT-195: pointing at the banked line shows its list in place of the day's tip
  const [listing, setListing] = useState(false);
  // BT-351: the day's tip and list open on the side with more room, as the page may be scrolled
  const [up, setUp] = useState(false);
  const measure = (e: { currentTarget: Element }) => {
    const c = e.currentTarget.getBoundingClientRect();
    setUp(c.top - barBottom() > window.innerHeight - c.bottom);
  };
  const upOr = up ? 'bottom-full mb-1' : 'top-full mt-1';
  const middle = 'left-1/2 -translate-x-1/2';
  const slimSide = col <= 1 ? 'slim:left-0 slim:translate-x-0' : col >= 5 ? 'slim:left-auto slim:right-0 slim:translate-x-0' : '';
  const label = formatDayHeader(d.date);
  const ends = endPieces(d.ends).length;
  const dm = label.replace(/^\w+, /, '');
  const buttons = dayButtons(d.bets + d.ladders, !!note);
  const href: Record<'nba' | 'football' | 'board', { url: string; title: string }> = {
    nba: { url: nbaSlateUrl(d.date), title: `NBA Slate, ${dm}` },
    football: { url: footballDayUrl(d.date), title: `Football, ${dm}` },
    board: { url: whiteboardDayUrl(d.date), title: `Whiteboard, ${dm}` },
  };
  const btn = 'pointer-events-auto grid h-5 min-w-5 place-items-center rounded px-0.5 text-zinc-500 hover:bg-zinc-800 hover:text-white';
  return (
    <div className={`group relative min-h-0 ${d.inMonth ? '' : 'opacity-40'}`} role="gridcell" onPointerEnter={measure} data-testid="cal-cell" data-date={d.date}>
      {/* the whole day opens its panel; the buttons sit above it and never open it too */}
      <button
        className={`peer flex h-full w-full flex-col items-center justify-center rounded-md border px-1 pb-5 ${fill} ${isOpen ? 'border-sky-400 ring-1 ring-sky-400' : d.isToday ? 'border-zinc-300' : 'border-zinc-800'} hover:border-zinc-500`}
        onClick={open}
        aria-pressed={isOpen}
        aria-label={label}
        data-testid="cal-day"
        data-date={d.date}
        data-tone={toneName(d.net)}
        data-strength={d.strength}
        data-today={d.isToday ? 'true' : undefined}
        data-open={isOpen ? 'true' : undefined}
      >
        <span className="absolute left-1.5 top-1 text-xs tabular-nums text-zinc-500">{d.day}</span>
        {/* beside the day's number: the big day (BT-199, the one that gives way), how its ladders ended (BT-319), then the dot of a day with pending bets (BT-92) */}
        <span className="absolute left-6 right-1.5 top-0.5 flex items-start gap-1">
          <BigDayChip date={d.date} />
          <span className="ml-auto flex shrink-0 items-start gap-1">
            <LadderEnds ends={d.ends} stack className="flex flex-col items-end text-[11px] leading-[14px]" />
            {d.pending > 0 && <span className="mt-1 h-1.5 w-1.5 rounded-full bg-zinc-400" title={`${d.pending} pending`} data-testid="cal-pending" />}
          </span>
        </span>
        {/* BT-319: the figures stand clear of the corner's lines, as far as the day has room */}
        {ends > 0 && <span className="min-h-0 shrink" style={{ height: ends * 14 }} aria-hidden />}
        {settled && (
          <>
            <span className={`shrink-0 text-xl font-semibold leading-[22px] tabular-nums ${netTone(d.net)}`} data-testid="cal-net">
              {fmt(d.net!, true)}
            </span>
          </>
        )}
        {/* BT-195: the wins banked that day, beside the record and never in it */}
        <span className="max-w-full shrink-0 text-center text-[11px] leading-[14px]">
          {d.wins + d.losses > 0 && (
            <span className="mr-0.5 whitespace-nowrap text-xs tabular-nums text-zinc-400" data-testid="cal-record">
              {record(d.wins, d.losses)}
            </span>
          )}{' '}
          <BankedLine wins={d.banked} className="text-[11px]" testId="cal-banked" onPoint={setListing} />
        </span>
      </button>
      {buttons.length > 0 && (
        <div className="pointer-events-none absolute inset-x-1 bottom-1 flex items-center gap-0.5 overflow-hidden" data-testid="cal-buttons">
          {buttons.map((b) =>
            b === 'bets' ? (
              <button key={b} type="button" className={`${btn} ml-auto text-[11px] tabular-nums`} onClick={open} title={`Show the cards of ${dm}`} aria-label={`${betCountText(d.bets, d.ladders)}, ${dm}: show the cards`} data-testid="cal-btn-bets">
                {betCountText(d.bets, d.ladders)}
              </button>
            ) : b === 'note' ? (
              <button key={b} type="button" className={`${btn} text-amber-300/90`} onClick={show} title={`Note: ${firstLine(note)}`} aria-label={`Note of ${dm}`} data-testid="cal-btn-note">
                {ICON.note}
              </button>
            ) : (
              <a key={b} className={btn} href={href[b].url} target="_blank" rel="noopener noreferrer" title={href[b].title} aria-label={href[b].title} data-testid={`cal-btn-${b}`}>
                {ICON[b]}
              </a>
            ),
          )}
        </div>
      )}
      {listing && d.banked.length > 0 && (
        <div
          className={`pointer-events-none absolute z-20 w-80 rounded-md border border-zinc-700 bg-zinc-900 p-2 text-xs shadow-lg ${col === 0 ? 'left-0' : `${middle} ${slimSide}`} ${upOr}`}
          role="tooltip"
          data-testid="cal-banked-list"
        >
          <div className="mb-1 font-medium text-zinc-200">Banked on {label}</div>
          <BankedList wins={d.banked} fmt={fmt} />
        </div>
      )}
      {d.bets + d.ladders > 0 && !listing && (
        <div
          className={`pointer-events-none absolute z-20 hidden w-52 rounded-md border border-zinc-700 bg-zinc-900 p-2 text-xs shadow-lg peer-hover:block ${middle} ${col === 0 ? 'half:left-0 half:translate-x-0' : slimSide} ${upOr}`}
          role="tooltip"
          data-testid="cal-tip"
        >
          <div className="mb-1 font-medium text-zinc-200">{label}</div>
          <Line k="Wagered" v={fmt(d.wagered)} />
          <Line k="Net" v={settled ? fmt(d.net!, true) : '-'} />
          <Line k="ROI" v={formatPercent(d.roi, true)} />
          <Line k="Bets" v={`${d.bets}${d.pending ? ` (${d.pending} pending)` : ''}`} />
        </div>
      )}
    </div>
  );
}

function Line({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-2 tabular-nums">
      <span className="text-zinc-500">{k}</span>
      <span className="text-zinc-200">{v}</span>
    </div>
  );
}
