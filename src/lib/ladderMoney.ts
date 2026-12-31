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
// BT-250: a plain won bet whose winnings only start a ladder is the same case: its stake is the part kept, its winnings the
// extra. The marks, and so every total, are the dutch's.
// The bankroll follows the real money and reads the bets without them (`unmarked`).

import { ownProfit, paidByBonus, profitMoney, winReturn } from './money';
import { movesMoney, winKey, type WinSource } from './betSource';
import { joinedAdds } from './ladderAdds';
import { withCovers } from './cover';
import { seedParts, waitingSeeds, waitingWins, winLadders, withWaits, type LadderSeed } from './ladderSeed';
import { asRung, bankableResult, chainLegs, chainOrder } from './rollover';
import type { Bet, LadderAdd, Money } from './types';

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

/** The split whose payout is the dutch's normal win: the won one, or of several the one that paid the least (of equal ones, the first). */
export function normalWin(dutch: Bet[]): Bet | null {
  const won = chainOrder(dutch.filter((b) => b.result === 'won'));
  return won.length ? won.reduce((m, b) => (winReturn(b) < winReturn(m) ? b : m)) : null;
}

/**
 * What a dutch won on top of its normal win: every winning payout but the smallest (of equal ones, the first split's is
 * kept). A bonus split's payout is its winnings, as real money. Splits in different money: only the real money rides. A
 * split banked for a rollover is not free to ride.
 */
