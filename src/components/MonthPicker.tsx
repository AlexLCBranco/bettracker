'use client';

// BT-317: a month to click a day in, copied from the private calendarkit's date picker (its src/components/DatePicker.tsx,
// MonthNavigator.tsx and period-nav.css, whose look this is): change it there first. A dot marks a day with a bet, and it
// is drawn over the page, so the panel it opens from never cuts it.

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { addMonths, monthCells, monthTitle } from '@/lib/calendar';
import { addDays, formatGameDay } from '@/lib/dates';

const GAP = 6;
const HEADS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const STEP: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
const TURN = 'h-9 w-9 rounded-lg border border-[#2a2f3a] text-lg leading-none hover:border-[#4ea1ff]';
const DOT = 'h-1.5 w-1.5 rounded-full bg-emerald-400';

interface Props {
  /** The day shown now: its month opens, it is filled and has the focus. */
  date: string;
  today: string;
  /** The days with a dot. */
  marked: ReadonlySet<string>;
  /** The button it opened from. */
  anchor: HTMLElement;
  onPick(date: string): void;
  /** Esc, or a click anywhere else. */
  onClose(): void;
}

export function MonthPicker({ date, today, marked, anchor, onPick, onClose }: Props) {
  const [month, setMonth] = useState(date.slice(0, 7));
  const box = useRef<HTMLDivElement>(null);
  /** The day to focus after the next drawing: on opening, and when an arrow key turned the month. */
  const focus = useRef<string | null>(date);
  const close = useEffectEvent(onClose);

  // under the button, whole on the screen; a scroll of the panel or a new window size takes it along
  useLayoutEffect(() => {
    const place = () => {
      const el = box.current!;
      const at = anchor.getBoundingClientRect();
      el.style.left = `${Math.max(8, Math.min(at.left + at.width / 2 - el.offsetWidth / 2, document.body.clientWidth - el.offsetWidth - 8))}px`;
      el.style.top = `${Math.max(8, Math.min(at.bottom + GAP, window.innerHeight - el.offsetHeight - 8))}px`;
    };
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [anchor, month]);
  useEffect(() => {
    if (focus.current) box.current?.querySelector<HTMLElement>(`[data-date="${focus.current}"]`)?.focus({ preventScroll: true });
    focus.current = null;
  }, [month]);
  useEffect(() => {
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      // the button closes it itself
      if (!box.current?.contains(t) && !anchor.contains(t)) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      close();
      anchor.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', key, true);
    };
  }, [anchor]);

  const onKey = (e: ReactKeyboardEvent) => {
    const from = (e.target as HTMLElement).dataset.date;
    if (!STEP[e.key] || !from) return;
    e.preventDefault();
    const to = addDays(from, STEP[e.key]!);
    if (to.slice(0, 7) === month) return box.current?.querySelector<HTMLElement>(`[data-date="${to}"]`)?.focus();
    focus.current = to;
    setMonth(to.slice(0, 7));
  };
  const turn = (by: 1 | -1) => (
    <button type="button" className={TURN} aria-label={by < 0 ? 'Previous month' : 'Next month'} title={by < 0 ? 'Previous month' : 'Next month'} onClick={() => setMonth(addMonths(month, by))}>
      {by < 0 ? '‹' : '›'}
    </button>
  );
  return createPortal(
    <div ref={box} role="dialog" aria-label="Pick a date" className="fixed left-0 top-0 z-20 w-[340px] max-w-[calc(100vw-16px)] rounded-[10px] border border-[#2a2f3a] bg-[#0f1115] p-2.5 text-sm text-[#e6e8ec] shadow-2xl" data-testid="month-picker">
      <div className="mb-2 flex items-center justify-between">
        {turn(-1)}
        <h3 className="font-semibold" aria-live="polite" data-testid="month-title">
          {monthTitle(month)}
        </h3>
        {turn(1)}
      </div>
      <div className="grid grid-cols-7 gap-1" onKeyDown={onKey}>
        {HEADS.map((d) => (
          <span key={d} className="text-center text-[11px] text-[#8b93a3]">
            {d}
          </span>
        ))}
        {monthCells(month).map((d, i) => {
          if (!d) return <span key={`x${i}`} />;
          const on = d === date;
          const now = d === today;
          const bet = marked.has(d);
          return (
            <button
              key={d}
              type="button"
              className={`relative h-[42px] rounded-md border text-base font-semibold tabular-nums hover:border-[#4ea1ff] ${on ? 'border-[#4ea1ff] bg-[#4ea1ff] text-[#0b1220]' : now ? 'border-[#4ea1ff] text-[#4ea1ff]' : 'border-[#2a2f3a] bg-[#171a21]'} ${now ? (on ? 'ring-2 ring-white' : 'ring-1 ring-inset ring-[#4ea1ff]') : ''}`}
              aria-label={`${formatGameDay(d)}${now ? ', today' : ''}${bet ? ', with a bet' : ''}`}
              aria-current={now ? 'date' : undefined}
              aria-pressed={on}
              onClick={() => onPick(d)}
              data-date={d}
            >
              {Number(d.slice(8))}
              {bet && <i className={`absolute right-[3px] top-[3px] ${DOT} ${on ? 'ring-[1.5px] ring-[#0b1220]' : ''}`} data-testid="bet-dot" />}
            </button>
          );
        })}
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-[11px] text-[#8b93a3]">
        <i className={DOT} /> A day with a bet
      </p>
    </div>,
    document.body,
  );
}
