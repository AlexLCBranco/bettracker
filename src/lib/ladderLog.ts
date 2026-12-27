// BT-139: the Ladders page's Log and its record. Nothing is stored: it is the same bets the Bets log shows, read as
// ladders. Money rules are the chain's own (`chainSummary`, src/lib/rollover.ts, with BT-138's marks).

import type { WinSource } from './betSource';
import { ladderSource } from './ladderStart';
import { moneyGroups } from './headline';
import type { MoneyScope } from './money';
import { chainPending, chainsOf, chainSummary, isDead, isLadder, ladderFork, ladderReport, type ChainSummary, type LadderProgress, type LadderReport } from './rollover';
import { byMoney } from './scope';
import { startingSeeds, type LadderSeed } from './ladderSeed';
import { MONEY, type Bet, type Money } from './types';

/** Where a ladder came from. It stays what it was when the dutch or the PP is deleted since. */
export type LadderFromKind = 'dutch' | 'pp' | 'win' | 'bet';
export const LADDER_FROM: LadderFromKind[] = ['dutch', 'pp', 'win', 'bet'];
export const LADDER_FROM_LABEL: Record<LadderFromKind, string> = { dutch: 'Double dutch', pp: 'PP', win: 'Rollover or dutch win', bet: 'Plain bet' };

const KIND: Record<WinSource['kind'], LadderFromKind> = { 'dutch-win': 'dutch', 'pp-win': 'pp', 'bet-win': 'win' };
export const ladderFromKind = (chain: Bet[]): LadderFromKind => {
  const s = ladderSource(chain);
  // BT-250: a won bet's winnings only: a plain bet all the same
  return s && !(s.kind === 'bet-win' && s.of === 'bet') ? KIND[s.kind] : 'bet';
};

export interface LadderItem {
  id: string;
  /** Its rungs, in the order placed. */
  bets: Bet[];
  summary: ChainSummary;
  from: LadderFromKind;
}

/** The last rung's day, then when it was logged: what "newest" goes by. */
const lastOf = (x: LadderItem) => x.bets.at(-1)!;
const newest = (a: LadderItem, b: LadderItem) => {
  const [x, y] = [lastOf(a), lastOf(b)];
  return (y.gameDate || y.placedDate).localeCompare(x.gameDate || x.placedDate) || y.createdAt.localeCompare(x.createdAt) || b.id.localeCompare(a.id);
};

/** Every ladder of a money scope, newest first. A ladder is whole, in the money it started with. */
export function ladderItems(bets: Bet[], scope: MoneyScope = 'both'): LadderItem[] {
  return [...chainsOf(bets)]
    .filter(([, chain]) => isLadder(chain))
    .map(([id, chain]) => {
      const summary = chainSummary(chain, bets);
      return { id, bets: summary.bets, summary, from: ladderFromKind(chain) };
    })
    .filter((x) => byMoney([x.bets[0]!], scope).length > 0)
    .sort(newest);
}

export const isPlaying = (x: LadderItem) => chainPending(x.summary.outcome);

/**
 * The money in ladders now, under the Bets page's Open (Net leaves it out until a ladder is over): what rides on each
 * rung being played, what a won rung holds for the next one, and what a ladder with no bet yet was started with. One
 * amount per money: a bonus ladder's is B$ until a rung wins. No period and no filter: it is what is in them now.
 */
export function inLadders(bets: Bet[], seeds: LadderSeed[], scope: Exclude<MoneyScope, 'both'>): { ladders: number; amounts: { money: Money; amount: number }[] } {
  const playing = ladderItems(bets, scope).filter(isPlaying);
  const waiting = seeds.filter((s) => s.money === scope || (scope === 'real' && s.money === 'bonus'));
  const sum = new Map<Money, number>();
  const add = (m: Money, n: number) => sum.set(m, round2((sum.get(m) ?? 0) + n));
  for (const s of waiting) add(s.money, s.amount);
  for (const { summary: s } of playing) {
    // what was added and waits for its next rung is in `waiting` already
    if (s.outcome === 'open') add(s.bankedMoney, s.banked - s.waits);
    else for (const b of s.rungs) if (b.result === 'pending') add(b.money, b.stake);
  }
  return { ladders: playing.length + startingSeeds(waiting, bets).length, amounts: MONEY.flatMap((money) => (sum.get(money) ? [{ money, amount: sum.get(money)! }] : [])) };
}

