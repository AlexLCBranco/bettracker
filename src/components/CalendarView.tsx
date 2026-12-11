'use client';

// BT-69: the Analytics Calendar tab: one month as a grid of Monday-to-Sunday weeks, each day green or red with its
// net, a Week column on the right. Figures from `calendarMonth` (src/lib/calendar.ts).
// BT-91: a click on a day opens its panel on the right (src/components/DayPanel.tsx); the grid narrows beside it.

import { useEffect, useMemo, useRef, useState } from 'react';
import { DayPanel } from './DayPanel';
import { useFillHeight } from './useFillHeight';
import { betDays, stepDay } from '@/lib/dayPanel';
import { addMonths, calendarMonth, monthTitle, type CalendarDay } from '@/lib/calendar';
import { formatDayHeader } from '@/lib/dates';
import { formatPercent } from '@/lib/stats';
import type { Bet } from '@/lib/types';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
// the fill by strength 1-4 (whole class names, so Tailwind sees them)
const GREEN = ['', 'bg-emerald-500/10', 'bg-emerald-500/20', 'bg-emerald-500/30', 'bg-emerald-500/45'];
const RED = ['', 'bg-red-500/10', 'bg-red-500/20', 'bg-red-500/30', 'bg-red-500/45'];
const netTone = (n: number | null) => (n == null || n === 0 ? 'text-zinc-300' : n > 0 ? 'text-emerald-300' : 'text-red-300');
const toneName = (n: number | null) => (n == null ? 'none' : n > 0 ? 'green' : n < 0 ? 'red' : 'even');
const record = (w: number, l: number) => (w + l > 0 ? `${w}W-${l}L` : '');

interface Props {
  bets: Bet[];
  /** BT-91: the bets of the money shown, not in units, for the day panel's cards. */
  cardBets: Bet[];
  month: string;
  today: string;
  setMonth(month: string | null): void;
  fmt(n: number, signed?: boolean): string;
  /** BT-91: a card click: the Bets page address to open. */
  openHref(href: string): void;
  openWeek(monday: string): void;
}

