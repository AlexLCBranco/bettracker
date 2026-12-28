// BT-207: "Had coming in": what the player (or team) already had when a bet on part of a game was placed, in the stat of
// the line. With it the app knows the game total the bet really needed: 4 in the 4Q with 26 already is 30. It is never
// asked for, and no total, record or money figure reads it.
//
// The final number typed on such a bet is the part's ("2" in the 4Q); "28 total" says it is the whole game's. With the
// count coming in the other one is worked out.

import { finalNumber, meets, partLine, type Line } from './line';
import { PART_LABEL, readPart, type GamePart } from './part';
import type { Leg } from './types';

/** A stored or typed count; null for none or anything that is not one. */
export function readHad(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 9999 ? v : null;
}

/** The count, and BT-281's minutes, as a leg carries them: only when there are some. */
export const hadMark = (had: number | null | undefined, minIn?: number | null): { had?: number; minIn?: number } => ({ ...(had == null ? {} : { had }), ...(minIn == null ? {} : { minIn }) });

/** The text a solo bet's line is read from: its selection, else its bet text (a quick bet has only that). */
export const pickText = (selection: string, betText: string) => (partLine(selection) || !partLine(betText) ? selection || betText : betText);

const round = (n: number) => Math.round(n * 100) / 100;

type Counted = { part?: GamePart; had?: number | null };

/** The game total a pick needs: its own line on the full game, the part's line plus what he had. Null when it is not known. */
export function gameLine(selection: string, of: Counted): Line | null {
  const line = partLine(selection);
  if (!line) return null;
  if (readPart(of.part) === 'full') return /\bmore\b/i.test(selection) ? null : { side: line.side, needed: line.needed };
  return of.had == null ? null : { side: line.side, needed: round(line.needed + of.had) };
}

/** "had 26 → needs 30", grey after the pick; "had 26" when its text is no line; '' without the count. */
export function hadText(selection: string, of: Counted): string {
  if (of.had == null || readPart(of.part) === 'full') return '';
  const line = gameLine(selection, of);
  return `had ${of.had}${line ? ` → needs ${line.needed}${line.side === 'under' ? ' or fewer' : ''}` : ''}`;
}

export interface Counts {
  /** What he did in the part the bet is on (the whole game on a full game bet). */
  part: number | null;
  game: number | null;
}

/**
 * The final number of a leg, read as both. The box asks for the part's; "28 total" is the game's, and so is a number
 * that only fits the leg's result as the game's (typed before the count was filled). Null when no number was typed.
 */
export function countsOf(leg: Pick<Leg, 'selection' | 'actual'> & Counted & Partial<Pick<Leg, 'result'>>): Counts | null {
  const got = finalNumber(leg.actual ?? '');
  if (got == null) return null;
  if (readPart(leg.part) === 'full') return { part: got, game: got };
  const { had } = leg;
  const asGame = { part: had == null ? null : round(got - had), game: got };
  if (/\btotal\b/i.test(leg.actual)) return asGame;
  if (had == null) return { part: got, game: null };
  const line = partLine(leg.selection);
  if (line && got >= had && (leg.result === 'won' || leg.result === 'lost')) {
    const won = leg.result === 'won';
    if (meets(line, got) !== won && meets(line, got - had) === won) return asGame;
  }
  return { part: got, game: round(got + had) };
}

const inPart = (part: GamePart | undefined) => (readPart(part) === 'more' ? 'after the bet' : `in the ${PART_LABEL[readPart(part)]}`);

/** The number he did not type, next to the one he did: "28 in the game", or "2 in the 4Q". '' when it is not known. */
export function otherCount(leg: Parameters<typeof countsOf>[0]): string {
  if (leg.had == null || readPart(leg.part) === 'full') return '';
  const c = countsOf(leg);
  if (!c || c.part == null || c.game == null) return '';
  return finalNumber(leg.actual) === c.game && c.game !== c.part ? `${c.part} ${inPart(leg.part)}` : `${c.game} in the game`;
}

/** Which number the "What happened" box wants, on a bet on part of a game. */
export const actualHint = (part: GamePart | undefined) => (readPart(part) === 'full' ? '' : `The number ${inPart(part)}; for the whole game write "28 total"`);
