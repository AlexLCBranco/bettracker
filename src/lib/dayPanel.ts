// BT-91: the Calendar's day panel. A day holds the rows the Bets table puts under it (`rowDate`: game day, a dutch on
// its earliest day, a rollover on its newest), as the calendar cell counts them; its cards are the ones "Copy cards"
// and the whiteboard's betkit draw for that day (`dayRows`, src/lib/dayCards.ts). Pure: the panel only draws this.

import { groupRows } from './dutch';
import { rowDate } from './table';
import type { Bet } from './types';

export { dayRows } from './dayCards';

/** Every day that has a bet, oldest first ("YYYY-MM-DD"). */
export function betDays(bets: Bet[]): string[] {
  return [...new Set(groupRows(bets).map(rowDate))].sort();
}

/** The day with bets before (-1) or after (+1) this one; null when there is none. `date` need not have bets. */
export function stepDay(days: string[], date: string, delta: -1 | 1): string | null {
  if (delta < 0) {
    for (let i = days.length - 1; i >= 0; i--) if (days[i]! < date) return days[i]!;
    return null;
  }
  return days.find((d) => d > date) ?? null;
}

/** The Bets page with this day's bets and one card's row selected (a card's key is its row key). */
export const cardHref = (date: string, key: string) => `/?day=${date}&sel=${encodeURIComponent(key)}`;

/** BT-92: the small buttons at the bottom of a calendar day. */
export type DayButton = 'nba' | 'football' | 'board' | 'note' | 'bets';

/**
 * Which buttons a day gets: a day with bets has its Slate (NBA and football, BT-48's two targets), its whiteboard page
 * (BT-46; bettracker cannot see gauntlet's pages, so it is offered on every day with bets) and its bet count (opens the
 * panel); a day with a note (BT-93) has the Note button, with or without bets.
 */
export function dayButtons(bets: number, hasNote: boolean): DayButton[] {
  const out: DayButton[] = bets > 0 ? ['nba', 'football', 'board'] : [];
  if (hasNote) out.push('note');
  if (bets > 0) out.push('bets');
  return out;
}

export const betCountText = (n: number) => `${n} ${n === 1 ? 'bet' : 'bets'}`;