export function dutchExtra(dutch: Bet[]): DutchExtra | null {
  const won = chainOrder(wonSplits(dutch)).map((bet) => ({ bet, amount: winReturn(bet) }));
  if (!won.length) return null;
  const smallest = normalWin(dutch);
  let riding = won.filter((x) => x.bet !== smallest && !x.bet.rolloverId && x.amount > 0);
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

/**
 * The same, when the dutch can start a ladder: none of it is in a rollover or a ladder already, or banked for one. BT-238:
 * but for its normal win, which is banked by itself: the extra is still free, whatever becomes of that shot.
 */
export function dutchWin(dutch: Bet[]): DutchExtra | null {
  const kept = normalWin(dutch);
  return dutch.some((b) => b.rolloverId && (b !== kept || b.ladder)) ? null : dutchExtra(dutch);
}

/** BT-250: what a won bet, or one cashed out in profit, won, when that alone starts a ladder; null for any other. A bonus one has nothing to split: its winnings are all it pays. */
export function betWinnings(b: Bet | undefined): DutchExtra | null {
  if (!b || !bankableResult(b) || paidByBonus(b)) return null;
  const amount = ownProfit(b);
  return amount > 0 ? { riding: [{ bet: b, amount }], amount, kept: b.stake, money: b.money, book: b.book } : null;
}

/** A dutch's (or a bet's, BT-250) win on a ladder: how much of that ladder's money it is, and the rung it went on, all its splits when that is a dutch (null: it still waits for one). */
interface Claim {
  source: WinSource;
  ladder: string;
  amount: number;
  money: Money;
  rung: Bet[] | null;
}

/** What the ladders' rungs have of wins that are moved: their first stake, and what was joined or added to it (BT-180); oldest ladder first. */
function winClaims(bets: Bet[]): Claim[] {
  // the win a ladder started from; null: only money put in since is from one
  const from = new Map<string, WinSource | null>();
  for (const b of bets) {
    if (!b.rolloverId || !b.ladder) continue;
    if (movesMoney(b.source)) from.set(b.rolloverId, from.get(b.rolloverId) ?? b.source);
    else if (!from.has(b.rolloverId) && b.ladder.added?.some((a) => movesMoney(a.source))) from.set(b.rolloverId, null);
  }
  if (!from.size) return [];
  const rungs = new Map<string, Bet[]>();
  for (const b of chainOrder(bets)) if (b.rolloverId && from.has(b.rolloverId)) rungs.set(b.rolloverId, [...(rungs.get(b.rolloverId) ?? []), b]);
  return [...rungs].flatMap(([ladder, bets]): Claim[] => {
    const legs = chainLegs(bets);
    const r = legs.map(asRung);
    const first = r[0]!;
    const start = from.get(ladder);
    const joined = first.ladder?.added ?? [];
    const claim = (add: LadderAdd, amount: number, at: number): Claim[] =>
      movesMoney(add.source) && amount > 0 ? [{ source: add.source, ladder, amount, money: r[at]!.money, rung: legs[at]! }] : [];
    // a first stake typed smaller than what was joined holds only that much
    let left = first.stake;
    const joinedIn = joined.flatMap((a) => {
      const amount = Math.min(left, a.amount);
      left = round2(left - amount);
      return claim(a, amount, 0);
    });
    return [
      ...(start ? [{ source: start, ladder, amount: left, money: first.money, rung: legs[0]! }] : []),
      ...joinedIn,
      ...joinedAdds(r).flatMap((x) => claim(x.add, x.add.amount, x.at)),
    ];
  });
}

/** Dutch id -> the ladder started from it (the oldest one, should there ever be two). */
export function dutchLadders(bets: Bet[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const c of winClaims(bets)) if (c.source.kind === 'dutch-win' && !m.has(c.source.dutch)) m.set(c.source.dutch, c.ladder);
  return m;
}

/** The bets without the marks, as they are saved; the same list when there are none. */
export function unmarked<T extends Pick<Bet, 'toLadder' | 'fromWin' | 'waits' | 'covered' | 'gave'>>(bets: T[]): T[] {
  const has = (b: T) => b.toLadder || b.fromWin || b.waits || b.covered || b.gave;
  if (!bets.some(has)) return bets;
  return bets.map((b) => {
    if (!has(b)) return b;
    const { toLadder: _t, fromWin: _f, waits: _w, covered: _c, gave: _g, ...rest } = b;
    void [_t, _f, _w, _c, _g];
    return rest as T;
  });
}

/**
 * Every bet, with the money a dutch's extra win put on a ladder marked on both sides. Needs all the bets (a ladder
 * without its dutch moves nothing). With no such ladder it is the list it was given. `seeds`: the ladders with no bet yet
 * (one whose ladder, or another from its win, has a bet is left out here). BT-180: and what waits for a running ladder's
 * next rung is marked on its last one (`waits`). BT-344: and a cash-out covered from a banked win, on both (`withCovers`).
 */
export const withLadderWins = (raw: Bet[], seeds: LadderSeed[] = []): Bet[] => withWaits(withMovedWins(withCovers(unmarked(raw)), seeds), seeds);

/** BT-186: a dutch rung's part of the win, over its splits by their stakes, to the cent. */
function shareOut(rung: Bet[], amount: number): [string, number][] {
  const stake = rung.reduce((s, b) => s + b.stake, 0);
  let left = amount;
  return rung.map((b, i) => {
    const part = i === rung.length - 1 || !(stake > 0) ? left : Math.min(left, round2((amount * b.stake) / stake));
    left = round2(left - part);
    return [b.id, part];
  });
}

function withMovedWins(bets: Bet[], seeds: LadderSeed[]): Bet[] {
  const waiting = waitingSeeds(seeds, bets, winLadders(bets));
  const goesTo = new Map(waitingWins(waiting, bets));
  const held = (s: LadderSeed) =>
    seedParts(s).flatMap((p): Claim[] => (movesMoney(p.source) ? [{ source: p.source, ladder: goesTo.get(winKey(p.source))!, amount: p.amount, money: s.money, rung: null }] : []));
  const all = [...winClaims(bets), ...waiting.flatMap(held)];
  if (!all.length) return bets;
  const wanted = new Set(all.flatMap((c) => (c.source.kind === 'dutch-win' ? [c.source.dutch] : [])));
  // a dutch whose shot was split since (src/lib/splitShot.ts) is several: the ladder's money came from every part
  const dutches = new Map<string, Map<string, Bet[]>>();
  for (const b of bets) {
    const of = b.dutchId && (wanted.has(b.dutchId) ? b.dutchId : b.splitFrom?.dutch);
    if (!of || !wanted.has(of)) continue;
    const parts = dutches.get(of) ?? new Map<string, Bet[]>();
    dutches.set(of, parts.set(b.dutchId!, [...(parts.get(b.dutchId!) ?? []), b]));
  }
  const extrasOf = (s: WinSource): DutchExtra[] =>
    s.kind === 'dutch-win' ? [...(dutches.get(s.dutch)?.values() ?? [])].flatMap((d) => dutchExtra(d) ?? []) : [betWinnings(bets.find((b) => s.kind === 'bet-win' && b.id === s.id)) ?? []].flat();
  const out = new Map<string, { amount: number; ladder: string }>();
  const onRung = new Map<string, { rung: Bet[]; amount: number }>();
  for (const { source, ladder, amount: start, money, rung } of all) {
    const extras = extrasOf(source);
    const extra = extras[0] && { money: extras[0].money, riding: extras.flatMap((e) => e.riding) };
    if (!extra || money !== extra.money) continue;
    let left = start;
    let moved = 0;
    for (const { bet, amount } of extra.riding) {
      const free = round2(amount - (out.get(bet.id)?.amount ?? 0));
      const take = round2(Math.min(left, free));
      if (!(take > 0)) continue;
      out.set(bet.id, { amount: round2((out.get(bet.id)?.amount ?? 0) + take), ladder });
      left = round2(left - take);
      moved = round2(moved + take);
    }
    if (rung && moved > 0) {
      const id = rung[0]!.id;
      onRung.set(id, { rung, amount: round2((onRung.get(id)?.amount ?? 0) + moved) });
    }
  }
  if (!out.size) return bets;
  const into = new Map([...onRung.values()].flatMap((x) => shareOut(x.rung, x.amount)));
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
