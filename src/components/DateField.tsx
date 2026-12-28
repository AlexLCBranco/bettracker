'use client';

// BT-268: THE date box, wherever the app has one: dd/mm/yyyy typed, with "‹" and "›" for the day before and after.
import type { KeyboardEvent } from 'react';
import { formatDate, parseDateInput, stepDate } from '@/lib/dates';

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
}

/**
 * Also takes "22/11", "t" (today), "y" (yesterday), "tomorrow"; normalized on blur. The arrows are in the box's own room and
 * height, so nothing around it moves. They come after the box in the page and never take the cursor: a <label> around
 * it names (and a click on it goes to) the box, and Tab goes from box to box.
 */
export function DateField({ value, onChange, onStep, onBlur, className = 'w-full', small, placeholder = 'dd/mm/yyyy', ...rest }: Props) {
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
