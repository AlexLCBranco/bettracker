'use client';

// BT-119: a tall drawer on the right of the window (never a small box, never a sideways scroll): the header pinned,
// the cards in 2 or 3 equal columns, in even rows read left to right (BT-196: tall cards first, then short ones, inside each
// size the Bets page's order), each card with what it made, lost or has banked. Esc or a click outside closes it.
// BT-91: the Calendar's day panel: the day's figures and links on top, then its bets as the very cards the gauntlet
// whiteboard draws (src/betkit/Cards.tsx, same width and gap, no second style). One component, so the first design is
// easy to change. Which bets: src/lib/dayPanel.ts. BT-93: the day's note sits under its figures.

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { useSituationGroups } from './OnlySituation';
import { useApp } from './AppProvider';
import { BankedLine } from './BankedDay';
import { DayNoteBlock } from './DayNote';
import { useUnitsView } from './Money';
import { Card } from '@/betkit/Cards';
import { useGameStart } from './useGameStart';
import { whenText } from '@/lib/dayRail';
import { rowBets } from '@/lib/dutch';
import type { CalendarDay } from '@/lib/calendar';
import { CARD_GAP, CARD_WIDTH, drawnCards } from '@/lib/cards';
import { tallFirst } from '@/lib/cardLayout';
import { betCountText, cardAmounts, cardHref, panelColumns, panelRows, panelWidth, PANEL_PAD } from '@/lib/dayPanel';
import { LadderLinks } from './LadderLinks';
import { LadderEnds } from './LadderEnds';
import { footballDayUrl, nbaSlateUrl, whiteboardDayUrl } from '@/lib/dayLinks';
import { formatDayHeader } from '@/lib/dates';
import { BigDayChip } from './BigDay';
import { groupHref } from '@/lib/groupFilter';
import { isLadder } from '@/lib/rollover';
import type { Bet } from '@/lib/types';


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

/** BT-271: a card with its game's day and start; of a rollover or ladder, the bet of this day's. */
function DayCard({ bets, date, ...card }: { bets: Bet[]; date: string } & ComponentProps<typeof Card>) {
  const mine = bets.filter((b) => (b.gameDate || b.placedDate) === date);
  const start = useGameStart(mine.length ? mine : bets);
  return <Card {...card} when={whenText(start?.day ?? (mine.length ? date : bets.map((b) => b.gameDate || b.placedDate).sort()[0]!), start?.text ?? '')} />;
}

