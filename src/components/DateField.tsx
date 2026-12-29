'use client';

// BT-268: THE date box, wherever the app has one: dd/mm/yyyy typed, with "‹" and "›" for the day before and after. BT-317:
// or, with `calendar`, no box to type in: "‹", a button that opens a month, "›" and "Today".
import { useState, type KeyboardEvent } from 'react';
import { formatDate, parseDateInput, stepDate, todayISO } from '@/lib/dates';
import { MonthPicker } from './MonthPicker';

interface Props {
  value: string;
  onChange(v: string): void;
  /** An arrow was pressed, for a box that saves when it is left: the box may not have the cursor to lose. */
  onStep?(v: string): void;
  'aria-label': string;
  autoFocus?: boolean;
  onBlur?(): void;
  onKeyDown?(e: KeyboardEvent<HTMLInputElement>): void;
  placeholder?: string;
  title?: string;
  /** The room of the whole thing: it fills its place unless told. */
  className?: string;
  /** In a line of small boxes. */
  small?: boolean;
  /** BT-317: the calendar look; the days that carry a dot in its month. Every change is a whole date. */
  calendar?: ReadonlySet<string>;
}

/** BT-317: as calendarkit's date control (its PeriodNav.tsx): the buttons never move, so one can be clicked again and again. */
function CalendarLook({ value, onChange, marked, label, className }: { value: string; onChange(v: string): void; marked: ReadonlySet<string>; label: string; className: string }) {
  const [from, setFrom] = useState<HTMLElement | null>(null);
  const today = todayISO();
  const date = parseDateInput(value) ?? today;
  const part = 'grid h-7 place-items-center text-zinc-300 hover:bg-white/10 hover:text-white';
  const arrow = (days: 1 | -1) => (
    <button type="button" className={`${part} w-5`} title={days < 0 ? 'Day before' : 'Day after'} aria-label={days < 0 ? 'Day before' : 'Day after'} onClick={() => onChange(stepDate(formatDate(date), days)!)}>
      {days < 0 ? '‹' : '›'}
    </button>
  );
  return (
    <span className={`flex items-center gap-1 ${className}`} role="group" aria-label={label} data-testid="date-field">
      <span className="flex overflow-hidden rounded-md border border-zinc-700 bg-zinc-900">
        {arrow(-1)}
        <button
          type="button"
          className={`${part} w-7 ${from ? 'bg-white/10 text-[#4ea1ff]' : ''}`}
          title="Pick a date"
          aria-label="Pick a date"
          aria-haspopup="dialog"
          aria-expanded={!!from}
          onClick={(e) => setFrom(from ? null : e.currentTarget)}
        >
          <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
            <rect x="1.5" y="3" width="13" height="11.5" rx="2" fill="none" stroke="currentColor" strokeWidth="1.4" />
            <path d="M1.5 6.5h13M5 1.5v3M11 1.5v3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            <rect x="4" y="8.5" width="2.2" height="2.2" rx=".4" fill="currentColor" />
          </svg>
        </button>
        {arrow(1)}
      </span>
      <button type="button" className="text-xs font-semibold text-indigo-200 enabled:hover:underline disabled:opacity-35" title={date === today ? 'Today is shown' : 'Back to today'} disabled={date === today} onClick={() => onChange(formatDate(today))} data-testid="date-today">
        Today
      </button>
      {from && (
        <MonthPicker
          key={date}
          date={date}
          today={today}
          marked={marked}
          anchor={from}
          onClose={() => setFrom(null)}
          onPick={(d) => {
            setFrom(null);
            from.focus({ preventScroll: true });
            if (d !== date) onChange(formatDate(d));
          }}
        />
      )}
    </span>
  );
}

/**
 * Also takes "22/11", "t" (today), "y" (yesterday), "tomorrow"; normalized on blur. The arrows are in the box's own room and
 * height, so nothing around it moves. They come after the box in the page and never take the cursor: a <label> around
 * it names (and a click on it goes to) the box, and Tab goes from box to box.
 */
export function DateField({ value, onChange, onStep, onBlur, className = 'w-full', small, calendar, placeholder = 'dd/mm/yyyy', ...rest }: Props) {
  if (calendar) return <CalendarLook value={value} onChange={onChange} marked={calendar} label={rest['aria-label']} className={className} />;
  const bad = value.trim() !== '' && !parseDateInput(value);
  const arrow = (days: 1 | -1) => (
    <button
      type="button"
      tabIndex={-1}
      className={`w-3.5 shrink-0 border border-zinc-700 bg-zinc-900 text-center leading-none text-zinc-400 hover:bg-zinc-800 hover:text-white ${days < 0 ? 'order-first rounded-l-md border-r-0' : 'rounded-r-md border-l-0'}`}
      title={days < 0 ? 'Day before' : 'Day after'}
      aria-label={days < 0 ? 'Day before' : 'Day after'}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        e.stopPropagation();
        const next = stepDate(value, days);
        if (!next) return;
        onChange(next);
        onStep?.(next);
      }}
    >
      {days < 0 ? '‹' : '›'}
    </button>
  );
  return (
    <span className={`flex min-w-0 ${className}`} data-testid="date-field">
      <input
        {...rest}
        className={`field min-w-0 flex-1 rounded-none px-px text-center ${small ? 'py-0.5 text-xs' : 'text-[13px] leading-5 tracking-tight'} ${bad ? 'border-red-500' : ''}`}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          const iso = parseDateInput(value);
          if (iso) onChange(formatDate(iso));
          onBlur?.();
        }}
        aria-invalid={bad || undefined}
      />
      {arrow(-1)}
      {arrow(1)}
    </span>
  );
}
