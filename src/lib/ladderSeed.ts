// A ladder started with no bet in it yet: its money, from a win or typed. It is no bet and no count or record reads it, but
// the money is in it: off a double dutch's win (src/lib/ladderMoney.ts) and out of the bankroll (src/lib/bankroll.ts).
// Its id becomes the ladder's when the first bet is saved, so nothing has to be cleaned up then: it stops waiting while
// that ladder exists, and waits again if the ladder is deleted.
// BT-180: `into`, money put into a ladder that is running: it waits for that ladder's next rung, whose `ladder.added` then
// has its id (src/lib/ladderAdds.ts), so it stops waiting by itself too, and waits again if that rung is deleted. A ladder
// that is over, or gone, takes nothing: the money is then a line of its own again. `added`: several joined into one.

import { isWinSource, readSource, winKey, type WinSource } from './betSource';
import { isValidISODate } from './dates';
import { readAdded, sumAdds } from './ladderAdds';
import { chainOrder, chainsOf, chainSummary, isLadder, ladderOf, ridesOn } from './rollover';
import { MONEY, type Bet, type LadderAdd, type Money } from './types';

export interface LadderSeed {
  id: string;
  /** All of it, the joined pieces too. */
  amount: number;
  money: Money;
  /** The book of the win it came from; '' = none. */
  book: string;
  source: WinSource | null;
  goalRungs: number | null;
  goalAmount: number | null;
  createdAt: string;
  /** The pieces joined to it, each with where it came from; missing = none. */
  added?: LadderAdd[];
  /** The running ladder it is put into; missing = it waits for a first bet of its own. */
  into?: string;
  /** BT-264: the day it was cancelled: it holds no money any more, and is kept only to say so. */
  cancelled?: string;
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
  const added = readAdded(r.added);
  if (!(round2(r.amount - sumAdds(added)) > 0)) return null;
  return {
    id: r.id,
    amount: round2(r.amount),
    money: r.money as Money,
    book: typeof r.book === 'string' ? r.book.trim().slice(0, 100) : '',
    source: isWinSource(source) ? source : null,
    goalRungs: (r.goalRungs as number | undefined) ?? null,
    goalAmount: (r.goalAmount as number | undefined) ?? null,
    createdAt: typeof r.createdAt === 'string' && !Number.isNaN(Date.parse(r.createdAt)) ? r.createdAt : new Date().toISOString(),
    ...(added.length ? { added } : {}),
    ...(typeof r.into === 'string' && ID.test(r.into) ? { into: r.into } : {}),
    ...(typeof r.cancelled === 'string' && isValidISODate(r.cancelled) ? { cancelled: r.cancelled } : {}),
  };
}

/** What it is made of, each piece with its own amount, book and source: one, or more when it was joined. */
export const seedParts = (s: LadderSeed): LadderAdd[] => [
  { id: s.id, amount: round2(s.amount - sumAdds(s.added ?? [])), book: s.book, source: s.source, createdAt: s.createdAt },
  ...(s.added ?? []),
];

/** The wins it holds the money of, by key. */
export const seedWins = (s: LadderSeed): string[] => seedParts(s).flatMap((p) => (p.source ? [winKey(p.source)] : []));

/** Two waiting amounts as one, under a new id; `a`'s goal wins. Null in different money. */
export function joinSeeds(a: LadderSeed, b: LadderSeed, id: string): LadderSeed | null {
  if (a.money !== b.money || a.id === b.id) return null;
  const parts = [...seedParts(a), ...seedParts(b)];
  // the first piece that came from a win is the ladder's own source, which every rung keeps
  const base = parts.find((p) => p.source) ?? parts[0]!;
  const goal = a.goalRungs != null || a.goalAmount != null ? a : b;
  return {
    id,
    amount: round2(a.amount + b.amount),
    money: a.money,
    book: base.book,
    source: base.source,
    goalRungs: goal.goalRungs,
    goalAmount: goal.goalAmount,
    // the day each piece left the bankroll stays its own
    createdAt: base.createdAt,
    added: parts.filter((p) => p !== base),
  };
}

