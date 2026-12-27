// A ladder that starts on bonus money: a won bonus rung pays its winnings only, as real money, and that is what rides on.
import { describe, expect, it } from 'vitest';
import { bankroll } from '@/lib/bankroll';
import { rowCard } from '@/lib/cards';
import { ladderItems, ladderLine, ladderRecord } from '@/lib/ladderLog';
import { planFromLadder, DEFAULT_PLAN } from '@/lib/ladderSim';
import { formatMoney } from '@/lib/money';
import { chainAsBet, chainSummary, chainTotalOdds, chainWouldPay, goalText, ladderProgress, ladderStrip } from '@/lib/rollover';
import { byMoney } from '@/lib/scope';
import { countRows } from '@/lib/dutch';
import { ridingAmount, summarize } from '@/lib/stats';
import type { Bet, Ladder } from '@/lib/types';
import { bet } from './helpers';

const L = (over: Partial<Ladder> = {}): Ladder => ({ goalRungs: null, goalAmount: null, taken: false, ...over });
const chain = (...rungs: Partial<Bet>[]) => rungs.map((r, i) => bet({ rolloverId: 'b1', ladder: L(), createdAt: `2026-12-19T12:00:0${i}Z`, ...r }));
const first: Partial<Bet> = { money: 'bonus', stake: 100, odds: 3, result: 'won' };

describe('a ladder started on bonus money', () => {
  it('won: only the winnings ride, as real money', () => {
    const c = chain(first);
    expect(chainSummary(c)).toMatchObject({ outcome: 'open', banked: 200, bankedMoney: 'real', odds: 3 });
    expect(ladderStrip(c, formatMoney)).toBe('B$ 100,00 → R$ 200,00 → next rung: R$ 200,00');
    expect(ridingAmount(c)).toBe(200);
  });
  it('taken after a real rung: the profit is all of what was taken', () => {
    const c = chain(first, { money: 'real', stake: 200, odds: 2, result: 'won', ladder: L({ taken: true }) });
    expect(chainSummary(c)).toMatchObject({ outcome: 'won', profit: 400, odds: 5 });
    expect(chainAsBet(c)).toMatchObject({ money: 'bonus', stake: 100, result: 'won' });
    expect(summarize(c)).toMatchObject({ netProfit: 400, totalWagered: 0, bonusSpent: 100, bonusWon: 400 });
    expect(ladderRecord(ladderItems(c, 'real'))).toMatchObject({ won: 1, netProfit: 400 });
    expect(ladderLine(chainSummary(c), ladderProgress(c), formatMoney)).toBe('2 rungs climbed · B$ 100,00 in, R$ 400,00 out');
  });
  it('lost, on either rung: a lost ladder that cost no real money', () => {
    for (const c of [chain({ ...first, result: 'lost' }), chain(first, { money: 'real', stake: 200, odds: 2, result: 'lost' })]) {
      expect(chainSummary(c)).toMatchObject({ outcome: 'lost' });
      expect(countRows(c).losses).toBe(1);
      expect(summarize(c)).toMatchObject({ losses: 0, bonusSpent: 100 });
      expect(Math.abs(summarize(c).netProfit)).toBe(0);
    }
    const c = chain(first, { money: 'real', stake: 200, odds: 2, result: 'lost' });
    expect(chainTotalOdds(c)).toBe(5);
    expect(chainWouldPay(c)).toBe(400);
    expect(rowCard({ kind: 'rollover', rolloverId: 'b1', bets: c }).oddsTitle).toBe('would have paid R$ 400,00');
  });
  it('void: the bonus came back and rides as bonus; taken then, it was never spent', () => {
    const c = chain({ ...first, result: 'void' });
    expect(chainSummary(c)).toMatchObject({ outcome: 'open', banked: 100, bankedMoney: 'bonus', odds: 1 });
    const two = chain({ ...first, result: 'void' }, { ...first, result: 'void', ladder: L({ taken: true }) });
    expect(chainSummary(two)).toMatchObject({ outcome: 'even', profit: 0 });
    expect(chainAsBet(two).result).toBe('void');
  });
  it('a cash-out pays what it made over the stake', () => {
    expect(chainSummary(chain({ ...first, result: 'cash-out', cashout: 150 }))).toMatchObject({ outcome: 'won', cashed: true, profit: 50, bankedMoney: 'real', odds: 1.5 });
  });
  it('a goal amount is real money: a bonus stake riding has not reached it', () => {
    const p = ladderProgress(chain({ ...first, result: 'pending', ladder: L({ goalAmount: 80 }) }));
    expect(p.reached).toBe(false);
    expect(goalText(p, formatMoney)).toBe('B$ 100,00 of R$ 80,00');
  });
  it('the Bonus filter keeps the ladder whole', () => {
    const c = chain(first, { money: 'real', stake: 200, odds: 2, result: 'pending' });
    expect(byMoney([...c, bet()], 'bonus')).toEqual(c);
  });
  it('the sim carries the same amounts', () => {
    expect(planFromLadder(chain(first), DEFAULT_PLAN).locked[0]!.odds).toBe(2);
  });
  it('the bankroll: the bonus is spent once, the real balance gets what was taken', () => {
    const entry = (money: 'real' | 'bonus') => ({ id: money, money, direction: 'in' as const, amount: 500, book: 'Bet365', date: '2026-01-01', expiry: null, note: '', createdAt: '', updatedAt: '' });
    const b = bankroll([entry('real'), entry('bonus')] as never, chain(first, { money: 'real', stake: 200, odds: 2, result: 'won', ladder: L({ taken: true }) }), '2026-12-19');
    expect([b.real.total, b.bonus.total]).toEqual([900, 400]);
  });
});