export function CalendarView({ bets, cardBets, month, today, setMonth, fmt, openHref, openWeek }: Props) {
  const cal = useMemo(() => calendarMonth(bets, month, today), [bets, month, today]);
  // BT-91: the day whose panel is open
  const [open, setOpen] = useState<string | null>(null);
  const days = useMemo(() => betDays(bets), [bets]);
  const openDay = open ? (cal.weeks.flatMap((w) => w.days).find((d) => d.date === open) ?? null) : null;
  const toggleDay = (date: string) => setOpen((o) => (o === date ? null : date));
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
    <section className="card p-5" data-testid="calendar">
      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        <div className="flex items-center gap-1">
          <button className="btn px-2" onClick={() => go(-1)} aria-label="Previous month" title="Previous month (←)" data-testid="cal-prev">
            ‹
          </button>
          <h2 className="w-40 text-center font-semibold" data-testid="cal-title">
            {monthTitle(month)}
          </h2>
          <button className="btn px-2" onClick={() => go(1)} aria-label="Next month" title="Next month (→)" data-testid="cal-next">
            ›
          </button>
        </div>
        <span className={`text-lg font-bold tabular-nums ${netTone(cal.net)}`} data-testid="cal-month-net">
          {cal.net == null ? '-' : fmt(cal.net, true)}
        </span>
        <span className="text-sm tabular-nums text-zinc-400" data-testid="cal-month-record">
          {record(cal.wins, cal.losses) || 'no settled bets'}
        </span>
        <span className="text-sm tabular-nums text-zinc-400" data-testid="cal-month-days">
          <span className="text-emerald-400">{cal.greenDays}</span> green · <span className="text-red-400">{cal.redDays}</span> red
        </span>
        {month !== thisMonth && (
          <button className="btn ml-auto text-sm" onClick={() => setMonth(null)} data-testid="cal-this-month">
            This month
          </button>
        )}
      </div>

      <div ref={body} className="flex gap-3" style={{ height }} data-testid="cal-body">
      <div className="grid min-w-0 flex-1 grid-cols-[repeat(7,minmax(0,1fr))_6.5rem] content-start gap-1" role="grid" aria-label={`Calendar ${monthTitle(month)}`}>
        {[...WEEKDAYS, 'Week'].map((d) => (
          <div key={d} className={`pb-1 text-center text-xs text-zinc-500 ${d === 'Week' ? 'pl-2' : ''}`}>
            {d}
          </div>
        ))}
        {cal.weeks.map((w) => (
          <div key={w.from} className="contents" role="row">
            {w.days.map((d) => (
              <DayCell key={d.date} d={d} fmt={fmt} open={() => toggleDay(d.date)} isOpen={d.date === open} />
            ))}
            <button
              className={`ml-1 flex h-[5.5rem] flex-col items-end justify-center rounded-md border border-zinc-800 bg-zinc-950 px-2 text-right ${w.bets ? 'hover:border-zinc-600' : 'cursor-default'}`}
              onClick={w.bets ? () => openWeek(w.from) : undefined}
              disabled={!w.bets}
              aria-label={`Week of ${formatDayHeader(w.from)}`}
              title={w.bets ? 'Show this week’s bets' : undefined}
              data-testid="cal-week"
              data-week={w.from}
            >
              <span className={`text-sm font-semibold tabular-nums ${netTone(w.net)}`} data-testid="cal-week-net">
                {w.net == null ? '' : fmt(w.net, true)}
              </span>
              <span className="text-[11px] tabular-nums text-zinc-500">{record(w.wins, w.losses)}</span>
            </button>
          </div>
        ))}
      </div>
      {open && (
        <DayPanel
          date={open}
          day={openDay}
          bets={cardBets}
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

function DayCell({ d, fmt, open, isOpen }: { d: CalendarDay; fmt(n: number, signed?: boolean): string; open(): void; isOpen: boolean }) {
  const fill = d.net == null || d.net === 0 ? '' : (d.net > 0 ? GREEN : RED)[d.strength];
  const settled = d.net != null;
  return (
    <div className={`group relative ${d.inMonth ? '' : 'opacity-40'}`} role="gridcell">
      <button
        className={`flex h-[5.5rem] w-full flex-col items-center justify-center rounded-md border px-1 ${fill} ${isOpen ? 'border-sky-400 ring-1 ring-sky-400' : d.isToday ? 'border-zinc-300' : 'border-zinc-800'} hover:border-zinc-500`}
        onClick={open}
        aria-pressed={isOpen}
        aria-label={formatDayHeader(d.date)}
        data-testid="cal-day"
        data-date={d.date}
        data-tone={toneName(d.net)}
        data-strength={d.strength}
        data-today={d.isToday ? 'true' : undefined}
        data-open={isOpen ? 'true' : undefined}
      >
        <span className="absolute left-1.5 top-1 text-[11px] tabular-nums text-zinc-500">{d.day}</span>
        {d.pending > 0 && <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-zinc-400" title={`${d.pending} pending`} data-testid="cal-pending" />}
        {settled && (
          <>
            <span className={`text-sm font-semibold tabular-nums ${netTone(d.net)}`} data-testid="cal-net">
              {fmt(d.net!, true)}
            </span>
            <span className="text-[11px] tabular-nums text-zinc-400" data-testid="cal-record">
              {record(d.wins, d.losses)}
            </span>
          </>
        )}
      </button>
      {d.bets > 0 && (
        <div
          className="pointer-events-none absolute left-1/2 top-full z-20 mt-1 hidden w-44 -translate-x-1/2 rounded-md border border-zinc-700 bg-zinc-900 p-2 text-xs shadow-lg group-hover:block"
          role="tooltip"
          data-testid="cal-tip"
        >
          <div className="mb-1 font-medium text-zinc-200">{formatDayHeader(d.date)}</div>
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
