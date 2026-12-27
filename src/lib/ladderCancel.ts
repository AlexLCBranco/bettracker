// BT-264: "Cancel ladder": a ladder that never really got going is undone. Its bets stay, as the plain bets they are, so no
// total moves but by their own results; a win it came from is free again by itself (its rungs do not carry it any more).
// Who is offered it, what it changes, and what is said of it afterwards. Each bet that was in it keeps a mark
// (`Bet.cancelled`), a ladder with no bet yet keeps its waiting amount with the day (`LadderSeed.cancelled`): they only
// tell where the money came from and went, and no total reads them.

import { isWinSource, type WinSource } from './betSource';
import { cashoutWord, isEvenCashout } from './cashout';
import { formatDate } from './dates';
import { startedFrom, type FromInput, type StartedFrom } from './ladderFrom';
import { allAdds } from './ladderAdds';
import { seedParts, type LadderSeed } from './ladderSeed';
import { winNames } from './ladderStart';
import { formatMoney, ownProfit, profitMoney } from './money';
import { bankableResult, chainLegs, chainOrder, isLadder, ladderOf, ridesOn } from './rollover';
import type { Bet, BetInput, CancelledLadder, Money } from './types';

const round2 = (n: number) => Math.round(n * 100) / 100;

/** A ladder's bets: the won bet it was started from, when that is its first rung, and what was placed for it since, rung by rung. */
function partsOf(chain: Bet[]): { start: Bet | null; placed: Bet[][] } {
  const legs = chainLegs(chain);
  const first = legs[0];
  const start = first?.length === 1 && ladderOf(chain).from?.includes(first[0]!.id) ? first[0]! : null;
  return { start, placed: start ? legs.slice(1) : legs };
}

const stakeOf = (bets: Bet[]) => round2(bets.reduce((s, b) => s + b.stake, 0));
/** What a cashed-out bet, or a dutch with a split cashed out, gave back; null for any other. */
function cashedBack(bets: Bet[]): number | null {
  if (!bets.some((b) => b.result === 'cash-out') || bets.some((b) => !['cash-out', 'void', 'lost', 'half-lost'].includes(b.result))) return null;
  return round2(bets.reduce((s, b) => s + (b.result === 'cash-out' ? (b.cashout ?? 0) : b.result === 'void' ? b.stake : b.result === 'half-lost' ? b.stake / 2 : 0), 0));
}

/** The won bet that "Delete ladder" would delete too: the one the ladder was started from. */
export const startBet = (chain: Bet[]): Bet | null => {
  const { start } = isLadder(chain) ? partsOf(chain) : { start: null };
  return start && bankableResult(start) ? start : null;
};

/** Nothing placed for it since it was started, or its first bet cashed out about even and nothing after. A ladder with no bet yet always can be. */
export function canCancel(chain: Bet[]): boolean {
  if (!isLadder(chain)) return false;
  const { start, placed } = partsOf(chain);
  if (start && !bankableResult(start)) return false;
  if (!placed.length) return true;
  if (placed.length > 1) return false;
  const back = cashedBack(placed[0]!);
  return back != null && isEvenCashout(back, stakeOf(placed[0]!));
}

export interface CancelPlan {
  patches: { id: string; patch: Partial<BetInput> }[];
  /** Its own amount, and the money added that was on its bet: back with that bet, so it must not wait again. What was added and not placed yet does wait again. */
  gone: LadderSeed[];
}

/** What cancelling it changes. `on`: the day; `name`: what started it, in words, for when that is deleted. */
export function cancelPlan(chain: Bet[], seeds: LadderSeed[], on: string, name?: string): CancelPlan {
  const { goalRungs: _r, goalAmount: _a, taken: _t, planned: _p, added: _d, ...from } = ladderOf(chain);
  void [_r, _a, _t, _p, _d];
  const id = chain[0]!.rolloverId!;
  const source = chain.map((b) => b.source).find(isWinSource);
  const mark: CancelledLadder = { ladder: id, on, ...(source ? { source } : {}), ...from, ...(name ? { name } : {}), ...(partsOf(chain).placed.length ? { placed: true } : {}) };
  const used = new Set([id, ...allAdds(chainOrder(chain)).map((a) => a.id)]);
  return {
    patches: chain.map((b) => ({ id: b.id, patch: { rolloverId: null, banked: false, ladder: null, ...(isWinSource(b.source) ? { source: null } : {}), cancelled: [...(b.cancelled ?? []), mark] } })),
    gone: seeds.filter((s) => used.has(s.id)),
  };
}

/** A cancelled ladder, as the list and its bets' chips say it. */
export interface CancelledItem {
  id: string;
  on: string;
  /** The money it was in. */
  money: Money;
  /** What started it, as it is now; null: nothing on record, or deleted since (`name` still says it). */
  from: StartedFrom | null;
  name: string;
  /** What the bet it was started from paid, when that was its first rung. */
  paid: { amount: number; money: Money } | null;
  /** Its first bet (a dutch: its splits); none: nothing was placed. */
  placed: Bet[];
  /** `placed` is empty because that bet was deleted since. */
  lost: boolean;
  /** Money in and back, in `money` and `backMoney`; with nothing placed, all of it is back. */
  in: number;
  back: number;
  backMoney: Money;
  /** What its bet made. */
  net: number;
}

