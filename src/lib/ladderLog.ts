// BT-139: the Ladders page's Log and its record. Nothing is stored: it is the same bets the Bets log shows, read as
// ladders. Money rules are the chain's own (`chainSummary`, src/lib/rollover.ts, with BT-138's marks).

import type { WinSource } from './betSource';
import { ladderSource } from './ladderStart';
import { moneyGroups } from './headline';
import type { MoneyScope } from './money';
import { chainPending, chainsOf, chainSummary, isLadder, ladderReport, type ChainSummary, type LadderProgress, type LadderReport } from './rollover';
import { byMoney } from './scope';
import type { Bet, Money } from './types';

/** Where a ladder came from. It stays what it was when the dutch or the PP is deleted since. */
export type LadderFromKind = 'dutch' | 'pp' | 'win' | 'bet';
export const LADDER_FROM: LadderFromKind[] = ['dutch', 'pp', 'win', 'bet'];
export const LADDER_FROM_LABEL: Record<LadderFromKind, string> = { dutch: 'Double dutch', pp: 'PP', win: 'Rollover or dutch win', bet: 'Plain bet' };

const KIND: Record<WinSource['kind'], LadderFromKind> = { 'dutch-win': 'dutch', 'pp-win': 'pp', 'bet-win': 'win' };
export const ladderFromKind = (chain: Bet[]): LadderFromKind => {
  const s = ladderSource(chain);
  return s ? KIND[s.kind] : 'bet';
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

/** What a ladder's row says on the Ladders page: what rides now, or what it came to. */
export function ladderLine(s: ChainSummary, p: LadderProgress, money: (n: number, m: Money) => string): string {
  if (s.outcome === 'pending') return `${money(p.amount, p.money)} rides on rung ${p.rung}`;
  if (s.outcome === 'open') return `${money(p.amount, p.money)} won, waiting for rung ${p.rung}`;
  return `${p.climbed} ${p.climbed === 1 ? 'rung' : 'rungs'} climbed · ${money(s.stake, s.bets[0]!.money)} in, ${money(p.amount, p.money)} out`;
}

export interface LadderTally {
  /** Every ladder, those still playing too. */
  started: number;
  playing: number;
  won: number;
  lost: number;
  /** Closed at exactly its first stake: neither won nor lost, as everywhere in the app. */
  even: number;
  /** won / (won + lost); null with none. */
  winRate: number | null;
  /** Closed ladders only. */
  netProfit: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function tally(items: LadderItem[]): LadderTally {
  const n = (o: string) => items.filter((x) => x.summary.outcome === o).length;
  const [won, lost] = [n('won'), n('lost')];
  return {
    started: items.length,
    playing: items.filter(isPlaying).length,
    won,
    lost,
    even: n('even'),
    winRate: won + lost ? won / (won + lost) : null,
    netProfit: round2(items.reduce((s, x) => s + (isPlaying(x) ? 0 : x.summary.profit), 0)),
  };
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

