// BT-138: a ladder started from a double dutch win. THE rule for its money, in one place.
//
// When two splits of a dutch win, one payout is the dutch's normal win and is kept; the rest (the "extra") can ride on
// a ladder. That money is moved, not made twice: what the ladder took is taken off the dutch and given to the ladder,
// so dutch + ladder is always exactly what the bets made, for any amount moved.
//
// `withLadderWins` marks the bets once, from EVERY bet, before anything is filtered: `toLadder` on the splits whose
// payout rides, `fromWin` on the ladder's first rung. `profit` (money.ts) and a chain's totals (rollover.ts) read those
// marks, so every total follows, also when a filter shows only one of the two. The marks are never saved: they are
// worked out again from the bets as they are, so a win that is gone, or a ladder that is deleted, moves nothing.
// A ladder started with no bet in it yet (`LadderSeed`) has its money already: it is off the dutch from that moment.
// The bankroll follows the real money and reads the bets without them (`unmarked`).

import { profitMoney, winReturn } from './money';
import type { LadderSeed } from './ladderSeed';
import { chainOrder } from './rollover';
import type { Bet, Money } from './types';

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface DutchExtra {
  /** The splits whose payout can ride, biggest first, with what each paid. */
  riding: { bet: Bet; amount: number }[];
  /** All of it: the ladder's first stake. */
  amount: number;
  /** What the dutch keeps as its normal win: its smallest winning payout (and any that cannot ride). */
  kept: number;
  money: Money;
  /** The book the money is at; '' when the splits that ride are at different ones. */
  book: string;
}

/** The won splits of a settled dutch when there are two or more (a half win, a void or a cash-out is not won); else none. */
export const wonSplits = (dutch: Bet[]): Bet[] => {
  const won = dutch.filter((b) => b.result === 'won');
  return won.length >= 2 && !dutch.some((b) => b.result === 'pending') ? won : [];
};

/**
 * What a dutch won on top of its normal win: every winning payout but the smallest (of equal ones, the first split's is
 * kept). A bonus split's payout is its winnings, as real money. Splits in different money: only the real money rides. A
 * split banked for a rollover is not free to ride.
 */
export function dutchExtra(dutch: Bet[]): DutchExtra | null {
  const won = chainOrder(wonSplits(dutch)).map((bet) => ({ bet, amount: winReturn(bet) }));
  if (!won.length) return null;
  const smallest = won.reduce((m, x) => (x.amount < m.amount ? x : m));
  let riding = won.filter((x) => x !== smallest && !x.bet.rolloverId && x.amount > 0);
  if (new Set(riding.map((x) => profitMoney(x.bet.money))).size > 1) riding = riding.filter((x) => profitMoney(x.bet.money) === 'real');
  if (!riding.length) return null;
  riding.sort((a, b) => b.amount - a.amount);
  const money = profitMoney(riding[0]!.bet.money);
  const books = new Map(riding.map((x) => [x.bet.book.trim().toLowerCase(), x.bet.book]));
  return {
    riding,
    amount: round2(riding.reduce((s, x) => s + x.amount, 0)),
    kept: round2(won.filter((x) => !riding.includes(x) && profitMoney(x.bet.money) === money).reduce((s, x) => s + x.amount, 0)),
    money,
    book: books.size === 1 ? [...books.values()][0]! : '',
  };
}

/** The same, when the dutch can start a ladder: none of it is in a rollover or a ladder already, or banked for one. */
export const dutchWin = (dutch: Bet[]): DutchExtra | null => (dutch.some((b) => b.rolloverId) ? null : dutchExtra(dutch));

/** The ladders started from dutches: each one's rungs in order, by ladder id, oldest ladder first. */
function dutchLadderChains(bets: Bet[]): { dutch: string; ladder: string; rungs: Bet[] }[] {
  const from = new Map<string, string>();
  for (const b of bets) if (b.rolloverId && b.ladder && b.source?.kind === 'dutch-win' && !from.has(b.rolloverId)) from.set(b.rolloverId, b.source.dutch);
  if (!from.size) return [];
  const rungs = new Map<string, Bet[]>();
  for (const b of chainOrder(bets)) if (b.rolloverId && from.has(b.rolloverId)) rungs.set(b.rolloverId, [...(rungs.get(b.rolloverId) ?? []), b]);
  return [...rungs].map(([ladder, r]) => ({ dutch: from.get(ladder)!, ladder, rungs: r }));
}

