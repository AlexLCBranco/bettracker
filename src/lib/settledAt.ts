// BT-368: when a bet was settled. Read by the swing list only: a line already won or lost when a later bet was placed is not in its swing.

import { readConfidenceAt as readTime } from './confidence';
import type { Bet } from './types';

type Settled = Pick<Bet, 'result' | 'settledAt'>;

/** A stored or sent time, as a bet carries it: left out when there is none. */
export const settledMark = (v: unknown): { settledAt?: string } => {
  const at = readTime(v);
  return at ? { settledAt: at } : {};
};

/** BT-380: the same for `joinedAt`. */
export const joinedMark = (v: unknown): { joinedAt?: string } => {
  const at = readTime(v);
  return at ? { joinedAt: at } : {};
};

/** The time to save with a bet: settled just now, unless the save brings the time (an undo, a restore). One settled before this was kept has none, for good. */
export function settledTime(was: Settled | null, next: Settled, now: string): string | null {
  if (next.result === 'pending') return null;
  if (was && was.result !== 'pending') return was.settledAt ?? null;
  return next.settledAt ?? now;
}
