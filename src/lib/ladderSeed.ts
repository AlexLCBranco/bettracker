// A ladder started with no bet in it yet: its money, from a win or typed. It is no bet and no count or record reads it, but
// the money is in it: off a double dutch's win (src/lib/ladderMoney.ts) and out of the bankroll (src/lib/bankroll.ts).
// Its id becomes the ladder's when the first bet is saved, so nothing has to be cleaned up then: it stops waiting while
// that ladder exists, and waits again if the ladder is deleted.

import { readSource, isWinSource, winKey, type WinSource } from './betSource';
import { MONEY, type Bet, type Money } from './types';

export interface LadderSeed {
  id: string;
  amount: number;
  money: Money;
  /** The book of the win it came from; '' = none. */
  book: string;
  source: WinSource | null;
  goalRungs: number | null;
  goalAmount: number | null;
  createdAt: string;
}

const ID = /^[A-Za-z0-9_-]{1,100}$/;
const round2 = (n: number) => Math.round(n * 100) / 100;
const above0 = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** Reads one from a client, a file or the database; null when it cannot be read. */
export function readSeed(raw: unknown): LadderSeed | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !ID.test(r.id) || !above0(r.amount) || !(round2(r.amount) > 0) || !MONEY.includes(r.money as Money)) return null;
  if (r.goalRungs != null && !(above0(r.goalRungs) && Number.isInteger(r.goalRungs) && r.goalRungs <= 100)) return null;
  if (r.goalAmount != null && !above0(r.goalAmount)) return null;
  const source = readSource(r.source);
  return {
    id: r.id,
    amount: round2(r.amount),
    money: r.money as Money,
    book: typeof r.book === 'string' ? r.book.trim().slice(0, 100) : '',
    source: isWinSource(source) ? source : null,
    goalRungs: (r.goalRungs as number | undefined) ?? null,
    goalAmount: (r.goalAmount as number | undefined) ?? null,
    createdAt: typeof r.createdAt === 'string' && !Number.isNaN(Date.parse(r.createdAt)) ? r.createdAt : new Date().toISOString(),
  };
}

/** The ones still waiting, newest first: no bet in their ladder yet, and no other ladder started from their win. `started`: `laddersByWin`. */
export function waitingSeeds(seeds: LadderSeed[], bets: Bet[], started: ReadonlyMap<string, string>): LadderSeed[] {
  const chains = new Set(bets.flatMap((b) => (b.rolloverId ? [b.rolloverId] : [])));
  return seeds.filter((s) => !chains.has(s.id) && !(s.source && started.has(winKey(s.source)))).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
}
