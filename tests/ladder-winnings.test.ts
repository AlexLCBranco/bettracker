// BT-250: a ladder started with only what a won bet won: the bet stays a plain win, and its winnings are moved, never counted twice.
import { describe, expect, it } from 'vitest';
import { bankroll } from '@/lib/bankroll';
import { readSource, winKey } from '@/lib/betSource';
import { countBets } from '@/lib/dutch';
import { startLine, startedFrom } from '@/lib/ladderFrom';
import { inLadders, ladderItems } from '@/lib/ladderLog';
import { betWinnings, withLadderWins } from '@/lib/ladderMoney';
import { pickWins } from '@/lib/ladderReady';
import type { LadderSeed } from '@/lib/ladderSeed';
import { winInfo, winName } from '@/lib/ladderStart';
import { ownProfit } from '@/lib/money';
import { canBank, canStartLadder } from '@/lib/rollover';
import { summarize } from '@/lib/stats';
import type { Bet } from '@/lib/types';
import { bet } from './helpers';

const L = { goalRungs: null, goalAmount: null, taken: false };
const won = (over: Partial<Bet> = {}) => bet({ id: 'w', betText: 'Jokic 10+ ast', stake: 1000, odds: 2.02, result: 'won', ...over });
const source = { kind: 'bet-win', of: 'bet', id: 'w' } as const;
const seed = (over: Partial<LadderSeed> = {}): LadderSeed => ({ id: 'lad', amount: 1020, money: 'real', book: 'Bet365', source, goalRungs: null, goalAmount: null, createdAt: '2026-11-21T10:00:00.000Z', ...over });
const rung = (over: Partial<Bet> = {}) => bet({ id: 'r1', rolloverId: 'lad', ladder: L, source, stake: 1020, odds: 2, createdAt: '2026-11-21T12:00:00.000Z', ...over });
const net = (bets: Bet[], seeds: LadderSeed[] = []) => summarize(withLadderWins(bets, seeds)).netProfit;

describe('the winnings of a won bet', () => {
  it('with the tick: the profit; without it: all it paid', () => {
    expect(betWinnings(won())).toMatchObject({ amount: 1020, kept: 1000, money: 'real', book: 'Bet365' });
    expect(pickWins([], [won()])[0]!.amount).toBe(2020);
    expect(betWinnings(won({ result: 'cash-out', cashout: 1300 }))).toMatchObject({ amount: 300, kept: 1000 });
  });
  it('none on bonus money (its winnings are all that rides), nor for a bet that won nothing', () => {
    for (const over of [{ money: 'bonus' }, { result: 'lost' }, { result: 'pending' }, { result: 'cash-out', cashout: 900 }] as Partial<Bet>[]) expect(betWinnings(won(over))).toBeNull();
  });
});

describe('the bet stays a plain win and the money is in one place', () => {
  it("waiting for its first bet: the bet's own counts and line are what they were", () => {
    const [b] = withLadderWins([won()], [seed()]);
    expect(b).toMatchObject({ rolloverId: null, ladder: null, toLadder: { amount: 1020, ladder: 'lad' } });
    expect(countBets([b!])).toEqual(countBets([won()]));
    expect(countBets([b!])).toMatchObject({ count: 1, wins: 1, losses: 0 });
    expect(ownProfit(b!)).toBe(1020);
    expect(inLadders([b!], [seed()], 'real').amounts).toEqual([{ money: 'real', amount: 1020 }]);
    // it is out of the net while it is in the ladder, as a double dutch's extra is
    expect([net([won()]), net([won()], [seed()])]).toEqual([1020, 0]);
  });
  it('bet + ladder is always what the bets made', () => {
    for (const r of [rung({ result: 'lost' }), rung({ result: 'won', ladder: { ...L, taken: true } })]) {
      // the seed stays saved once the ladder has its bet: it is not taken twice
      expect(net([won(), r], [seed()])).toBe(ownProfit(won()) + ownProfit(r));
    }
    expect(net([won(), rung()], [seed()])).toBe(0);
    // more than it won: the rest is his own; less: the rest stays won
    expect(net([won(), rung({ stake: 1500, result: 'lost' })])).toBe(-480);
    expect(net([won(), rung({ stake: 500, result: 'lost' })])).toBe(520);
    expect(withLadderWins([won(), rung({ stake: 1500 })])[1]!.fromWin).toBe(1020);
  });
  it('the ladder deleted, or the win gone: nothing is moved', () => {
    expect(withLadderWins([won()])[0]).not.toHaveProperty('toLadder');
    expect(net([won({ result: 'lost' }), rung({ result: 'lost' })])).toBe(-2020);
  });
  it('the bankroll has it out once', () => {
    const entry = { id: 'e', money: 'real', direction: 'in', amount: 5000, book: 'Bet365', date: '2026-11-01', note: '', expiry: null, createdAt: 'x', updatedAt: 'x' } as const;
    const total = (bets: Bet[], seeds: LadderSeed[]) => bankroll([entry], withLadderWins(bets, seeds), '2026-11-22', [], seeds).real.total;
    expect(total([won()], [])).toBe(6020);
    expect(total([won()], [seed()])).toBe(5000);
    expect(total([won(), rung()], [])).toBe(5000);
  });
  it('it starts no second ladder and is not banked', () => {
    const [b] = withLadderWins([won()], [seed()]);
    expect([canStartLadder(b!), canBank(b!), pickWins([], [b!]).length]).toEqual([false, false, 0]);
    expect([canStartLadder(won()), canBank(won())]).toEqual([true, true]);
  });
});

describe('what the ladder says of it', () => {
  const o = { bets: [won()], batches: [], notes: {} };
  it('is saved, named and linked', () => {
    expect(readSource(JSON.stringify(source))).toEqual(source);
    expect(winKey(source)).toBe('bet-win:w');
    expect(winName(source, o)).toBe('Jokic 10+ ast');
    expect(winInfo(source, o)).toMatchObject({ name: 'Jokic 10+ ast', what: 'bet', paid: 1020 });
    expect(startedFrom([rung()], o)).toMatchObject({ name: 'Jokic 10+ ast', how: 'won', path: '/?sel=bet%3Aw', warning: null });
    expect(startLine([rung()], o)?.text).toBe('Won bet: Jokic 10+ ast');
    expect(ladderItems([won(), rung()])[0]!.from).toBe('bet');
  });
});