/** Its first bet's row in the Bets log. */
export const placedKey = (placed: Bet[]) => (placed.length > 1 ? `dutch:${placed[0]!.dutchId}` : `bet:${placed[0]!.id}`);

/** How its first bet ended, in words: "cashed out Even-ish". */
function endedWord(x: CancelledItem): string {
  const back = cashedBack(x.placed);
  if (back == null) return 'is not a cash-out any more';
  const word = cashoutWord(back, x.in).replace(/ ?cash-out$/i, '');
  return `was cashed out${word ? ` ${word}` : ''}`;
}

/** Every ladder cancelled, newest first. `seeds`: every waiting amount kept, the cancelled ones too. */
export function cancelledLadders(o: FromInput, seeds: LadderSeed[] = []): CancelledItem[] {
  const groups = new Map<string, { mark: CancelledLadder; bets: Bet[] }>();
  for (const b of o.bets)
    for (const mark of b.cancelled ?? []) {
      const g = groups.get(mark.ladder);
      if (g) g.bets.push(b);
      else groups.set(mark.ladder, { mark, bets: [b] });
    }
  const ofBets = [...groups.values()].map(({ mark, bets }): CancelledItem => {
    const isStart = (b: Bet) => !!mark.from?.includes(b.id);
    const start = bets.find(isStart);
    const placed = chainOrder(bets.filter((b) => !isStart(b)));
    const ladder = { goalRungs: null, goalAmount: null, taken: false, ...(mark.from ? { from: mark.from } : {}), ...(mark.anyAmount ? { anyAmount: true as const } : {}) };
    const from = startedFrom([{ id: start?.id, source: mark.source ?? null, ladder }], o);
    const paid = start && bankableResult(start) ? ridesOn(start) : null;
    const money = (placed[0] ?? start)!.money;
    const all = { id: mark.ladder, on: mark.on, from, name: from?.name ?? mark.name ?? (mark.anyAmount ? 'a typed amount' : ''), paid, placed, lost: !placed.length && !!mark.placed };
    if (!placed.length) return { ...all, money: paid?.money ?? money, in: paid?.amount ?? 0, back: paid?.amount ?? 0, backMoney: paid?.money ?? money, net: 0 };
    return { ...all, money, in: stakeOf(placed), back: cashedBack(placed) ?? round2(placed.reduce((s, b) => s + b.stake + ownProfit(b), 0)), backMoney: profitMoney(money), net: round2(placed.reduce((s, b) => s + ownProfit(b), 0)) };
  });
  const waited = seeds.flatMap((s): CancelledItem[] => {
    if (!s.cancelled || groups.has(s.id)) return [];
    const parts: { source: WinSource | null }[] = seedParts(s);
    const from = parts.length === 1 && s.source ? startedFrom([{ source: s.source, ladder: { goalRungs: null, goalAmount: null, taken: false } }], o) : null;
    return [{ id: s.id, on: s.cancelled, money: s.money, from, name: from?.name ?? winNames(parts, { bets: o.bets, batches: o.batches ?? [], notes: o.dutchNotes ?? {}, names: o.names }), paid: null, placed: [], lost: false, in: s.amount, back: s.amount, backMoney: s.money, net: 0 }];
  });
  return [...ofBets, ...waited].sort((a, b) => b.on.localeCompare(a.on) || b.id.localeCompare(a.id));
}

/** A piece of the story; with `row` or `path`, a name that opens that bet. */
export interface StoryPart {
  text: string;
  row?: { key: string; bets: Bet[] };
  path?: string;
}

/** How a cancelled ladder ended, for the list. */
export const cancelledEnd = (x: CancelledItem): string => (x.placed.length ? `First bet ${endedWord(x)}` : x.lost ? 'Its first bet was deleted since' : 'No bet was placed on it');

/** The whole story in one line: what it was started from, what its bet took and gave back, and the day it was cancelled. */
export function cancelledStory(x: CancelledItem, money: (n: number, m: Money, signed?: boolean) => string = formatMoney): StoryPart[] {
  const how = [x.from?.how, x.paid && `paid ${money(x.paid.amount, x.paid.money)}`].filter(Boolean).join(', ');
  return [
    ...(x.name ? [{ text: 'Was a ladder started from ' }, { text: x.name, ...(x.from?.row ? { row: x.from.row } : x.from ? { path: x.from.path } : {}) }, { text: how ? ` (${how}). ` : '. ' }] : [{ text: 'Was a ladder. ' }]),
    ...(x.placed.length
      ? [{ text: 'Its ' }, { text: 'first bet', row: { key: placedKey(x.placed), bets: x.placed } }, { text: ` ${endedWord(x)}: ${money(x.in, x.money)} in, ${money(x.back, x.backMoney)} back, ${money(x.net, x.backMoney, true)}. ` }]
      : [{ text: `${cancelledEnd(x)}. ` }]),
    { text: `Cancelled ${formatDate(x.on)}.` },
  ];
}
