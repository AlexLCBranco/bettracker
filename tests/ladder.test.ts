// BT-35: ladders on the rollover chain: outcomes per rung, goal progress, take, counts, the Analytics group; shots unchanged.
import { describe, expect, it } from 'vitest';
import { breakdown } from '@/lib/analytics';
import { bankroll, type MoneyEntry } from '@/lib/bankroll';
import { countBets, countRows } from '@/lib/dutch';
import { formatMoney } from '@/lib/money';
import { parseQuickAdd } from '@/lib/quickadd';
import { canBank, canStartLadder, chainSummary, collapseRollovers, goalText, isLadder, ladderOf, ladderProgress, ladderReport, ladderStrip, needsText } from '@/lib/rollover';
import { summarize } from '@/lib/stats';
import type { Bet, Ladder } from '@/lib/types';
import { validateBet } from '@/lib/validate';
import { bet } from './helpers';

const L = (over: Partial<Ladder> = {}): Ladder => ({ goalRungs: null, goalAmount: null, taken: false, ...over });
let n = 0;
/** Rungs of one ladder, each staking the previous payout. */
function ladder(id: string, rungs: Partial<Bet>[], lad: Partial<Ladder> = {}): Bet[] {
  return rungs.map((over, i) => bet({ rolloverId: id, ladder: L(lad), createdAt: `2026-11-20T12:00:0${i}.${++n}Z`, betText: `rung ${i + 1}`, ...over }));
}
const fmt = (x: number) => formatMoney(x, 'real');

describe('ladder outcomes', () => {
  it('100 → 200 → 400: open after each win, the whole payout banked for the next rung', () => {
    const b = ladder('l1', [
      { stake: 100, odds: 2, result: 'won' },
      { stake: 200, odds: 2, result: 'won' },
    ]);
    expect(chainSummary(b)).toMatchObject({ outcome: 'open', banked: 400, stake: 100, odds: 4 });
    expect(ladderStrip(b, fmt)).toBe('R$ 100,00 → R$ 200,00 → R$ 400,00 → next rung: R$ 400,00');
  });
  it('a pending rung: pending, strip shows "next: 800 @ 2.00"', () => {
    const b = ladder('l1', [
      { stake: 100, odds: 2, result: 'won' },
      { stake: 200, odds: 2, result: 'won' },
      { stake: 400, odds: 2, result: 'pending' },
    ]);
    expect(chainSummary(b).outcome).toBe('pending');
    expect(ladderStrip(b, fmt)).toBe('R$ 100,00 → R$ 200,00 → R$ 400,00 → next: R$ 800,00 @ 2.00');
  });
  it('a lost rung ends it: the loss is the first stake only', () => {
    const b = ladder('l1', [
      { stake: 100, odds: 2, result: 'won' },
      { stake: 200, odds: 2, result: 'lost' },
    ]);
    expect(chainSummary(b)).toMatchObject({ outcome: 'lost', profit: -100 });
  });
  it('take: closed as won at that amount', () => {
    const b = ladder('l1', [
      { stake: 100, odds: 2, result: 'won' },
      { stake: 200, odds: 2, result: 'won', ladder: L({ taken: true }) },
    ]);
    expect(chainSummary(b)).toMatchObject({ outcome: 'won', profit: 300 });
  });
  it('a void rung keeps it alive with what it returned, a cash-out only with a rung after it (BT-228: else it ends it)', () => {
    const v = ladder('l1', [
      { stake: 100, odds: 2, result: 'won' },
      { stake: 200, odds: 3, result: 'void' },
    ]);
    expect(chainSummary(v)).toMatchObject({ outcome: 'open', banked: 200 });
    const c = ladder('l2', [
      { stake: 100, odds: 2, result: 'won' },
      { stake: 200, odds: 3, result: 'cash-out', cashout: 350 },
    ]);
    expect(chainSummary(c)).toMatchObject({ outcome: 'won', profit: 250, cashed: true, banked: 0 });
    expect(chainSummary(c).odds).toBeCloseTo(3.5);
    const after = [...c, bet({ rolloverId: 'l2', ladder: L(), stake: 350, odds: 2, result: 'won', createdAt: '2026-11-20T12:00:09Z' })];
    expect(chainSummary(after)).toMatchObject({ outcome: 'open', banked: 700, cashed: false });
  });
  it('BT-228: a cash-out ends it for every count too; a bet cashed out before the ladder was started on it does not', () => {
    const c = ladder('l1', [{ stake: 100, odds: 2, result: 'won' }, { stake: 200, odds: 2, result: 'cash-out', cashout: 150 }]);
    expect(countRows(c)).toMatchObject({ count: 1, pending: 0, wins: 1 });
    expect(summarize(c)).toMatchObject({ netProfit: 50, pendingAmount: 0 });
    // counted once more as one bet, it is still over
    expect(collapseRollovers(collapseRollovers(c))).toEqual(collapseRollovers(c));
    expect(breakdown(c, 'type')[0]).toMatchObject({ pending: 0, profit: 50 });
    const own = bet({ id: 'own', rolloverId: 'l2', stake: 100, odds: 3, result: 'cash-out', cashout: 160, ladder: L({ from: ['own'] }) });
    expect(chainSummary([own])).toMatchObject({ outcome: 'open', banked: 160, cashed: false });
    expect(chainSummary([{ ...own, ladder: L() }])).toMatchObject({ outcome: 'won', profit: 60, cashed: true });
  });
  it('taken at a void-only ladder is even', () => {
    const b = ladder('l1', [{ stake: 100, odds: 2, result: 'void', ladder: L({ taken: true }) }]);
    expect(chainSummary(b)).toMatchObject({ outcome: 'even', profit: 0 });
  });
});

