// BT-159: a Pre or Post note written on the gauntlet's game board, saved on the bet (or the dutch) here. What the
// request may say is decided here (pure); the route saves it the way the app saves those notes.

import type { CardNote, NoteOwner } from './cardNotes';
import { SLOT_FIELD } from './descriptions';

export const NOTE_SLOTS = ['pre', 'post'] as const;
export type NoteSlot = (typeof NOTE_SLOTS)[number];
/** The longest note taken: a dutch's note is cut there (dutchNotes.ts), so a longer one is refused, never cut. */
export const NOTE_MAX = 20_000;

/** PUT /bets/api/card-notes: exactly these four. `of` and `stamp` are the ones the day's cards gave (BT-158). */
export interface NoteSave {
  of: NoteOwner;
  slot: NoteSlot;
  text: string;
  stamp: string;
}

/** 200: saved; the note as stored, with the stamp for the next save. */
export interface NoteSaved {
  note: CardNote;
}

/** 409: the note changed here since that stamp; nothing was saved, and this is the note now. */
export interface NoteStale extends NoteSaved {
  error: string;
}

const ID = /^[A-Za-z0-9_-]{1,100}$/;
const only = (o: object, keys: string[]) => Object.keys(o).find((k) => !keys.includes(k));

export function readNoteSave(raw: unknown): { ok: true; value: NoteSave } | { ok: false; error: string } {
  const no = (error: string) => ({ ok: false as const, error });
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return no('Body must be { of, slot, text, stamp }');
  const r = raw as Record<string, unknown>;
  const of = r.of as Record<string, unknown> | null | undefined;
  const extra = only(r, ['of', 'slot', 'text', 'stamp']) ?? (of && typeof of === 'object' ? only(of, ['kind', 'id']) : undefined);
  if (extra) return no(`Only a Pre or Post note is saved here: "${extra}" is refused`);
  if (!of || typeof of !== 'object' || (of.kind !== 'bet' && of.kind !== 'dutch') || typeof of.id !== 'string' || !ID.test(of.id)) return no('of must be { kind: "bet" or "dutch", id }');
  const slot = NOTE_SLOTS.find((x) => x === r.slot);
  if (!slot) return no('slot must be "pre" or "post"');
  if (typeof r.text !== 'string') return no('text must be the note');
  if (r.text.trim().length > NOTE_MAX) return no(`The note is too long (${NOTE_MAX} characters at most)`);
  if (typeof r.stamp !== 'string' || !r.stamp) return no('stamp must be the one the note came with');
  return { ok: true, value: { of: { kind: of.kind, id: of.id }, slot, text: r.text, stamp: r.stamp } };
}

/** The one field a save writes. */
export const notePatch = (s: NoteSave) => ({ [SLOT_FIELD[s.slot]]: s.text });
