// BT-357: the quiet lines under a bet on a mission's card: each leg's game, then what happened ("76ers @ Suns · had 4").

import { ownLeg } from './extras';
import { gotText, saidActual } from './had';
import { showGame, tidyText } from './tidy';
import type { Bet, Leg } from './types';

/** A number alone or with its words ("15", "24 pts"): not a score ("111-112"). */
const ONE_NUMBER = /^\d+(?:[.,]\d+)?(?:\s\D*)?$/;

/** "had 15"; a score as typed; with the count coming in, the words of BT-288 ("got 1 pts · 11 → 12"). '' when not typed. */
export function happenedText(leg: Leg): string {
  const text = leg.actual.trim();
  if (!text) return '';
  return ONE_NUMBER.test(text) && (leg.had == null || !gotText(leg)) ? `had ${text}` : saidActual(leg);
}

/** One line per leg that has a game or a number; a combination's says which leg it is. */
export function detailLines(b: Bet): string[] {
  return b.legs.flatMap((_, i) => {
    const leg = ownLeg(b, i);
    const said = [showGame(leg.game, leg.sport), happenedText(leg)].filter(Boolean).join(' · ');
    if (!said) return [];
    const name = b.legs.length > 1 ? tidyText(leg.selection).trim() : '';
    return [name ? `${name}: ${said}` : said];
  });
}

/** Settled, with nothing typed for what happened. */
export const lacksActual = (b: Bet) => b.result !== 'pending' && b.legs.length > 0 && b.legs.every((l) => !l.actual.trim());
