'use client';

// BT-91: the Calendar's day panel: the day's figures and links on top, then its bets as the very cards the gauntlet
// whiteboard draws (src/betkit/Cards.tsx, same width and gap, no second style). One component, so the first design is
// easy to change. Which bets: src/lib/dayPanel.ts. BT-93: the day's note sits under its figures.

import Link from 'next/link';
import { useMemo } from 'react';
import { useApp } from './AppProvider';
import { DayNoteBlock } from './DayNote';
import { useUnitsView } from './Money';
import { Card } from '@/betkit/Cards';
import type { CalendarDay } from '@/lib/calendar';
import { CARD_GAP, CARD_WIDTH, betCards } from '@/lib/cards';
import { cardHref, dayRows } from '@/lib/dayPanel';
import { footballDayUrl, nbaSlateUrl, whiteboardDayUrl } from '@/lib/dayLinks';
import { formatDayHeader } from '@/lib/dates';
import { groupHref } from '@/lib/groupFilter';
import type { Bet } from '@/lib/types';

/** Two cards side by side, as on the whiteboard. */
export const PANEL_COLUMNS = 2;
const PANEL_PAD = 12;
/** The panel's width: two cards, their gap and its own padding. */
export const PANEL_WIDTH = PANEL_COLUMNS * CARD_WIDTH + (PANEL_COLUMNS - 1) * CARD_GAP + 2 * PANEL_PAD;

const netTone = (n: number | null) => (n == null || n === 0 ? 'text-zinc-300' : n > 0 ? 'text-emerald-300' : 'text-red-300');

interface Props {
  date: string;
  /** The day's figures as the calendar cell has them; null when the day is not in the grid. */
  day: CalendarDay | null;
  /** The bets of the money shown (not in units: the cards write units themselves). */
  bets: Bet[];
  fmt(n: number, signed?: boolean): string;
  close(): void;
  step(delta: -1 | 1): void;
  canStep: { prev: boolean; next: boolean };
  open(href: string): void;
}

export function DayPanel({ date, day, bets, fmt, close, step, canStep, open }: Props) {
  const { names, dutchNotes, labelTones, bets: all } = useApp();
  const [unitsView] = useUnitsView();
  const cards = useMemo(() => betCards(dayRows(bets, date), { unitsView, names, dutchNotes, all }), [bets, date, unitsView, names, dutchNotes, all]);
  const link = 'rounded px-1 text-[11px] font-semibold leading-5 text-zinc-400 hover:bg-zinc-800 hover:text-white';
  const label = formatDayHeader(date);

  return (
    <aside className="flex min-h-0 shrink-0 flex-col rounded-md border border-zinc-800 bg-zinc-950" style={{ width: PANEL_WIDTH }} aria-label={`Bets of ${label}`} data-testid="day-panel" data-date={date}>
      <div className="border-b border-zinc-800 px-3 py-2">
        <div className="flex items-center gap-1">
          <button className="btn px-2 py-0.5" onClick={() => step(-1)} disabled={!canStep.prev} aria-label="Previous day with bets" title="Previous day with bets (←)" data-testid="panel-prev">
            ‹
          </button>
          <h3 className="flex-1 truncate text-center font-semibold" data-testid="panel-date">
            {label}
          </h3>
          <button className="btn px-2 py-0.5" onClick={() => step(1)} disabled={!canStep.next} aria-label="Next day with bets" title="Next day with bets (→)" data-testid="panel-next">
            ›
          </button>
          <button className="btn ml-1 px-2 py-0.5" onClick={close} aria-label="Close" title="Close (Esc)" data-testid="panel-close">
            ×
          </button>
        </div>
        {day && day.bets > 0 && (
          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs tabular-nums text-zinc-400" data-testid="panel-figures">
            <span className={`text-base font-bold ${netTone(day.net)}`} data-testid="panel-net">
              {day.net == null ? '-' : fmt(day.net, true)}
            </span>
            {day.wins + day.losses > 0 && <span className="text-zinc-300" data-testid="panel-record">{`${day.wins}W-${day.losses}L`}</span>}
            <span data-testid="panel-wagered">Wagered {fmt(day.wagered)}</span>
            <span data-testid="panel-count">
              {day.bets} {day.bets === 1 ? 'bet' : 'bets'}
              {day.pending ? ` · ${day.pending} pending` : ''}
            </span>
          </div>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-0.5" data-testid="panel-links">
          <a className={link} href={nbaSlateUrl(date)} target="_blank" rel="noopener noreferrer" data-testid="panel-link-nba">
            NBA
          </a>
          <a className={link} href={footballDayUrl(date)} target="_blank" rel="noopener noreferrer" data-testid="panel-link-football">
            Football
          </a>
          <a className={link} href={whiteboardDayUrl(date)} target="_blank" rel="noopener noreferrer" data-testid="panel-link-board">
            Board
          </a>
          <Link className={`${link} ml-auto`} href={groupHref([{ kind: 'day', key: date }])} data-testid="panel-open-bets">
            Open in Bets →
          </Link>
        </div>
        {/* BT-93: the day's note, written and read here */}
        <DayNoteBlock date={date} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto" style={{ padding: PANEL_PAD }} data-testid="panel-scroll">
        {cards.length === 0 ? (
          <p className="py-6 text-center text-sm text-zinc-500" data-testid="panel-empty">
            No bets on {label}
          </p>
        ) : (
          <div className="grid items-start" style={{ gridTemplateColumns: `repeat(${PANEL_COLUMNS}, ${CARD_WIDTH}px)`, gap: CARD_GAP }} data-testid="panel-cards">
            {cards.map((c) => (
              <button key={c.key} type="button" className="block rounded-lg text-left outline-offset-2 hover:brightness-125" onClick={() => open(cardHref(date, c.key))} title="Open this bet on the Bets page" data-testid="panel-card" data-key={c.key}>
                <Card card={c} tones={labelTones} />
              </button>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