/** Dutch id -> the ladder started from it (the oldest one, should there ever be two). */
export function dutchLadders(bets: Bet[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const c of dutchLadderChains(bets)) if (!m.has(c.dutch)) m.set(c.dutch, c.ladder);
  return m;
}

/** The bets without the marks, as they are saved; the same list when there are none. */
export function unmarked<T extends Pick<Bet, 'toLadder' | 'fromWin'>>(bets: T[]): T[] {
  if (!bets.some((b) => b.toLadder || b.fromWin)) return bets;
  return bets.map((b) => {
    if (!b.toLadder && !b.fromWin) return b;
    const { toLadder: _t, fromWin: _f, ...rest } = b;
    void [_t, _f];
    return rest as T;
  });
}

/**
 * Every bet, with the money a dutch's extra win put on a ladder marked on both sides. Needs all the bets (a ladder
 * without its dutch moves nothing). With no such ladder it is the list it was given. `seeds`: the ladders with no bet yet
 * (one whose ladder, or another from its win, has a bet is left out here).
 */
export function withLadderWins(raw: Bet[], seeds: LadderSeed[] = []): Bet[] {
  const bets = unmarked(raw);
  const chains = dutchLadderChains(bets);
  const played = new Set(chains.map((c) => c.dutch));
  const ids = new Set(seeds.length ? bets.flatMap((b) => (b.rolloverId ? [b.rolloverId] : [])) : []);
  const waiting = seeds.flatMap((s) => (s.source?.kind === 'dutch-win' && !played.has(s.source.dutch) && !ids.has(s.id) ? [{ dutch: s.source.dutch, ladder: s.id, rungs: [], seed: s }] : []));
  if (!chains.length && !waiting.length) return bets;
  const all: { dutch: string; ladder: string; rungs: Bet[]; seed?: LadderSeed }[] = [...chains, ...waiting];
  const wanted = new Set(all.map((c) => c.dutch));
  // a dutch whose shot was split since (src/lib/splitShot.ts) is several: the ladder's money came from every part
  const dutches = new Map<string, Map<string, Bet[]>>();
  for (const b of bets) {
    const of = b.dutchId && (wanted.has(b.dutchId) ? b.dutchId : b.splitFrom?.dutch);
    if (!of || !wanted.has(of)) continue;
    const parts = dutches.get(of) ?? new Map<string, Bet[]>();
    dutches.set(of, parts.set(b.dutchId!, [...(parts.get(b.dutchId!) ?? []), b]));
  }
  const out = new Map<string, { amount: number; ladder: string }>();
  const into = new Map<string, number>();
  for (const { dutch, ladder, rungs, seed } of all) {
    const extras = [...(dutches.get(dutch)?.values() ?? [])].flatMap((d) => dutchExtra(d) ?? []);
    const extra = extras[0] && { money: extras[0].money, riding: extras.flatMap((e) => e.riding) };
    const first = rungs[0];
    const start = first ? { amount: first.stake, money: first.money } : seed!;
    if (!extra || start.money !== extra.money) continue;
    let left = start.amount;
    let moved = 0;
    for (const { bet, amount } of extra.riding) {
      const free = round2(amount - (out.get(bet.id)?.amount ?? 0));
      const take = round2(Math.min(left, free));
      if (!(take > 0)) continue;
      out.set(bet.id, { amount: round2((out.get(bet.id)?.amount ?? 0) + take), ladder });
      left = round2(left - take);
      moved = round2(moved + take);
    }
    if (first && moved > 0) into.set(first.id, moved);
  }
  if (!out.size) return bets;
  return bets.map((b) => {
    const t = out.get(b.id);
    const f = into.get(b.id);
    return t ? { ...b, toLadder: t } : f ? { ...b, fromWin: f } : b;
  });
}

const ORDINAL = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'];

/** What a dutch's row says of its ladder: "Second split's win went to a ladder", and how much of it; null with nothing moved. */
export function movedText(dutch: Bet[]): { text: string; amount: number; money: Money } | null {
  const moved = dutch.flatMap((b, i) => (b.toLadder ? [{ n: ORDINAL[i] ?? `Split ${i + 1}`, b }] : []));
  if (!moved.length) return null;
  const names = moved.map((x, i) => (i ? x.n.toLowerCase() : x.n));
  return {
    text: names.length === 1 ? `${names[0]} split's win went to a ladder` : `${names.slice(0, -1).join(', ')} and ${names.at(-1)} splits' wins went to a ladder`,
    amount: round2(moved.reduce((s, x) => s + x.b.toLadder!.amount, 0)),
    money: profitMoney(moved[0]!.b.money),
  };
}
