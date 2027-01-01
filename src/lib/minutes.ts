// BT-281, BT-290: "9 min post · at Q3 4:12 (est)": how long the player was on the floor once a bet on a later part of the game was placed.
// His minutes come from the box score (`facts.min`, worked out in src/lib/stints.ts and kept by src/lib/results.ts). On a "More"
// bet they start from "Min coming in" (`minIn` on the leg, a solo's too), typed by hand, else from the time the bet was saved
// ("estimated"). Not known: nothing is said. No total, record or money figure reads any of it.

import { readPart } from './part';
import { gameClock } from './stints';
import { takesScore, type PickOn } from './teamPick';
import type { Leg } from './types';

/** A stored or typed number of minutes; null for none or anything that is not one. */
export const readMinIn = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 99 ? v : null);
export const MIN_ERROR = 'Min coming in must be a number (0 to 99)';

/** A pick that has a "Min coming in" box: a player's. */
export const hasMinutes = (leg: PickOn & { part?: Leg['part'] }) => readPart(leg.part) === 'more' && !takesScore(leg);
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

type Timed = Parameters<typeof minutesAfter>[0] & Pick<Leg, 'timeLeft'>;

/** "5 min left in 3Q", "3Q 4:12" → "Q3 5:00", "Q3 4:12"; null when it does not say both the period and the time. */
export function typedClock(text: string): string | null {
  const period = /\b([1-4])\s?q\b|\bq\s?([1-4])\b|\b([1-4])(?:st|nd|rd|th)\b|\b(ot)\b/i.exec(text);
  const time = /\b(\d{1,2}):(\d{2})\b/.exec(text) ?? /\b(\d{1,2})\s*min/i.exec(text);
  if (!period || !time || Number(time[1]) > 12) return null;
  return `${period[4] ? 'OT' : `Q${period[1] ?? period[2] ?? period[3]}`} ${Number(time[1])}:${time[2] ?? '00'}`;
}

/** BT-290: the game clock when the bet was placed: the "Time left" he typed, else by when the bet was saved. Null when not known. */
export function placedAt(leg: Pick<Leg, 'part' | 'facts' | 'timeLeft'>): { clock: string; est: boolean } | null {
  const typed = readPart(leg.part) === 'more' ? leg.timeLeft?.trim() : '';
  if (typed) {
    const clock = typedClock(typed);
    return clock ? { clock, est: false } : null;
  }
  const at = leg.facts?.min?.at;
  return at == null ? null : { clock: gameClock(at), est: true };
}

/**
 * BT-349: when in the game a "More" bet was placed, for the lists of a game's bets: the "Time left" as he typed it, else
 * "about Q3 4:12" by when it was saved, else "about 24 min played" by its "Min coming in". '' when none is known, and on
 * any other part, which says when by itself.
 */
export function placedText(leg: Timed): string {
  if (readPart(leg.part) !== 'more') return '';
  const typed = leg.timeLeft?.trim();
  if (typed) return typed;
  const at = placedAt(leg);
  if (at) return `about ${at.clock}`;
  return leg.minIn == null ? '' : `about ${leg.minIn} min played`;
}

/** "9 min post · at Q3 4:12 (est)": "(est)" once, at the end, when both are estimates. '' when his minutes are not known. */
export function minutesText(leg: Timed): string {
  const m = minutesAfter(leg);
  if (!m) return '';
  const on = placedAt(leg);
  const est = (is: boolean) => (is ? ' (est)' : '');
  return `${m.min} min post${est(m.est && !on?.est)}${on ? ` · at ${on.clock}${est(on.est)}` : ''}`;
}

/** The same in full, for the hover. */
export function minutesTitle(leg: Timed): string {
  const m = minutesAfter(leg);
  if (!m) return '';
  const on = placedAt(leg);
  const by = (is: boolean) => (is ? ' (estimated from the time you saved the bet)' : '');
  return `Played ${m.min} min after the bet was placed${by(m.est)}.${on ? ` Placed at ${on.clock}${by(on.est)}.` : ''}`;
}
