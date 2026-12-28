// BT-93: one free-text note per day, the same note on the Calendar (its day panel, BT-91; the cell's Note button,
// BT-92) and on the Bets page's day header. A day is the app's day ("YYYY-MM-DD", ending at 05:00, BT-43): the date the
// Calendar cell and the Bets day header already carry. Notes never change any number. Stored in `day_notes`.

import { isValidISODate, todayISO } from './dates';

export interface DayNote {
  date: string;
  text: string;
}

/** Every note, by day. */
export type DayNotes = Record<string, string>;

export const MAX_DAY_NOTE = 5000;

/** A note as stored: line ends made plain, blank lines at the ends dropped. '' means "no note". */
export const cleanNote = (text: string) =>
  text
    .replace(/\r\n?/g, '\n')
    .replace(/^\s*\n|\s+$/g, '')
    .slice(0, MAX_DAY_NOTE);

/** The note's first non-empty line, as the Calendar's Note button says it. */
export const firstLine = (text: string) => text.split('\n').find((l) => l.trim())?.trim() ?? '';

/** The day a note written now belongs to: today's app day (05:00 starts it). */
export const noteDay = (now: Date = new Date()) => todayISO(now);

export function toDayNotes(list: DayNote[]): DayNotes {
  const out: DayNotes = {};
  for (const n of list) if (n.text) out[n.date] = n.text;
  return out;
}

/** The notes with one day changed ('' removes it). */
export function withNote(notes: DayNotes, date: string, text: string): DayNotes {
  const next = { ...notes };
  const t = cleanNote(text);
  if (t) next[date] = t;
  else delete next[date];
  return next;
}

export function readDayNote(raw: unknown): { ok: true; value: DayNote } | { ok: false; error: string } {
  const r = raw as { date?: unknown; text?: unknown } | null;
  if (!r || typeof r !== 'object') return { ok: false, error: 'A day note must be { date, text }' };
  if (typeof r.date !== 'string' || !isValidISODate(r.date)) return { ok: false, error: 'date must be "YYYY-MM-DD"' };
  if (typeof r.text !== 'string') return { ok: false, error: 'text must be a string' };
  if (r.text.length > MAX_DAY_NOTE * 2) return { ok: false, error: `A note is at most ${MAX_DAY_NOTE} characters` };
  return { ok: true, value: { date: r.date, text: cleanNote(r.text) } };
}
