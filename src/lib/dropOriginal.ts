// BT-198: "Delete the original on save", under a form filled in from a logged bet: the same real bet is then counted once.

import type { Bet } from './types';

/** Why these bets are not deleted with the copy; '' = they can be. `started`: the ladders started from a win, by its key (`winKey`). */
export function whyKept(bets: Bet[], started: ReadonlyMap<string, string>): string {
  if (bets.some((b) => b.rolloverId)) return 'it is in a ladder or a rollover';
  if (bets.some((b) => b.toLadder || (b.dutchId && (started.has(`dutch:${b.dutchId}`) || started.has(`dutch-win:${b.dutchId}`))))) return 'its win started a ladder';
  return '';
}

/** Its own notes or pictures, which no copy takes along. */
export const hasNotes = (bets: Bet[]) => bets.some((b) => [b.preAnalysis, b.liveAnalysis, b.postAnalysis].some((t) => t.trim()) || Object.values(b.pictures ?? {}).some((n) => (n ?? 0) > 0));

const KEY = 'bettracker.copy-delete';
/** The tick as last left in this browser tab's session; off at first. */
export const dropTick = () => typeof sessionStorage !== 'undefined' && sessionStorage.getItem(KEY) === '1';
export const keepDropTick = (on: boolean) => sessionStorage.setItem(KEY, on ? '1' : '0');
