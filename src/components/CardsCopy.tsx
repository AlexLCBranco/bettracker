'use client';

// BT-75: "Copy cards": a day's bets (or the selected rows) as one picture of small cards on the clipboard, to paste on
// the gauntlet whiteboard. The cards are drawn off screen, only for the copy; what they say is src/lib/cards.ts and
// how they look is src/betkit/Cards.tsx (BT-82: the same drawing the whiteboard's betkit uses).

import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { useApp } from './AppProvider';
import { canvasToBlob, copyPng, renderToCanvas } from './copyAsImage';
import { useUnitsView } from './Money';
import { CardSheet } from '@/betkit/Cards';
import { betCards, copiedText, type BetCard } from '@/lib/cards';
import type { BetRow } from '@/lib/dutch';
import type { LabelTones } from '@/lib/labelTone';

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