export function DayPanel({ date, day, bets, fmt, close, step, canStep, open }: Props) {
  const { names, dutchNotes, labelTones, bets: all } = useApp();
  const only = useSituationGroups();
  const [unitsView] = useUnitsView();
  const cards = useMemo(() => {
    const rows = panelRows(bets, date, all);
    const drawn = drawnCards(rows.map((r) => r.row), { unitsView, names, dutchNotes, all });
    return tallFirst(drawn.map((x) => ({ row: rows.find((r) => r.row === x.row)!, card: x.card })), (x) => x.card);
  }, [bets, date, all, unitsView, names, dutchNotes]);
  // as many columns as the window fits (2 or 3)
  const [winWidth, setWinWidth] = useState(1920);
  useEffect(() => {
    const on = () => setWinWidth(window.innerWidth);
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  const columns = panelColumns(winWidth, cards.length);
  // a click outside closes it (a day cell does its own opening and closing; a dialog over it is its own)
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const on = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (!t || !t.isConnected || ref.current?.contains(t) || t.closest('[data-testid=cal-cell], [data-testid=page-history], [role=dialog], [role=tab], a') || document.querySelector('[role=dialog]')) return;
      close();
    };
    document.addEventListener('mousedown', on);
    return () => document.removeEventListener('mousedown', on);
  }, [close]);
  const link = 'rounded px-1 text-[11px] font-semibold leading-5 text-zinc-400 hover:bg-zinc-800 hover:text-white';
  const label = formatDayHeader(date);

  return (
    <aside ref={ref} className="fixed inset-y-0 right-0 z-40 flex flex-col border-l border-zinc-700 bg-zinc-950 shadow-2xl shadow-black" style={{ width: panelWidth(columns) }} data-columns={columns} aria-label={`Bets of ${label}`} data-testid="day-panel" data-date={date}>
      <div className="shrink-0 border-b border-zinc-800 px-3 py-2" data-testid="panel-header">
        <div className="flex items-center gap-1">
          <button className="btn px-2 py-0.5" onClick={() => step(-1)} disabled={!canStep.prev} aria-label="Previous day with bets" title="Previous day with bets (←)" data-testid="panel-prev">
            ‹
          </button>
          <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
            <h3 className="truncate font-semibold" data-testid="panel-date">
              {label}
            </h3>
            <BigDayChip date={date} />
          </div>
          <button className="btn px-2 py-0.5" onClick={() => step(1)} disabled={!canStep.next} aria-label="Next day with bets" title="Next day with bets (→)" data-testid="panel-next">
            ›
          </button>
          <button className="btn ml-1 px-2 py-0.5" onClick={close} aria-label="Close" title="Close (Esc)" data-testid="panel-close">
            ×
          </button>
        </div>
        {day && (day.bets > 0 || day.ladders > 0 || day.banked.length > 0) && (
          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs tabular-nums text-zinc-400" data-testid="panel-figures">
            <span className={`text-base font-bold ${netTone(day.net)}`} data-testid="panel-net">
              {day.net == null ? '-' : fmt(day.net, true)}
            </span>
            {day.wins + day.losses > 0 && <span className="text-zinc-300" data-testid="panel-record">{`${day.wins}W-${day.losses}L`}</span>}
            <LadderEnds ends={day.ends} />
            <span data-testid="panel-wagered">Wagered {fmt(day.wagered)}</span>
            <span data-testid="panel-count">
              {betCountText(day.bets, day.ladders)}
              {day.pending ? ` · ${day.pending} pending` : ''}
            </span>
            <BankedLine wins={day.banked} all testId="panel-banked" />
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
          <Link className={`${link} ml-auto`} href={groupHref([...only, { kind: 'day', key: date }])} data-testid="panel-open-bets">
            Open in Bets →
          </Link>
        </div>
        {/* BT-93: the day's note, written and read here */}
        <DayNoteBlock date={date} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden" style={{ padding: PANEL_PAD, scrollbarGutter: 'stable' }} data-testid="panel-scroll">
        {cards.length === 0 ? (
          <p className="py-6 text-center text-sm text-zinc-500" data-testid="panel-empty">
            {day?.banked.length ? 'What was banked this day is listed on the day of its newest bet' : day?.bets ? 'The bet won this day became the first rung of a ladder: it is listed on that ladder’s day' : `No bets on ${label}`}
          </p>
        ) : (
          <div className="grid" style={{ gridTemplateColumns: `repeat(${columns}, ${CARD_WIDTH}px)`, columnGap: CARD_GAP, rowGap: CARD_GAP / 2 }} data-testid="panel-cards">
            {cards.map(({ row, card: c }) => (
              <div key={c.key} className="relative flex">
              <button
                type="button"
                className="flex rounded-lg text-left outline-offset-2 hover:brightness-125"
                onClick={() => open(cardHref(date, c.key))}
                title="Open this bet on the Bets page"
                data-testid="panel-card"
                data-key={c.key}
              >
                <DayCard card={c} bets={rowBets(row.row)} date={date} tones={labelTones} {...cardAmounts(row, all, unitsView, c.times)} />
              </button>
              {/* BT-245: in the gap under the card, so no card grows and nothing is covered */}
              {row.row.kind === 'rollover' && isLadder(row.row.bets) && <LadderLinks id={row.row.rolloverId} tight className="absolute right-1 top-full" />}
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