describe('goal progress', () => {
  it('rungs: "rung 3 of 5"; reached once enough rungs climbed', () => {
    const b = ladder('l1', [
      { stake: 100, odds: 2, result: 'won' },
      { stake: 200, odds: 2, result: 'won' },
      { stake: 400, odds: 2, result: 'pending' },
    ], { goalRungs: 5 });
    const p = ladderProgress(b);
    expect(goalText(p, fmt)).toBe('rung 3 of 5');
    expect(p).toMatchObject({ climbed: 2, reached: false, amount: 400 });
    expect(ladderProgress(ladder('l2', [{ result: 'won' }, { result: 'won' }], { goalRungs: 2 })).reached).toBe(true);
  });
  it('amount: "R$ 400,00 of R$ 1.600,00"', () => {
    const b = ladder('l1', [
      { stake: 100, odds: 2, result: 'won' },
      { stake: 200, odds: 2, result: 'won' },
    ], { goalAmount: 1600 });
    expect(goalText(ladderProgress(b), fmt)).toBe('R$ 400,00 of R$ 1.600,00');
  });
  it('no goal: "rung 3" (open: the next rung to place)', () => {
    const b = ladder('l1', [{ stake: 100, odds: 2, result: 'won' }, { stake: 200, odds: 2, result: 'won' }]);
    expect(goalText(ladderProgress(b), fmt)).toBe('rung 3');
  });
});

describe('counting and Analytics', () => {
  const won = ladder('a', [{ stake: 100, odds: 2, result: 'won' }, { stake: 200, odds: 2, result: 'won', ladder: L({ taken: true, goalRungs: 2 }) }], { goalRungs: 2 });
  const lost = ladder('b', [{ stake: 50, odds: 2, result: 'won' }, { stake: 100, odds: 2, result: 'lost' }]);
  const open = ladder('c', [{ stake: 10, odds: 3, result: 'won' }]);
  const all = [...won, ...lost, ...open, bet({ stake: 20, result: 'won' })];
  it('one row each, in no record (BT-251): won when closed above the first stake, lost when a rung loses, pending while open', () => {
    expect(countRows(all)).toMatchObject({ count: 4, pending: 1, wins: 2, losses: 1 });
    // open is open, whatever it is
    expect(countBets(all)).toMatchObject({ count: 1, pending: 1, wins: 1, losses: 0 });
    expect(summarize(all)).toMatchObject({ totalWagered: 180, netProfit: 300 - 50 + 20, pendingAmount: 30 });
  });
  // the breakdown tables read the collapsed chain, which kept only the first rung's mark: "open", so pending
  it('a taken ladder of two or more rungs is a win in its own row of the Type breakdown only, with the same money in all of them', () => {
    for (const d of ['type', 'book', 'market'] as const) {
      const [row] = breakdown(won, d);
      const own = d === 'type';
      expect(row).toMatchObject({ bets: own ? 1 : 0, pending: 0, wins: own ? 1 : 0, losses: 0, winRate: own ? 1 : null, wagered: 100, settledStake: 100, profit: 300 });
      if (own) expect(row!.needs).toBeCloseTo(1 / 4);
      else expect(row!.needs).toBeNull();
    }
    const even = ladder('v', [{ stake: 100, odds: 2, result: 'void' }, { stake: 100, odds: 2, result: 'void', ladder: L({ taken: true }) }]);
    expect(breakdown(even, 'type')[0]).toMatchObject({ bets: 1, pending: 0, wins: 0, losses: 0, wagered: 100, profit: 0 });
    expect(breakdown(open, 'type')[0]).toMatchObject({ pending: 1, wins: 0, wagered: 10, profit: 0 });
    // the same counts as the headline, and the money everywhere is what it was
    const c = countBets(all);
    expect(breakdown(all, 'book')[0]).toMatchObject({ pending: c.pending, wins: c.wins, losses: c.losses, profit: 270, wagered: 180 });
    expect(summarize(all)).toMatchObject({ totalWagered: 180, settledStake: 170, netProfit: 270, pendingAmount: 30 });
    const start: MoneyEntry = { id: 'm', money: 'real', direction: 'in', amount: 1000, book: 'Bet365', date: '2026-11-01', expiry: null, note: '', createdAt: '', updatedAt: '' };
    expect(bankroll([start], all, '2026-12-19').real).toMatchObject({ total: 1000 + 270 - 10, pending: 10 });
    // collapsing twice changes nothing
    expect(collapseRollovers(collapseRollovers(won))).toEqual(collapseRollovers(won));
  });
  it('the Ladder group: started, average rungs, best, goals reached, net profit', () => {
    const r = ladderReport(all);
    expect(r).toMatchObject({ started: 3, withGoal: 1, reachedGoal: 1, netProfit: 250, best: { rolloverId: 'a', profit: 300, rungs: 2 } });
    expect(r.avgRungs).toBeCloseTo((2 + 1 + 1) / 3);
    expect(ladderReport([]).avgRungs).toBeNull();
    expect(breakdown(all, 'type').map((x) => x.label)).toContain('Ladder');
  });
});

