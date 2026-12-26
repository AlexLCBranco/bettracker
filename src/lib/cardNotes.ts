// BT-158: what a day's answer brings along with each card for the whiteboard's game board: the Pre and Post notes as
// plain text, how sure he was, and what saves a note back (BT-159, src/lib/noteSave.ts). Never the Live note, never a
// picture. Only the day's answer has them: "Copy cards" and the kit's drawing do not.

import type { BetCard, CardLine } from './cards';
import { dutchTexts, type DutchNotes } from './dutchNotes';
import { chainSummary } from './rollover';
import { stampOf } from './stamp';
import type { BetRow } from './dutch';
import type { Bet } from './types';

/** Whose note it is: a bet's own, or a dutch's as a whole. */
export interface NoteOwner {
  kind: 'bet' | 'dutch';
  id: string;
}

export interface CardNote {
  text: string;
  /** The note as it is now: sent back with a save, which is refused once the note is another one. */
  stamp: string;
}

export interface CardNotes {
  of: NoteOwner;
  pre: CardNote;
  post: CardNote;
}

export interface CardConfidence {
  /** BT-157: 1 to 5; null = none. */
  confidence: number | null;
  /** When it was last set (ISO); null = no confidence, or not known. */
  confidenceAt: string | null;
}

/** A line of a day's card. A whole bet has its confidence; in a rollover or ladder its notes too. A combination's leg has neither. */
export type DayLine = CardLine & Partial<CardConfidence> & { notes?: CardNotes };

export interface WithNotes extends Omit<BetCard, 'lines'>, Partial<CardConfidence> {
  /** A single bet's or a dutch's; absent on a rollover or ladder, where each line has its own. */
  notes?: CardNotes;
  lines: DayLine[];
}

export const noteOf = (text: string): CardNote => ({ text, stamp: stampOf(text) });

export const betNotes = (b: Bet): CardNotes => ({ of: { kind: 'bet', id: b.id }, pre: noteOf(b.preAnalysis), post: noteOf(b.postAnalysis) });
/** A dutch's as a whole. */
export function dutchNotesOf(id: string, dutchNotes: DutchNotes = {}): CardNotes {
  const t = dutchTexts(dutchNotes[id]);
  return { of: { kind: 'dutch', id }, pre: noteOf(t.preAnalysis), post: noteOf(t.postAnalysis) };
}
const sure = (b: Bet): CardConfidence => ({ confidence: b.confidence ?? null, confidenceAt: b.confidenceAt ?? null });

/** `card`, made from `r`, with its notes and confidence. A dutch has no confidence of its own: each split's is on its line. */
export function withNotes(card: BetCard, r: BetRow, all: Bet[], dutchNotes: DutchNotes = {}): WithNotes {
  if (r.kind === 'bet') return { ...card, ...sure(r.bet), notes: betNotes(r.bet) };
  if (r.kind === 'dutch') {
    return { ...card, notes: dutchNotesOf(r.dutchId, dutchNotes), lines: card.lines.map((l, i) => ({ ...l, ...sure(r.bets[i]!) })) };
  }
  // the order rowCard lists them in
  const { bets } = chainSummary(r.bets, all);
  return { ...card, lines: card.lines.map((l, i) => ({ ...l, ...sure(bets[i]!), notes: betNotes(bets[i]!) })) };
}
