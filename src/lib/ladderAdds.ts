// BT-180: money put into a ladder after it started, or joined to its start. Each piece is a `LadderAdd` in `ladder.added`: a
// rung carries every piece put in up to it, so the ladder still knows them all when a rung before it is taken out. A piece
// joined at the first rung that has it; the ones on the first rung are part of the ladder's first stake.
// Added money is money put in (`chainSummary`, src/lib/rollover.ts), never profit. Until a rung has it, it is a
// `LadderSeed` with `into` (src/lib/ladderSeed.ts).

import { isWinSource, readSource } from './betSource';
import type { Bet, Ladder, LadderAdd } from './types';

const ID = /^[A-Za-z0-9_-]{1,100}$/;
export const MAX_ADDED = 100;

/** The pieces as stored or sent by a client; what does not read is left out. */
export function readAdded(raw: unknown): LadderAdd[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_ADDED).flatMap((x: unknown) => {
    const r = (x ?? {}) as Record<string, unknown>;
    if (typeof r.id !== 'string' || !ID.test(r.id) || typeof r.amount !== 'number' || !Number.isFinite(r.amount) || !(r.amount > 0)) return [];
    const source = readSource(r.source);
    return [
      {
        id: r.id,
        amount: r.amount,
        book: typeof r.book === 'string' ? r.book.trim().slice(0, 100) : '',
        source: isWinSource(source) ? source : null,
        createdAt: typeof r.createdAt === 'string' && !Number.isNaN(Date.parse(r.createdAt)) ? r.createdAt : new Date(0).toISOString(),
      },
    ];
  });
}

/** The ladder with these pieces in it; the field is left out when there are none. */
export function withAdded(l: Ladder, added: LadderAdd[]): Ladder {
  const { added: _was, ...rest } = l;
  void _was;
  return added.length ? { ...rest, added } : rest;
}

export const sumAdds = (adds: Pick<LadderAdd, 'amount'>[]) => Math.round(adds.reduce((s, a) => s + a.amount, 0) * 100) / 100;

/** The pieces that joined after the first rung, with the place of the rung each joined. `ordered`: the rungs as placed. */
export function joinedAdds(ordered: Pick<Bet, 'ladder'>[]): { add: LadderAdd; at: number }[] {
  const seen = new Set((ordered[0]?.ladder?.added ?? []).map((a) => a.id));
  return ordered.slice(1).flatMap((b, i) =>
    (b.ladder?.added ?? []).flatMap((add) => {
      if (seen.has(add.id)) return [];
      seen.add(add.id);
      return [{ add, at: i + 1 }];
    }),
  );
}

/** What was added on one rung (`at`: its place, from 0). */
export const addedAt = (ordered: Pick<Bet, 'ladder'>[], at: number) => sumAdds(joinedAdds(ordered).flatMap((x) => (x.at === at ? [x.add] : [])));

/** Every piece in a ladder, each once: what its next rung carries on. */
export function allAdds(ordered: Pick<Bet, 'ladder'>[]): LadderAdd[] {
  const m = new Map<string, LadderAdd>();
  for (const b of ordered) for (const a of b.ladder?.added ?? []) if (!m.has(a.id)) m.set(a.id, a);
  return [...m.values()];
}