describe('shots unaffected', () => {
  it('a shot chain still needs Bank and shows its target', () => {
    const shot = [bet({ rolloverId: 's', stake: 100, odds: 1.6, result: 'won', banked: true })];
    expect(isLadder(shot)).toBe(false);
    expect(chainSummary(shot)).toMatchObject({ outcome: 'open', banked: 160 });
    expect(needsText(chainSummary(shot))).toMatch(/^needs /);
    const notBanked = [bet({ rolloverId: 's', stake: 100, odds: 1.6, result: 'won' }), bet({ rolloverId: 's', stake: 160, odds: 1.2, result: 'won', createdAt: '2026-11-21T00:00:00Z' })];
    expect(chainSummary(notBanked).outcome).toBe('won');
  });
  it('rungs are never banked; a bet won or cashed out in profit can start a ladder, in any money (not in a dutch or chain)', () => {
    const r = ladder('x', [{ result: 'won' }]);
    expect(canBank(r[0]!, r)).toBe(false);
    expect(canStartLadder(bet({ result: 'won' }))).toBe(true);
    expect(canStartLadder(bet({ result: 'won', money: 'bonus' }))).toBe(true);
    expect(canStartLadder(bet({ result: 'cash-out', cashout: 150 }))).toBe(true);
    expect(canStartLadder(bet({ result: 'cash-out', cashout: 90 }))).toBe(false);
    expect(canStartLadder(bet({ result: 'pending' }))).toBe(false);
    expect(canStartLadder(bet({ result: 'won', dutchId: 'd' }))).toBe(false);
  });
  it('ladderOf reads the goal and taken from the rungs', () => {
    expect(ladderOf(ladder('x', [{}, { ladder: L({ taken: true }) }], { goalAmount: 500 }))).toEqual({ goalRungs: null, goalAmount: 500, taken: true });
  });
});

describe('input', () => {
  it('validation: a ladder needs its chain id; goals checked', () => {
    const base = { stake: 10, odds: 2, result: 'pending', placedDate: '2026-11-20' };
    expect(validateBet({ ...base, ladder: L() }).ok).toBe(false);
    expect(validateBet({ ...base, rolloverId: 'ro-1', ladder: L({ goalRungs: 5 }) })).toMatchObject({ ok: true, value: { ladder: { goalRungs: 5, goalAmount: null, taken: false } } });
    expect(validateBet({ ...base, rolloverId: 'ro-1', ladder: L({ goalRungs: 0 }) }).ok).toBe(false);
    expect(validateBet({ ...base, rolloverId: 'ro-1', ladder: L({ goalAmount: -1 }) }).ok).toBe(false);
    expect(validateBet(base)).toMatchObject({ ok: true, value: { ladder: null } });
  });
  it('quick-add: "ladder", "ladder:5" (rungs), "ladder:R$1600" (amount)', () => {
    expect(parseQuickAdd('100 @2 lakers ml ladder')).toMatchObject({ ok: true, betText: 'lakers ml', ladder: { goalRungs: null, goalAmount: null } });
    expect(parseQuickAdd('100 @2 ladder:1600 lakers ml')).toMatchObject({ ok: true, betText: 'lakers ml', ladder: { goalRungs: null, goalAmount: 1600 } });
    expect(parseQuickAdd('100 @2 lakers ml ladder:R$1600')).toMatchObject({ ladder: { goalRungs: null, goalAmount: 1600 } });
    expect(parseQuickAdd('100 @2 ladderman props')).not.toHaveProperty('ladder');
  });
});
