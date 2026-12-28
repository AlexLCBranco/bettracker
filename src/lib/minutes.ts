// BT-281: "played 9 min after the bet": how long the player was on the floor once a bet on a later part of the game was placed.
// His minutes come from the box score (`facts.min`, worked out in src/lib/stints.ts and kept by src/lib/results.ts). On a "More"
// bet they start from "Min coming in" (`minIn` on the leg, a solo's too), typed by hand, else from the time the bet was saved
// ("estimated"). Not known: nothing is said. No total, record or money figure reads any of it.

import { readPart } from './part';
import { isFootball } from './tidy';
import type { Leg } from './types';

/** A stored or typed number of minutes; null for none or anything that is not one. */
export const readMinIn = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 99 ? v : null);
export const MIN_ERROR = 'Min coming in must be a number (0 to 99)';

/** A pick that has a "Min coming in" box. */
export const hasMinutes = (leg: { part?: Leg['part']; sport?: string }) => readPart(leg.part) === 'more' && !isFootball(leg.sport ?? '');
export const MIN_TITLE = 'The minutes the player had played when you placed it. The app then says how long he played after the bet. Left empty, it is estimated from the time you saved the bet.';

/** The minutes after the bet; null when they are not known. */
export function minutesAfter(leg: Pick<Leg, 'part' | 'minIn' | 'facts'>): { min: number; est: boolean } | null {
  const m = leg.facts?.min;
  const part = readPart(leg.part);
  if (!m || part === 'full') return null;
  if (part !== 'more') return m.after == null ? null : { min: m.after, est: !!m.est };
  const from = leg.minIn ?? m.in;
  // more than he played in all: one of the two is wrong
  return from == null || from > m.game ? null : { min: Math.round(m.game - from), est: leg.minIn == null };
}

/** "played 9 min after the bet"; '' when not known. */
export function minutesText(leg: Parameters<typeof minutesAfter>[0]): string {
  const m = minutesAfter(leg);
  return m ? `played ${m.min} min after the bet${m.est ? ' (estimated)' : ''}` : '';
}
