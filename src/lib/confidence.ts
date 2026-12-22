// BT-157: how sure he was of a bet, 1 to 5, or none. Its own mark: no stake, unit, no brainer rule or total reads it.
// `confidenceAt` is when it was last set, so a board can tell one set before the game from one changed after.

import type { Bet } from './types';

export const CONFIDENCES = [1, 2, 3, 4, 5] as const;
export const CONFIDENCE_HELP = 'How sure are you? 1 = a guess, 5 = as sure as you get.';

type Mark = Pick<Bet, 'confidence' | 'confidenceAt'>;

/** 1 to 5, null for none, undefined when it is neither (refused). */
export function readConfidence(v: unknown): number | null | undefined {
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : NaN;
  return CONFIDENCES.find((c) => c === n);
}

export const readConfidenceAt = (v: unknown): string | null => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null);

/** "3/5"; '' when there is none. */
export const confidenceText = (b: Mark): string => (b.confidence ? `${b.confidence}/5` : '');

/** A click on a button: the lit one clears it. */
export const nextConfidence = (now: number | null | undefined, pressed: number): number | null => (now === pressed ? null : pressed);

/**
 * When the confidence being saved was set: unchanged, it keeps its time; changed, it is now, unless the save brings a
 * time of its own (undo puts the old number back with the old time).
 */
export function confidenceTime(was: Mark | null, next: Mark, now: string): string | null {
  if (!next.confidence) return null;
  if (was && was.confidence === next.confidence) return was.confidenceAt ?? null;
  return next.confidenceAt && next.confidenceAt !== was?.confidenceAt ? next.confidenceAt : now;
}
