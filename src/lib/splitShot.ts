// Splitting a banked shot in two halves, each a shot of its own (owner, 2026-12-21: a double dutch can bank far more than
// one shot is meant to carry). The bets themselves are halved, the WHOLE dutch it came from included (the lost split too),
// so each half is an ordinary shot with the same odds and every total, count and stat reads it with no rule of its own.
// The halves are two bets in every count. `Bet.splitFrom` only says they were one: for the "1/2" marks, the line over them
// in the Bets log, joining them back, and the two places that must still see one original (missions, a dutch's ladder).

import { emptyDutchNote, type DutchNote, type DutchNotes } from './dutchNotes';
import type { LadderSeed } from './ladderSeed';
import { withLadderWins } from './ladderMoney';
import { ownProfit, profit } from './money';
import { baseStakeOf, chainOrder, chainSummary, isLadder, newRolloverId, payoutOf } from './rollover';
import { injuryJSON } from './injuryInfo';
import type { Bet, Money, SplitFrom } from './types';

/** A shot is offered a split from this many units started on, so that each half starts from 1u or more. */
export const SPLIT_FROM_UNITS = 2;

const ID = /^[A-Za-z0-9_-]{1,100}$/;
const isId = (v: unknown): v is string => typeof v === 'string' && ID.test(v);
const cents = (n: number) => Math.round(n * 100);

