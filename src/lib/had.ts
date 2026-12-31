// BT-207: "Had coming in": what the player (or team) already had when a bet on part of a game was placed, in the stat of
// the line. With it the app knows the game total the bet really needed: 4 in the 4Q with 26 already is 30. It is never
// asked for, and no total, record or money figure reads it.
//
// The final number typed on such a bet is the part's ("2" in the 4Q); "28 total" says it is the whole game's. With the
// count coming in the other one is worked out.

import { changedText, shiftOf, wasChanged } from './badInfo';
import { finalNumber, meets, partLine, STAT, statWords, type Line } from './line';
import { PART_LABEL, readPart, type GamePart } from './part';
import { besideScore, bothScores, scoreHint, scoreText } from './footballScore';
import { isFootball } from './tidy';
import type { Bet, Leg } from './types';

/** A stored or typed count; null for none or anything that is not one. */
export function readHad(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 9999 ? v : null;
}

/** A pick that is on part of the game: only one of those has something coming in. */
export const onPart = (b: Pick<Bet, 'type' | 'part'>, l: Pick<Leg, 'part'>) => readPart(b.type === 'solo' ? b.part : l.part) !== 'full';

/** The count, BT-281's minutes and BT-337's score, as a leg carries them: only when there are some. */
export const hadMark = (had: number | null | undefined, minIn?: number | null, scoreIn?: string | null): { had?: number; minIn?: number; scoreIn?: string } => ({ ...(had == null ? {} : { had }), ...(minIn == null ? {} : { minIn }), ...(scoreIn ? { scoreIn } : {}) });

/** The text a solo bet's line is read from: its selection, else its bet text (a quick bet has only that). */
export const pickText = (selection: string, betText: string) => (partLine(selection) || !partLine(betText) ? selection || betText : betText);

const round = (n: number) => Math.round(n * 100) / 100;

type Counted = { part?: GamePart; had?: number | null };

/** The game total a pick needs: its own line on the full game, the part's line plus what he had. Null when it is not known. */
export function gameLine(selection: string, of: Counted & Partial<Pick<Leg, 'facts'>>): Line | null {
  const line = partLine(selection);
  if (!line) return null;
  if (readPart(of.part) === 'full') return /\bmore\b/i.test(selection) ? null : { side: line.side, needed: line.needed };
  return of.had == null ? null : { side: line.side, needed: round(line.needed + of.had + shiftOf({ facts: of.facts, had: of.had })) };
}

/** BT-342: the line of a pick as it really is, placed on a number that was not true. */
export function needLine(leg: Pick<Leg, 'selection'> & Partial<Pick<Leg, 'facts' | 'had'>>): Line | null {
  const line = partLine(leg.selection);
  const by = shiftOf(leg);
  return line && by ? { ...line, needed: round(line.needed + by) } : line;
}

type Picked = Pick<Leg, 'selection' | 'actual'> & Counted & Partial<Pick<Leg, 'result' | 'sport' | 'game' | 'market' | 'scoreIn' | 'facts'>>;

/** BT-288, BT-321: "got 1 pts · 11 → 12": what he made in the part, in the pick's own word for the stat (an under says its "max" too), then what he had coming in and ended on. '' when it is not known, or the pick is no line. */
export function gotText(leg: Picked): string {
  if (readPart(leg.part) === 'full') return '';
  if (bothScores(leg)) return scoreText(leg);
  const line = needLine(leg);
  const got = line && countsOf(leg);
  // less than nothing: the count or the number is wrong
  if (!got || got.part == null || got.part < 0) return '';
  // a number that does not go with the result is not the part's: left as he typed it
  if ((leg.result === 'won' || leg.result === 'lost') && meets(line, got.part) !== (leg.result === 'won')) return '';
  const { side, needed } = line;
  const stat = statWords(leg.selection);
  return `got ${got.part}${stat && ` ${stat}`}${side === 'under' ? `, max ${needed}` : ''}${leg.had == null ? '' : `${side === 'over' && shiftOf(leg) ? ` · needed ${needed}` : ''} · ${leg.had} → ${got.game}${thought(leg)}`}`;
}

/** " (thought 33)": what he believed, where it was not so; BT-343: " (corrected from 6)". */
const thought = (leg: Partial<Pick<Leg, 'facts' | 'had'>>) => (wasChanged(leg) ? ` (corrected from ${leg.facts!.had!.typed})` : shiftOf(leg) ? ` (thought ${leg.facts!.had!.typed})` : '');

/** The grey words after a pick on part of a game: `gotText`, or before that is known "needs 4 · has 11" ("needed", "had" once it is over). '' without the count. BT-337: a football pick has its scores instead. */
export function hadText(leg: Picked): string {
  const got = scoreText(leg) || gotText(leg);
  if (got || leg.had == null || readPart(leg.part) === 'full') return got;
  const over = !!leg.actual.trim() || (!!leg.result && leg.result !== 'pending');
  const line = needLine(leg);
  const asks = !line ? '' : line.side === 'under' ? `max ${line.needed} · ` : `${over ? 'needed' : 'needs'} ${line.needed} · `;
  // BT-343: "had 6, corrected to 5 · needs 4 now"
  if (wasChanged(leg)) return [changedText(leg), asks && `${asks.slice(0, -3)}${over ? '' : ' now'}`].filter(Boolean).join(' · ');
  return `${asks}${over || shiftOf(leg) ? 'had' : 'has'} ${leg.had}${thought(leg)}`;
}

/** What was typed for what happened, where `gotText` does not say it all: "2 pts, fouled out", or any without it. */
export function restOfActual(leg: Picked): string {
  const text = leg.actual.trim();
  if (!gotText(leg)) return text;
  if (bothScores(leg)) return besideScore(text);
  const words = text.replace(/-?\d+(?:[.,]\d+)?/, ' ').split(/[\s+/&]+/).filter(Boolean);
  return words.every((w) => STAT.test(w) || /^(?:total|more)$/i.test(w)) ? '' : text;
}

/** What happened as a card says it, on one line. */
export const saidActual = (leg: Picked): string => [gotText(leg), restOfActual(leg)].filter(Boolean).join(' · ');

export interface Counts {
  /** What he did in the part the bet is on (the whole game on a full game bet). */
  part: number | null;
  game: number | null;
}

/**
 * The final number of a leg, read as both. The box asks for the part's; "28 total" is the game's, and so is a number
 * that only fits the leg's result as the game's (typed before the count was filled). Null when no number was typed.
 */
export function countsOf(leg: Pick<Leg, 'selection' | 'actual'> & Counted & Partial<Pick<Leg, 'result' | 'facts'>>): Counts | null {
  const got = finalNumber(leg.actual ?? '');
  if (got == null) return null;
  if (readPart(leg.part) === 'full') return { part: got, game: got };
  const { had } = leg;
  const asGame = { part: had == null ? null : round(got - had), game: got };
  if (/\btotal\b/i.test(leg.actual)) return asGame;
  if (had == null) return { part: got, game: null };
  const line = needLine(leg);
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

/** Which number the "What happened" box wants, on a bet on part of a game; on football the score (BT-337). */
export const actualHint = (part: GamePart | undefined, sport = '') => (isFootball(sport) ? scoreHint(part) : readPart(part) === 'full' ? '' : `The number ${inPart(part)}; for the whole game write "28 total"`);
