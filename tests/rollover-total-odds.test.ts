// BT-118: a rollover's total odds are its legs' odds multiplied (a dutch leg at its combined odds), whatever the
// result: never the 0.00 a dead dutch leg returned. Display only: chainSummary (money) is unchanged.
import { describe, expect, it } from 'vitest';
import { rowCard } from '@/lib/cards';
import { chainSummary, chainTotalOdds, chainWouldPay } from '@/lib/rollover';
import type { Result } from '@/lib/types';
import { bet } from './helpers';

const at = (n: number) => `2026-12-14T12:00:0${n}.000Z`;
// the screenshot: a single leg @1.51, then a dutch @2.40 + @2.94 (combined 1/(1/2.4+1/2.94) = 1.3213)
function chain(first: Result, a: Result, b: Result, cash?: number) {
  return [
    bet({ rolloverId: 'r', betText: 'Wemby 6 more pts', odds: 1.51, stake: 1000, result: first, banked: first === 'won', cashout: cash ?? null, money: 'hypothetical', createdAt: at(1) }),
    bet({ rolloverId: 'r', dutchId: 'd', betText: 'Maxey 3 2h ass', odds: 2.4, stake: 832, result: a, money: 'hypothetical', createdAt: at(2) }),
    bet({ rolloverId: 'r', dutchId: 'd', betText: 'Maxey 15 2h pts', odds: 2.94, stake: 678, result: b, money: 'hypothetical', createdAt: at(3) }),
  ];
}
const combined = 1 / (1 / 2.4 + 1 / 2.94);
const total = 1.51 * combined;

describe('rollover total odds', () => {
  it('the screenshot: lost at the dutch step shows 1.51 × the dutch combined, not 0.00', () => {
    const bets = chain('won', 'lost', 'lost');
    // the cause: the money odds multiply what each leg returned, and a dead dutch returned 0
    expect(chainSummary(bets).odds).toBe(0);
    expect(chainTotalOdds(bets)).toBeCloseTo(total, 6);
    const card = rowCard({ kind: 'rollover', rolloverId: 'r', bets });
    expect(card.odds).toBe('2.00');
    expect(card.oddsTitle).toBe('would have paid H$ 1.995,24');
  });
  it('lost at the first step, won, still open: the same number', () => {
    for (const bets of [chain('lost', 'pending', 'pending'), chain('won', 'won', 'lost'), chain('won', 'pending', 'pending')]) {
      expect(chainTotalOdds(bets)).toBeCloseTo(total, 6);
      expect(chainTotalOdds(bets)).toBeGreaterThan(0);
    }
    // BT-365: a leg cashed out counts what it paid (tests/cashed-rollover-odds.test.ts)
    expect(chainTotalOdds(chain('cash-out', 'pending', 'pending', 600))).toBeCloseTo(0.6 * combined, 6);
  });
  it('only a lost chain says what it would have paid', () => {
    expect(rowCard({ kind: 'rollover', rolloverId: 'r', bets: chain('won', 'pending', 'pending') }).oddsTitle).toBeUndefined();
    expect(chainWouldPay(chain('lost', 'pending', 'pending'))).toBe(Math.round(1000 * total * 100) / 100);
  });
  it('a dead ladder shows its rungs multiplied', () => {
    const ladder = { goalRungs: 3, goalAmount: null, taken: false };
    const bets = [bet({ rolloverId: 'l', ladder, odds: 1.5, result: 'won', createdAt: at(1) }), bet({ rolloverId: 'l', ladder, odds: 1.6, result: 'lost', createdAt: at(2) })];
    expect(chainTotalOdds(bets)).toBeCloseTo(2.4, 6);
    expect(rowCard({ kind: 'rollover', rolloverId: 'l', bets }).odds).toBe('2.40');
  });
  it('money is unchanged: the lost chain still loses its first stake', () => {
    expect(chainSummary(chain('won', 'lost', 'lost')).profit).toBe(-1000);
  });
});
