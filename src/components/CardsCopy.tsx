'use client';

// BT-75: "Copy cards": a day's bets (or the selected rows) as one picture of small cards on the clipboard, to paste on
// the gauntlet whiteboard. The cards are drawn off screen, only for the copy; what they say is src/lib/cards.ts.

import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { useApp } from './AppProvider';
import { canvasToBlob, copyPng, renderToCanvas } from './copyAsImage';
import { MONEY_TEXT } from './moneyStyle';
import { TONE_BADGE, TONE_EDGE } from './tone';
import { useUnitsView } from './Money';
import { betCards, cardColumns, copiedText, CARD_GAP, CARD_WIDTH, type BetCard, type CardLine, type CardPill } from '@/lib/cards';
import type { BetRow } from '@/lib/dutch';
import { toneOf, TONE_CHIP, type LabelTones } from '@/lib/labelTone';

const Pill = ({ pill, small }: { pill: CardPill; small?: boolean }) => (
  <span className={`shrink-0 whitespace-nowrap rounded-full font-medium ${small ? 'px-1.5 text-[10px] leading-4' : 'px-2 py-0.5 text-xs'} ${TONE_BADGE[pill.tone]}`}>{pill.label}</span>
);

function Line({ line }: { line: CardLine }) {
  return (
    <li className="border-t border-zinc-800 py-1" data-testid="card-line">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-zinc-200 [overflow-wrap:anywhere]">{line.text}</span>
        <Pill pill={line.pill} small />
      </div>
      {(line.odds || line.stake || line.actual) && (
        <div className="text-[11px] leading-4 tabular-nums text-zinc-500">
          {[line.odds && `@ ${line.odds}`, line.stake].filter(Boolean).join(' · ')}
          {line.actual && <span className="text-zinc-400">{line.odds || line.stake ? ' · ' : ''}{line.actual}</span>}
        </div>
      )}
    </li>
  );
}

function Card({ card, tones }: { card: BetCard; tones: LabelTones }) {
  return (
    <div className={`rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2.5 font-sans text-zinc-100 ${TONE_EDGE[card.pill.tone]}`} style={{ width: CARD_WIDTH }} data-testid="bet-card" data-kind={card.kind}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-semibold leading-5 [overflow-wrap:anywhere]">{card.title}</span>
        <Pill pill={card.pill} />
      </div>
      {card.game && <div className="mt-0.5 text-[11px] leading-4 text-zinc-400 [overflow-wrap:anywhere]">{card.game}</div>}
      <div className="mt-1.5 flex items-baseline gap-3 tabular-nums">
        <span className="text-base font-bold">@ {card.odds}</span>
        <span className={`text-sm font-semibold ${MONEY_TEXT[card.money] || 'text-zinc-300'}`}>{card.stake}</span>
      </div>
      {(card.noBrainer || card.label) && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {card.noBrainer && <span className="whitespace-nowrap rounded bg-yellow-400/25 px-1 text-[10px] font-bold uppercase leading-4 tracking-wide text-yellow-200">No brainer</span>}
          {card.label && <span className={`rounded px-1 text-[10px] font-bold uppercase leading-4 tracking-wide ${TONE_CHIP[toneOf(tones, card.label)]}`}>{card.label}</span>}
        </div>
      )}
      {card.actual && <div className="mt-1.5 text-xs text-zinc-300 [overflow-wrap:anywhere]">→ {card.actual}</div>}
      {card.lines.length > 0 && <ul className="mt-2">{card.lines.map((l, i) => <Line key={i} line={l} />)}</ul>}
    </div>
  );
}

/** The picture: equal-width columns, transparent between and around the cards. */
export function CardSheet({ cards, tones }: { cards: BetCard[]; tones: LabelTones }) {
  return (
    <div className="grid items-start" style={{ gridTemplateColumns: `repeat(${cardColumns(cards.length)}, ${CARD_WIDTH}px)`, gap: CARD_GAP, width: 'max-content', background: 'transparent' }} data-testid="card-sheet">
      {cards.map((c) => (
        <Card key={c.key} card={c} tones={tones} />
      ))}
    </div>
  );
}

/** Draws the cards off screen and returns their PNG. */
async function cardsPng(cards: BetCard[], tones: LabelTones): Promise<Blob> {
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:-100000px;top:0;pointer-events:none;';
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    flushSync(() => root.render(<CardSheet cards={cards} tones={tones} />));
    await document.fonts.ready;
    return await canvasToBlob(await renderToCanvas(host.firstElementChild as HTMLElement));
  } finally {
    root.unmount();
    host.remove();
  }
}

/** Copies these rows as cards; says "Copied 3 cards", or why it could not. `busy` while the picture is drawn. */
export function useCopyCards(): { copy(rows: BetRow[]): Promise<void>; busy: boolean } {
  const { names, dutchNotes, bets, labelTones, notify } = useApp();
  const [unitsView] = useUnitsView();
  const [busy, setBusy] = useState(false);
  const copy = async (rows: BetRow[]) => {
    if (busy || !rows.length) return;
    const cards = betCards(rows, { unitsView, names, dutchNotes, all: bets });
    setBusy(true);
    try {
      await copyPng(() => cardsPng(cards, labelTones));
      notify(copiedText(cards.length));
    } catch (e) {
      notify(`Could not copy the cards: ${(e as Error).message}`, 'error');
    } finally {
      setBusy(false);
    }
  };
  return { copy, busy };
}

/** The day header's button. */
export function CopyCardsButton({ rows, date }: { rows: BetRow[]; date: string }) {
  const { copy, busy } = useCopyCards();
  return (
    <button
      type="button"
      className="rounded px-1 text-[10px] font-semibold leading-4 text-zinc-500 hover:bg-zinc-800 hover:text-white disabled:opacity-50"
      disabled={busy}
      onClick={(e) => {
        e.stopPropagation();
        void copy(rows);
      }}
      title="Copy this day's bets as a picture of cards (paste it on the whiteboard)"
      aria-label={`Copy cards of ${date}`}
      data-testid="copy-cards"
    >
      {busy ? 'Copying…' : 'Copy cards'}
    </button>
  );
}