/** Win key -> the ladder with its money: started from it, or that it was joined or added to (the oldest one, should there ever be two). */
export function winLadders(bets: Bet[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const b of chainOrder(bets.filter((x) => x.rolloverId && x.ladder)))
    for (const s of [b.source, ...(b.ladder!.added ?? []).map((a) => a.source)]) if (isWinSource(s) && !m.has(winKey(s))) m.set(winKey(s), b.rolloverId!);
  return m;
}

/** The ones still waiting, newest first: no bet has their money yet, and no other ladder started from their win. `started`: `laddersByWin`. */
export function waitingSeeds(seeds: LadderSeed[], bets: Bet[], started: ReadonlyMap<string, string>): LadderSeed[] {
  if (!seeds.length) return [];
  const used = new Set(bets.flatMap((b) => (b.rolloverId ? [b.rolloverId, ...(b.ladder?.added ?? []).map((a) => a.id)] : [])));
  return seeds.filter((s) => !s.cancelled && !used.has(s.id) && !seedWins(s).some((k) => started.has(k))).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
}

/**
 * The money that can be put into this ladder; null when none can. It must be what the ladder started with and what its
 * next rung will be in, so money is never mixed: one started on bonus takes only bonus, and only while the bonus itself
 * rides on (its winnings go on as real money).
 */
export function takesMoney(chain: Bet[]): Money | null {
  if (!chain.length || !isLadder(chain)) return null;
  const s = chainSummary(chain);
  if (s.outcome !== 'pending' && s.outcome !== 'open') return null;
  const { money } = ridesOn(s.rungs.at(-1)!);
  return money === s.rungs[0]!.money ? money : null;
}

/** The money waiting for the next rung of each running ladder, by ladder id, oldest first. `waiting`: `waitingSeeds`. */
export function addsWaiting(waiting: LadderSeed[], bets: Bet[]): Map<string, LadderSeed[]> {
  const m = new Map<string, LadderSeed[]>();
  if (!waiting.some((s) => s.into)) return m;
  const chains = chainsOf(bets);
  for (const s of [...waiting].reverse()) if (s.into && takesMoney(chains.get(s.into) ?? []) === s.money) m.set(s.into, [...(m.get(s.into) ?? []), s]);
  return m;
}

/** The ones that wait for a first bet of their own. */
export function startingSeeds(waiting: LadderSeed[], bets: Bet[]): LadderSeed[] {
  const put = new Set([...addsWaiting(waiting, bets).values()].flat());
  return put.size ? waiting.filter((s) => !put.has(s)) : waiting;
}

/** Win key -> the ladder a waiting amount of it is for: the running one it is put into, else its own. */
export function waitingWins(waiting: LadderSeed[], bets: Bet[]): [string, string][] {
  const put = addsWaiting(waiting, bets);
  return waiting.flatMap((s) => seedWins(s).map((k): [string, string] => [k, s.into && put.get(s.into)?.includes(s) ? s.into : s.id]));
}

/** The pieces the ladder's next rung carries: every one it has, and what waits for this rung. `seeds`: every waiting amount. */
export function addsFor(chain: Bet[], seeds: LadderSeed[]): LadderAdd[] {
  return [...(ladderOf(chain).added ?? []), ...seeds.flatMap(seedParts)];
}

/** Every bet, with what waits for a running ladder's next rung marked on its last one (`Bet.waits`). */
export function withWaits(bets: Bet[], seeds: LadderSeed[]): Bet[] {
  const put = addsWaiting(waitingSeeds(seeds, bets, winLadders(bets)), bets);
  if (!put.size) return bets;
  const chains = chainsOf(bets);
  const on = new Map([...put].map(([id, all]) => [chainOrder(chains.get(id)!).at(-1)!.id, sumAdds(all)]));
  return bets.map((b) => (on.has(b.id) ? { ...b, waits: on.get(b.id)! } : b));
}
