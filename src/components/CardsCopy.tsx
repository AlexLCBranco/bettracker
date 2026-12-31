'use client';

// BT-75: "Copy cards": a day's bets (or the selected rows) as one picture of small cards on the clipboard, to paste on
// the gauntlet whiteboard. The cards are drawn off screen, only for the copy; what they say is src/lib/cards.ts and
// how they look is src/betkit/Cards.tsx (BT-82: the same drawing the whiteboard's betkit uses).

import { useState } from 'react';
import { useApp } from './AppProvider';
import { copyPng } from './copyAsImage';
import { drawPng } from './picture';
import { useUnitsView } from './Money';
import { CardSheet } from '@/betkit/Cards';
import { betCards, copiedText, type BetCard } from '@/lib/cards';
import type { BetRow } from '@/lib/dutch';
import { pickMarks } from '@/lib/pickMarks';
import type { LabelTones } from '@/lib/labelTone';

/** Draws the cards off screen and returns their PNG. */
export const cardsPng = (cards: BetCard[], tones: LabelTones): Promise<Blob> => drawPng(<CardSheet cards={cards} tones={tones} />);

/** Copies these rows as cards; says "Copied 3 cards" (or `done`), or why it could not. `busy` while the picture is drawn. */
export function useCopyCards(): { copy(rows: BetRow[], done?: string): Promise<void>; busy: boolean } {
  const { names, dutchNotes, bets, labelTones, notify, nba, sameNames } = useApp();
  const [unitsView] = useUnitsView();
  const [busy, setBusy] = useState(false);
  const copy = async (rows: BetRow[], done?: string) => {
    if (busy || !rows.length) return;
    const cards = betCards(rows, { unitsView, names, dutchNotes, all: bets, marks: pickMarks(bets, nba.teams, sameNames) });
    setBusy(true);
    try {
      await copyPng(() => cardsPng(cards, labelTones));
      notify(done ?? copiedText(cards.length));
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