/** Reads the mark from a client, a file or the database (an object or its JSON); anything unreadable is no mark. */
export function readSplitFrom(raw: unknown): SplitFrom | null {
  let r = raw as Record<string, unknown> | null;
  if (typeof raw === 'string') {
    try {
      r = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  if (!r || typeof r !== 'object' || !isId(r.id) || !isId(r.bet) || typeof r.n !== 'number' || !Number.isInteger(r.n) || r.n < 1) return null;
  if (typeof r.odds !== 'number' || !(r.odds > 0) || !Number.isFinite(r.odds)) return null;
  return { id: r.id, n: r.n, bet: r.bet, odds: r.odds, ...(isId(r.dutch) ? { dutch: r.dutch } : {}) };
}

export const splitFromJSON = (s: SplitFrom | null | undefined): string | null => (s ? JSON.stringify(s) : null);

/** What a split or a join writes, all or nothing: bets as they are to be, ids to delete, and the same for the notes of dutches and rollovers. */
export interface Swap {
  put: Bet[];
  gone: string[];
  notes: DutchNote[];
  notesGone: string[];
}
export type SwapPlan = ({ ok: true; back: Swap } & Swap) | { ok: false; error: string };

const no = (error: string): SwapPlan => ({ ok: false, error });

/** The bets a split halves: the shot's, and the rest of the dutches they are in. */
const wholeOf = (rolloverId: string, all: Bet[]) => {
  const chain = all.filter((b) => b.rolloverId === rolloverId);
  const dutches = new Set(chain.flatMap((b) => (b.dutchId ? [b.dutchId] : [])));
  return { chain, whole: chainOrder(all.filter((b) => b.rolloverId === rolloverId || (b.dutchId && dutches.has(b.dutchId)))) };
};

/** Why this shot cannot be split; null when it can. */
export function splitRefusal(rolloverId: string, all: Bet[]): string | null {
  const { chain, whole } = wholeOf(rolloverId, all);
  if (!chain.length || isLadder(chain) || chainSummary(chain, all).outcome !== 'open') return 'Only a banked shot can be split';
  if (whole.some((b) => b.money === 'bonus')) return 'A shot with bonus money in it cannot be split';
  if (all.some((b) => b.cover?.some((c) => whole.some((x) => x.id === c.bet)))) return 'A shot that covered a cash-out cannot be split';
  if (whole.some((b) => b.result === 'pending')) return 'Settle the rest of its dutch first';
  if (whole.some((b) => b.rolloverId && b.rolloverId !== rolloverId)) return 'The sides of this dutch are banked on their own already';
  return null;
}

/** Is a split offered: it can be, and it started from 2u or more (`unit`: the size now, for bets from before units). */
export function splitOffered(rolloverId: string, all: Bet[], unit: number | null): boolean {
  if (splitRefusal(rolloverId, all)) return false;
  const first = chainOrder(all.filter((b) => b.rolloverId === rolloverId))[0]!;
  const size = first.unitSize ?? unit;
  return !!size && baseStakeOf(first, all) / size >= SPLIT_FROM_UNITS - 1e-9;
}

/**
 * A bet's stake (and cash-out) in two, in cents: as even as can be with the two payouts adding up to exactly what the
 * bet paid. `want`: the first half's stake when it is not half (a later leg: what the first half's last one paid).
 */
function halve(b: Bet, want: number | null): [Pick<Bet, 'stake' | 'cashout'>, Pick<Bet, 'stake' | 'cashout'>] | null {
  const total = cents(b.stake);
  const cash = b.cashout == null ? null : cents(b.cashout);
  const start = want ?? Math.ceil(total / 2);
  for (let i = 0; i <= 400; i++) {
    const one = start + (i % 2 ? (i + 1) / 2 : -i / 2);
    if (one < 1 || one >= total) continue;
    const part = (stake: number, back: number | null) => ({ stake: stake / 100, cashout: back == null ? null : back / 100 });
    const a = part(one, cash == null ? null : Math.ceil(cash / 2));
    const z = part(total - one, cash == null ? null : Math.floor(cash / 2));
    if (cents(ownProfit({ ...b, ...a })) + cents(ownProfit({ ...b, ...z })) === cents(ownProfit(b))) return [a, z];
  }
  return null;
}

/** Every total's profit, per money: what a split or a join must never change. */
function moneyMade(bets: Bet[], seeds: LadderSeed[]): string {
  const sums: Partial<Record<Money, number>> = {};
  for (const b of withLadderWins(bets, seeds)) sums[b.money] = (sums[b.money] ?? 0) + cents(profit(b));
  return JSON.stringify([sums.real ?? 0, sums.bonus ?? 0, sums.hypothetical ?? 0]);
}

const after = (all: Bet[], s: Pick<Swap, 'put' | 'gone'>) => {
  const put = new Set([...s.put.map((b) => b.id), ...s.gone]);
  return [...all.filter((b) => !put.has(b.id)), ...s.put];
};

const EXACT = 'It cannot be done without changing a total by a cent';

export function planSplit(rolloverId: string, all: Bet[], notes: DutchNotes = {}, seeds: LadderSeed[] = []): SwapPlan {
  const why = splitRefusal(rolloverId, all);
  if (why) return no(why);
  const { chain, whole } = wholeOf(rolloverId, all);
  const odds = chainSummary(chain, all).odds;
  const group = whole.find((b) => b.splitFrom)?.splitFrom?.id ?? rolloverId;
  const mine = whole.find((b) => b.splitFrom)?.splitFrom?.n ?? 1;
  const next = Math.max(1, ...all.flatMap((b) => (b.splitFrom?.id === group ? [b.splitFrom.n] : []))) + 1;
  const ids = new Map<string, string>([[rolloverId, newRolloverId()]]);
  for (const b of whole) if (b.dutchId && !ids.has(b.dutchId)) ids.set(b.dutchId, crypto.randomUUID());
  const put: Bet[] = [];
  let before: { bet: Bet; paid: number } | null = null;
  for (const b of whole) {
    // a later leg took the payout of the one before it
    const want = before && !b.dutchId && cents(b.stake) === cents(payoutOf(before.bet)) ? before.paid : null;
    const parts = halve(b, want);
    if (!parts) return no(EXACT);
    const from: SplitFrom = b.splitFrom ?? { id: group, n: mine, bet: b.id, odds, ...(b.dutchId ? { dutch: b.dutchId } : {}) };
    // BT-212: split, it is no bet's twin any more
    const { pair: _t, ...own } = b;
    const one: Bet = { ...own, ...parts[0], splitFrom: from };
    const { pictures: _p, ...rest } = own;
    void [_p, _t];
    const two: Bet = {
      ...rest,
      ...parts[1],
      id: crypto.randomUUID(),
      legs: b.legs.map((l) => ({ ...l, id: crypto.randomUUID() })),
      dutchId: b.dutchId && ids.get(b.dutchId)!,
      rolloverId: b.rolloverId && ids.get(b.rolloverId)!,
      splitFrom: { ...from, n: next },
    };
    put.push(one, two);
    if (b.rolloverId) before = { bet: b, paid: cents(payoutOf(one)) };
  }
  const made = put.filter((b) => b.splitFrom!.n === next);
  const newNotes = [...ids].flatMap(([was, id]) => (notes[was] ? [{ ...notes[was]!, dutchId: id }] : []));
  const swap: Swap = { put, gone: [], notes: newNotes, notesGone: [] };
  if (moneyMade(after(all, swap), seeds) !== moneyMade(all, seeds)) return no(EXACT);
  return { ok: true, ...swap, back: { put: whole, gone: made.map((b) => b.id), notes: [], notesGone: newNotes.map((n) => n.dutchId) } };
}

/** The bets of each part of a split shot, in part order, a leg added since included. */
export function partsOf(group: string, all: Bet[]): { n: number; bets: Bet[] }[] {
  const parts = new Map<number, Bet[]>();
  for (const b of all) if (b.splitFrom?.id === group) parts.set(b.splitFrom.n, [...(parts.get(b.splitFrom.n) ?? []), b]);
  return [...parts].sort(([a], [z]) => a - z).map(([n, own]) => {
    const chains = new Set(own.flatMap((b) => (b.rolloverId ? [b.rolloverId] : [])));
    return { n, bets: chainOrder([...own, ...all.filter((b) => !b.splitFrom && b.rolloverId && chains.has(b.rolloverId))]) };
  });
}

/** What must be the same on every part to join them: everything but whose it is, its amounts and when it was saved. `was`: which bet of the part it is. */
export const alike = (b: Bet, was = b.splitFrom?.bet) =>
  JSON.stringify([
    was, b.book, b.placedDate, b.gameDate, b.type, b.situation, b.odds, b.fullOdds ?? null, b.result, b.preAnalysis, b.liveAnalysis, b.postAnalysis, b.betText, b.money, b.banked, b.ladder, b.wouldHave,
    b.unitSize, b.label, b.labelLink ?? '', b.labelWhy ?? '', b.labelReasons ?? [], injuryJSON(b.labelInjury), !!b.noBrainer, b.confidence ?? null, !!b.tvGame, b.special ?? null, b.part ?? 'full', b.timeLeft ?? '', b.overtime ?? null, !!b.dutchId, !!b.rolloverId, b.covered ?? 0, b.gave?.amount ?? 0,
    b.legs.map((l) => [l.sport, l.game, l.market, l.selection, l.odds, l.result, l.actual, l.part ?? 'full', l.timeLeft ?? '', l.had ?? null, l.scoreIn ?? '', l.minIn ?? null, l.league ?? '', l.spot ?? '', l.overtime ?? null, !!l.noBrainer, !!l.facts?.lead, l.facts?.kept ?? null, l.facts?.pot ?? null]),
  ]);
export const noteText = (n: DutchNote | undefined) => {
  const { dutchId: _d, ...rest } = { ...emptyDutchNote(''), ...n };
  void _d;
  return JSON.stringify(Object.entries(rest).sort(([a], [z]) => a.localeCompare(z)));
};

/** Why the parts of a split are not the same bets any more; null while they are (their amounts can be a cent apart). */
function partsDiffer(parts: { bets: Bet[] }[], notes: DutchNotes): string | null {
  const [first, ...others] = parts;
  if (!first || !others.length) return 'There is nothing to join back';
  const shape = (bets: Bet[]) => (bets.some((b) => !b.splitFrom) ? null : bets.map((b) => alike(b)).sort().join());
  const is = shape(first.bets);
  if (is == null || others.some((p) => shape(p.bets) !== is)) return 'The parts are no longer the same: one has a new leg, was closed or was edited';
  if (others.some((p) => p.bets.some((b) => b.pictures && Object.values(b.pictures).some((n) => n > 0)))) return 'A part has pictures of its own';
  if (groupPairs(parts).some(([a, z]) => noteText(notes[a]) !== noteText(notes[z]))) return 'The parts have different labels or notes';
  return null;
}

/** The first part's dutches and rollover, each beside the other parts'. */
const groupPairs = ([first, ...others]: { bets: Bet[] }[]) =>
  first!.bets
    .flatMap((b) => others.flatMap((p) => p.bets.filter((x) => x.splitFrom?.bet === b.splitFrom?.bet)).flatMap((t) => [[b.dutchId, t.dutchId], [b.rolloverId, t.rolloverId]]))
    .filter((p): p is [string, string] => !!p[0] && !!p[1]);

/** BT-149: a split in exactly two halves that are still the same bets with the same results. */
export function sameHalves(group: string, all: Bet[], notes: DutchNotes = {}): boolean {
  const parts = partsOf(group, all);
  return parts.length === 2 && !partsDiffer(parts, notes);
}

/** The same bet in the other half. */
export const inHalf = (b: Bet, half: Bet[] | undefined) => half?.find((x) => (b.pair ? x.pair?.id === b.pair.id : !!b.splitFrom && x.splitFrom?.bet === b.splitFrom.bet));

/** BT-149: an amount of two halves, never added up: "0,5u ×2"; both of them when an odd cent leaves them apart. */
export const halfTexts = (a: string, b: string): string[] => (a === b ? [`${a} ×2`] : [a, `+ ${b}`]);

/** Every part of the split back into the one shot it was; only while no part has moved on. */
export function planJoin(group: string, all: Bet[], notes: DutchNotes = {}, seeds: LadderSeed[] = []): SwapPlan {
  const parts = partsOf(group, all);
  const why = partsDiffer(parts, notes);
  if (why) return no(why);
  const [first, ...others] = parts as [(typeof parts)[number], ...typeof parts];
  const twinsOf = (b: Bet) => others.map((p) => inHalf(b, p.bets)!);
  const notesGone = [...new Set(groupPairs(parts).map(([, z]) => z))].filter((id) => notes[id]);
  const put = first.bets.map((b) => {
    const { splitFrom: _s, ...rest } = b;
    void _s;
    const sum = (f: (x: Bet) => number) => [b, ...twinsOf(b)].reduce((t, x) => t + cents(f(x)), 0) / 100;
    return { ...rest, stake: sum((x) => x.stake), cashout: b.cashout == null ? null : sum((x) => x.cashout ?? 0) };
  });
  const gone = others.flatMap((p) => p.bets);
  const swap: Swap = { put, gone: gone.map((b) => b.id), notes: [], notesGone };
  if (moneyMade(after(all, swap), seeds) !== moneyMade(all, seeds)) return no(EXACT);
  return { ok: true, ...swap, back: { put: [...first.bets, ...gone], gone: [], notes: notesGone.map((id) => notes[id]!), notesGone: [] } };
}

/** Which part of a split some bets are: "1/2"; null when they are none, or the other parts were deleted. */
export function partOf(bets: Bet[], all: Bet[]): { group: string; at: number; of: number } | null {
  const from = bets.find((b) => b.splitFrom)?.splitFrom;
  if (!from) return null;
  const ns = [...new Set(all.flatMap((b) => (b.splitFrom?.id === from.id ? [b.splitFrom.n] : [])))].sort((a, z) => a - z);
  return ns.length < 2 ? null : { group: from.id, at: ns.indexOf(from.n) + 1, of: ns.length };
}

/** The shot as it was before it was split: what it started from, its odds and what it had banked. */
export function splitOriginal(group: string, all: Bet[]): { stake: number; odds: number; paid: number; money: Money; unitSize: number | null } | null {
  const parts = partsOf(group, all);
  if (parts.length < 2) return null;
  const firsts = parts.map((p) => p.bets.find((b) => b.splitFrom)!);
  const stake = firsts.reduce((t, b) => t + cents(baseStakeOf(b, all)), 0) / 100;
  const { odds } = firsts[0]!.splitFrom!;
  return { stake, odds, paid: cents(stake * odds) / 100, money: firsts[0]!.money, unitSize: firsts[0]!.unitSize };
}

/** Table rows with the parts of one split shot together, in part order, at the place of the first; the others stay where they are. */
export function togetherParts<R>(rows: R[], betsOf: (r: R) => Bet[]): R[] {
  const from = (r: R) => betsOf(r).find((b) => b.splitFrom)?.splitFrom;
  if (rows.filter(from).length < 2) return rows;
  const done = new Set<string>();
  return rows.flatMap((r) => {
    const s = from(r);
    if (!s) return [r];
    if (done.has(s.id)) return [];
    done.add(s.id);
    return rows.filter((x) => from(x)?.id === s.id).sort((a, z) => from(a)!.n - from(z)!.n);
  });
}
