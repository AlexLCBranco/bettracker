// How far a ladder is, as bars: each rung by its legs, and the whole ladder toward its goal (only when it has one).

import { knownLegResults } from './actuals';
import type { LadderSeed } from './ladderSeed';
import { profitMoney } from './money';
import { chainSummary, ladderProgress, ridesOn } from './rollover';
import { rungMarks } from './rungParts';
import type { Bet, Money, Result } from './types';

export type LegMark = 'won' | 'lost' | 'void' | 'open';

const markOf = (r: Result): LegMark => (r === 'pending' ? 'open' : r === 'void' ? 'void' : r === 'lost' || r === 'half-lost' ? 'lost' : 'won');

const barOf = (marks: LegMark[]) => ({ marks, done: marks.filter((m) => m !== 'open').length });

/** BT-197: a dutch rung's: the dutch as one leg, then its singles. */
export const dutchBar = (splits: Bet[]) => barOf(rungMarks(splits).map(markOf));

/** A rung's legs in order, and how many are settled. A combination entered without legs, or one cashed out, is one piece. */
export function rungBar(b: Bet): { marks: LegMark[]; done: number } {
  const marks = b.type === 'combination' && b.legs.length && b.result !== 'cash-out' ? knownLegResults(b).map(markOf) : [markOf(b.result)];
  return barOf(marks);
}

/** BT-270: the words next to a rung's bar; null with one leg, which has no bar at all: its result says it. */
export const barText = ({ marks, done }: { marks: LegMark[]; done: number }): string | null => (marks.length > 1 ? `${done} of ${marks.length} legs done` : null);

export interface GoalBar {
  kind: 'rungs' | 'amount';
  value: number;
  goal: number;
  /** Parts of the goal, 0 to 1: what is secured, and up to where the rung being played takes it if it wins. */
  done: number;
  next: number;
  /** Whole percent of `done`, rounded down: 100 only once it is there. */
  percent: number;
  /** The money `goal` is in. */
  money: Money;
  state: 'playing' | 'reached' | 'lost' | 'ended';
}

function makeBar(kind: GoalBar['kind'], value: number, after: number, goal: number, money: Money, state: 'playing' | 'lost' | 'ended'): GoalBar {
  const part = (n: number) => Math.max(0, Math.min(1, n / goal));
  const done = part(value);
  return { kind, value, goal, done, next: Math.max(done, part(after)), percent: Math.floor(done * 100 + 1e-9), money, state: state === 'lost' ? 'lost' : value >= goal ? 'reached' : state };
}

/** The same for a ladder still waiting for its first bet: its money is in it, no rung is climbed. */
export function seedBars(s: LadderSeed): GoalBar[] {
  const has = s.money === 'bonus' ? 0 : s.amount;
  return [
    ...(s.goalRungs != null ? [makeBar('rungs', 0, 0, s.goalRungs, profitMoney(s.money), 'playing')] : []),
    ...(s.goalAmount != null ? [makeBar('amount', has, has, s.goalAmount, profitMoney(s.money), 'playing')] : []),
  ];
}

/** One bar per goal set, rungs first; none without a goal. A lost ladder shows how far it had come. */
export function goalBars(chain: Bet[]): GoalBar[] {
  const s = chainSummary(chain);
  const p = ladderProgress(chain);
  const last = s.rungs.at(-1)!;
  const pending = s.rungs.find((b) => b.result === 'pending');
  const lost = s.outcome === 'lost' ? s.rungs.find((b) => b.result === 'lost') : undefined;
  const playing = s.outcome === 'pending' || s.outcome === 'open';
  const money = profitMoney(last.money);
  const bar = (kind: GoalBar['kind'], value: number, after: number, goal: number) => makeBar(kind, value, after, goal, money, lost ? 'lost' : playing ? 'playing' : 'ended');
  // a goal amount is money won: a bonus stake still riding is not
  const won = (x: { amount: number; money: Money }) => (x.money === 'bonus' ? 0 : x.amount);
  const secured = won(lost ? { amount: lost.stake, money: lost.money } : p);
  return [
    ...(p.goal.goalRungs != null ? [bar('rungs', p.climbed, p.climbed + (pending ? 1 : 0), p.goal.goalRungs)] : []),
    ...(p.goal.goalAmount != null ? [bar('amount', secured, pending ? won(ridesOn(pending)) + s.waits : secured, p.goal.goalAmount)] : []),
  ];
}

/** "2 of 5 rungs · 40%", "R$ 400,00 of R$ 1.600,00 · 25%", with what became of it. */
export function goalBarText(b: GoalBar, money: (n: number, m: Money) => string): string {
  const of = b.kind === 'rungs' ? `${b.value} of ${b.goal} rungs` : `${money(b.value, b.money)} of ${money(b.goal, b.money)}`;
  return `${b.state === 'lost' ? 'lost at ' : b.state === 'ended' ? 'ended at ' : ''}${of} · ${b.percent}%${b.state === 'reached' ? ' ✓' : ''}`;
}
