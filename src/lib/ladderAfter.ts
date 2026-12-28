// "If it had kept going": the picks that would have come next on a ladder that is over. They are its planned picks, each
// with a result of its own; one pick is one rung, in the order of the game days. Never placed, so they count nowhere:
// only the ladder's own row reads this.

import type { LegMark } from './ladderBars';
import { plannedOf } from './ladderPlan';
import { formatOdds, profitMoney } from './money';
import { asRung, chainLegs, chainSummary, chainTotalOdds, isLadder, ladderOf, ridesOn } from './rollover';
import type { Bet, Money, PlannedPick } from './types';

export interface AfterStep {
  pick: PlannedPick;
  /** Its number on the ladder. */
  rung: number;
  /** What the ladder would hold after it, if it wins (a void: unchanged); null while an odds up to here is missing, and once dead. */
  amount: number | null;
  /** `after`: it would never have been played, the ladder had died on an earlier pick. */
  state: LegMark | 'after';
}

export interface LadderAfter {
  /** It lost; else the money was taken. */
  lost: boolean;
  /** What the next rung would have started with: the lost rung's payout had it won, or what was taken. */
  start: number;
  money: Money;
  steps: AfterStep[];
  /** What it would be at now: the picks won so far; null while the odds of one of them are missing. */
  now: number | null;
  /** What it comes to if every pick still to play wins too, and its total odds; null with an odds missing. */
  best: { amount: number; odds: number } | null;
  /** The pick it would have died on, and what was on it. */
  died: { pick: PlannedPick; amount: number | null } | null;
  /** The pick that would have taken it to its goal amount. */
  goal: { pick: PlannedPick; amount: number } | null;
}

const cents = (n: number) => Math.round(n * 100) / 100;

/**
 * BT-274: what a ladder that died would be at, had the rung it died on won: its stake at its own odds. A dutch rung goes on with
 * the split that pays least; `splits` has what each one pays (one amount for any other rung). null: no rung lost.
 */
export function hadItWon(chain: Bet[]): { amount: number; money: Money; splits: { id: string; amount: number }[] } | null {
  const leg = chainLegs(chain).find((l) => asRung(l).result === 'lost');
  if (!leg) return null;
  const paid = leg.map((b) => ({ id: b.id, ...ridesOn({ ...b, result: 'won' }) }));
  const { amount, money } = paid.reduce((least, x) => (x.amount < least.amount ? x : least));
  return { amount, money, splits: paid.map((x) => ({ id: x.id, amount: x.amount })) };
}

/** null for a ladder still going, or anything that is not one. */
export function ladderAfter(chain: Bet[], all: Bet[] = chain): LadderAfter | null {
  if (!isLadder(chain)) return null;
  const s = chainSummary(chain, all);
  if (s.outcome === 'pending' || s.outcome === 'open') return null;
  const dead = s.rungs.find((b) => b.result === 'lost');
  const from = (dead && hadItWon(chain)) || ridesOn(s.rungs.at(-1)!);
  const picks = plannedOf(chain);
  const goalAmount = ladderOf(chain).goalAmount;
  // a bonus that only came back pays its winnings only on the next win
  const times = (at: { amount: number; money: Money }, odds: number) => ({ amount: at.amount * (at.money === 'bonus' ? odds - 1 : odds), money: profitMoney(at.money) });

  // `line`: every pick so far winning; `held`: only the ones that did
  let line: typeof from | null = from;
  let held: typeof from | null = from;
  let odds = chainTotalOdds(chain, all);
  let died: LadderAfter['died'] = null;
  let goal: LadderAfter['goal'] = null;
  const steps = picks.map((pick, i): AfterStep => {
    const rung = s.rungs.length + i + 1;
    if (died) return { pick, rung, amount: null, state: 'after' };
    if (pick.result === 'lost') {
      died = { pick, amount: held && cents(held.amount) };
      return { pick, rung, amount: null, state: 'lost' };
    }
    if (pick.result !== 'void') {
      line = line && pick.odds != null ? times(line, pick.odds) : null;
      odds *= pick.odds ?? 1;
      if (pick.result === 'won') {
        held = held && pick.odds != null ? times(held, pick.odds) : null;
        if (!goal && goalAmount != null && held && held.money !== 'bonus' && from.amount < goalAmount && cents(held.amount) >= goalAmount) goal = { pick, amount: goalAmount };
      }
    }
    return { pick, rung, amount: line && cents(line.amount), state: pick.result ?? 'open' };
  });
  return {
    lost: !!dead,
    start: from.amount,
    money: profitMoney(from.money),
    steps,
    now: held && cents((held as typeof from).amount),
    best: line && !died ? { amount: cents((line as typeof from).amount), odds } : null,
    died,
    goal,
  };
}

/** The line under the picks: where it would be, or the pick it would have died on anyway. */
export function afterText(a: LadderAfter, money: (n: number, m: Money) => string): string {
  const m = (n: number) => money(n, a.money);
  if (!a.steps.length) return a.lost ? `Had that rung won, ${m(a.start)} would be on the next one` : `${m(a.start)} would be on the next one`;
  const goal = a.goal ? ` · goal of ${m(a.goal.amount)} reached with ${a.goal.pick.selection}` : '';
  if (a.died) return `It would have died on ${a.died.pick.selection}${a.lost ? ' anyway' : ''}${a.died.amount == null ? '' : `, with ${m(a.died.amount)} on it`}${goal}`;
  const open = a.steps.some((x) => x.state === 'open');
  const settled = a.steps.some((x) => x.state !== 'open');
  const now = !settled ? '' : a.now == null ? 'Still alive' : `It would be at ${m(a.now)}${open || !a.best ? '' : ` (odds ${formatOdds(a.best.odds, 2)})`}`;
  const best = !open ? '' : !a.best ? 'add the missing odds to see what it would pay' : `${m(a.best.amount)} if ${settled ? 'the rest' : 'it all'} wins (odds ${formatOdds(a.best.odds, 2)})`;
  const text = [now, best].filter(Boolean).join(' · ') + goal;
  return text[0]!.toUpperCase() + text.slice(1);
}
