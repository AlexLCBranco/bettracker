// BT-365: a rollover with a cash-out in it shows the odds it paid (what came back over what went in), not its legs' multiplied.
import { describe, expect, it } from 'vitest';
import { breakdown } from '@/lib/analytics';
import { rowCard } from '@/lib/cards';
import { chainAsBet, chainSummary, chainTotalOdds, chainWouldPay } from '@/lib/rollover';
import type { Bet } from '@/lib/types';
import { bet } from './helpers';

const at = (n: number) => `2026-12-31T12:00:0${n}.000Z`;
const shot = (first: Partial<Bet>, next: Partial<Bet>, over: Partial<Bet> = {}) => [
  bet({ rolloverId: 'r', stake: 1000, unitSize: 1000, money: 'hypothetical', createdAt: at(1), banked: true, ...first, ...over }),
  bet({ rolloverId: 'r', stake: 1150, unitSize: 1000, money: 'hypothetical', createdAt: at(2), betText: 'Spurs Live ML', odds: 1.62, ...next, ...over }),
];
const cashed = (odds: number) => ({ betText: 'Maxey 4q pts', odds, result: 'cash-out' as const, cashout: 1150 });
const card = (bets: Bet[], unitsView = true) => rowCard({ kind: 'rollover', rolloverId: 'r', bets }, { unitsView });

describe('a rollover’s odds after a cash-out', () => {
  it('the owner’s two: 1.86 on both, not 2.59 and 3.05; the legs keep theirs', () => {
    for (const [odds, was] of [[1.6, 2.59], [1.88, 3.05]] as const) {
      const bets = shot(cashed(odds), { result: 'won' });
      expect(odds * 1.62).toBeCloseTo(was, 1);
      expect(chainTotalOdds(bets)).toBeCloseTo(1.863, 6);
      const c = card(bets);
      expect([c.odds, c.lines.map((l) => l.odds), c.oddsTitle]).toEqual(['1.86', [odds.toFixed(2), '1.62'], `${odds.toFixed(2)} cashed out at 1,15u × 1.62`]);
      expect(chainSummary(bets).profit).toBe(863);
    }
  });
  it('Analytics has it at the same odds', () => {
    const bets = shot(cashed(1.88), { result: 'won' });
    expect(chainAsBet(bets).odds).toBeCloseTo(1.863, 6);
    expect(breakdown(bets, 'odds').filter((r) => r.bets).map((r) => r.label)).toEqual(['Shot 1.80+', '1.80–1.99']);
  });
  it('the next bet played with another stake: still what came back over what went in', () => {
    const bets = shot(cashed(1.6), { result: 'won', stake: 1100 });
    expect(chainTotalOdds(bets)).toBeCloseTo((1100 * 1.62) / 1000, 6);
    expect(chainAsBet(bets)).toMatchObject({ result: 'cash-out', cashout: 1782 });
    expect(chainAsBet(bets).odds).toBeCloseTo(1.782, 6);
  });
  it('not over yet, or lost: what it was going for from the cash-out on', () => {
    expect(chainTotalOdds(shot(cashed(1.6), {}))).toBeCloseTo(1.863, 6);
    const lost = shot(cashed(1.6), { result: 'lost' });
    expect(chainTotalOdds(lost)).toBeCloseTo(1.863, 6);
    expect(chainWouldPay(lost)).toBe(1863);
    expect(card(lost).oddsTitle!.replace(/\s/g, ' ')).toBe('1.60 cashed out at 1,15u × 1.62 · would have paid H$ 1.863,00');
  });
  it('the last leg cashed out: what it paid, and nothing of what it would have', () => {
    const c = card(shot({ result: 'won', odds: 1.15 }, { result: 'cash-out', cashout: 800 }));
    expect([c.odds, c.oddsTitle]).toEqual(['0.80', '1.15 × 1.62 cashed out at 0,8u']);
  });
  it('without a cash-out, with one leg, and on a ladder: as before', () => {
    const won = shot({ odds: 1.6, result: 'won' }, { result: 'won', stake: 1600 });
    expect(chainTotalOdds(won)).toBe(1.6 * 1.62);
    expect(card(won).oddsTitle).toBeUndefined();
    expect(chainTotalOdds(won.slice(0, 1).map((b) => ({ ...b, ...cashed(1.6) })))).toBe(1.6);
    const ladder = { goalRungs: null, goalAmount: null, taken: false };
    expect(chainTotalOdds(shot(cashed(1.6), { result: 'won' }, { ladder }))).toBeCloseTo(1.6 * 1.62, 6);
  });
});
