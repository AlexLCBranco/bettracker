// BT-269: in the Bets table a ladder shows its head line and the rung being played (or the one it ended on); the rungs
// before it are one line, "2 rungs won ›", that opens them. The Ladders page shows every rung.

import { asRung, chainLegs, chainPending, chainSummary, isLadder } from './rollover';
import type { Bet } from './types';

/** The key the line folds by, beside the ladder's own `rollover:<id>`. */
export const earlierKey = (rolloverId: string) => `earlier:${rolloverId}`;

/** How many of a ladder's first rungs are in the line: all before the one being played; all of them while the next one is still to be placed; ended: all but the last. */
export function earlierRungs(chain: Bet[]): number {
  if (!isLadder(chain)) return 0;
  const legs = chainLegs(chain);
  const playing = legs.findIndex((l) => l.some((b) => b.result === 'pending'));
  if (playing >= 0) return playing;
  return chainPending(chainSummary(chain).outcome) ? legs.length : legs.length - 1;
}

/** "2 rungs won", or "3 rungs before" when one of them was no plain win. */
export function earlierText(chain: Bet[], n: number): string {
  const won = chainLegs(chain).slice(0, n).every((l) => ['won', 'half-won'].includes(asRung(l).result));
  return `${n} ${n === 1 ? 'rung' : 'rungs'} ${won ? 'won' : 'before'}`;
}

/** What the page's search and filters land on: the bets matching by themselves, not the rest of their ladder. */
export interface Found {
  ids: ReadonlySet<string>;
  /** Words were typed in the search box. */
  text: boolean;
  /** One text per search: a line closed by hand stays closed until the next one. */
  mark: string;
}

const isEarlier = (chain: Bet[], test: (b: Bet) => boolean) => chainLegs(chain).slice(0, earlierRungs(chain)).some((l) => l.some(test));

/** Whether they open the line: a search that finds a bet in it always, a filter only when the rung shown is not on it too. */
export function foundEarlier(chain: Bet[], found: Found | null | undefined): boolean {
  if (!found || !isEarlier(chain, (b) => found.ids.has(b.id))) return false;
  return found.text || !chainLegs(chain).slice(earlierRungs(chain)).some((l) => l.some((b) => found.ids.has(b.id)));
}

/** Whether a bet is on a rung inside the line. */
export const inEarlier = (chain: Bet[], betId: string) => isEarlier(chain, (b) => b.id === betId);
