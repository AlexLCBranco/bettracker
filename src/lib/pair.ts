import type { Pair } from './types';

const ID = /^[A-Za-z0-9_-]{1,100}$/;

/** BT-212: reads the tie between two bets from a client, a file or the database (an object or its JSON); anything unreadable is none. */
export function readPair(raw: unknown): Pair | null {
  let r = raw as Record<string, unknown> | null;
  if (typeof raw === 'string') {
    try {
      r = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !ID.test(r.id) || (r.n !== 1 && r.n !== 2)) return null;
  return { id: r.id, n: r.n };
}

export const pairJSON = (p: Pair | null | undefined): string | null => (p ? JSON.stringify({ id: p.id, n: p.n }) : null);