/** What a ladder's row says on the Ladders page, and the last line of its card: both ways it can go (BT-227), or what it came to. */
export function ladderLine(s: ChainSummary, p: LadderProgress, money: (n: number, m: Money) => string): string {
  if (s.outcome === 'pending') return ladderFork(s, money);
  if (s.outcome === 'open') return `${money(round2(p.amount - s.waits), p.money)} won${s.waits ? ` + ${money(s.waits, p.money)} added` : ''}, waiting for rung ${p.rung}`;
  return `${p.climbed} ${p.climbed === 1 ? 'rung' : 'rungs'} climbed · ${money(s.stake, s.bets[0]!.money)} in, ${money(p.amount, p.money)} out`;
}

/**
 * BT-229: how much of a dutch's extra win a dead ladder had been given: money no net counts as lost, since it was never the
 * dutch's nor put in by him (src/lib/ladderMoney.ts). 0 for any other ladder.
 */
export const winLost = (s: ChainSummary): number => (isDead(s) ? s.given : 0);

export interface LadderTally {
  /** Every ladder, those still playing too. */
  started: number;
  playing: number;
  won: number;
  lost: number;
  /** BT-228: ended by a cash-out: in neither of the two above, nor even. */
  cashed: number;
  /** Closed at exactly its first stake: neither won nor lost, as everywhere in the app. */
  even: number;
  /** won / (won + lost); null with none. */
  winRate: number | null;
  /** Closed ladders only. */
  netProfit: number;
  /** BT-229: wins put on ladders that died (`winLost`), added up; in no total outside the Ladders page. */
  winsLost: number;
  /** `netProfit` with that money taken as his. */
  netWithWins: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function tally(items: LadderItem[]): LadderTally {
  const n = (o: string) => items.filter((x) => x.summary.outcome === o && !x.summary.cashed).length;
  const [won, lost] = [n('won'), n('lost')];
  const netProfit = round2(items.reduce((s, x) => s + (isPlaying(x) ? 0 : x.summary.profit), 0));
  const winsLost = round2(items.reduce((s, x) => s + winLost(x.summary), 0));
  return {
    started: items.length,
    playing: items.filter(isPlaying).length,
    won,
    lost,
    cashed: items.filter((x) => x.summary.cashed).length,
    even: n('even'),
    winRate: won + lost ? won / (won + lost) : null,
    netProfit,
    winsLost,
    netWithWins: round2(netProfit - winsLost),
  };
}

/** BT-251: "Ladders: 3 won · 5 dead · 1 cashed", under the ladders' money on the Bets and Analytics pages; '' with none over. */
export function recordLine({ won, lost, cashed, even }: LadderTally): string {
  const said = [won && `${won} won`, lost && `${lost} dead`, cashed && `${cashed} cashed`, even && `${even} even`].filter(Boolean);
  return said.length ? `Ladders: ${said.join(' · ')}` : '';
}

export interface LadderRecord extends LadderTally {
  /** The figures Analytics' Ladders tab had (BT-35). */
  report: LadderReport;
  from: ({ kind: LadderFromKind } & LadderTally)[];
}

export const ladderRecord = (items: LadderItem[]): LadderRecord => ({
  ...tally(items),
  report: ladderReport(items.flatMap((x) => x.bets)),
  from: LADDER_FROM.map((kind) => ({ kind, ...tally(items.filter((x) => x.from === kind)) })),
});

/** The ladders per money shown apart: one group, or real (bonus in it, as the Real filter counts) and hypothetical for "All". */
export const ladderGroups = (items: LadderItem[], scope: MoneyScope): { money: Exclude<MoneyScope, 'both'>; items: LadderItem[] }[] =>
  moneyGroups(items.map((x) => x.bets[0]!), scope)
    .map((g) => {
      const firsts = new Set(g.bets.map((b) => b.id));
      return { money: g.money, items: items.filter((x) => firsts.has(x.bets[0]!.id)) };
    })
    .filter((g) => g.items.length > 0);

