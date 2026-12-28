import { describe, expect, it } from 'vitest';
import { barText, dutchBar, goalBars, goalBarText, rungBar } from '@/lib/ladderBars';
import type { Bet, Ladder, Result } from '@/lib/types';
import { bet, leg } from './helpers';

const chain = (goal: Partial<Ladder>, ...rungs: Partial<Bet>[]) =>
  rungs.map((r, i) => bet({ rolloverId: 'l', ladder: { goalRungs: null, goalAmount: null, taken: false, ...goal }, createdAt: `2026-11-20T12:00:00.00${i}Z`, ...r }));
const combo = (results: Result[], over: Partial<Bet> = {}) => bet({ type: 'combination', legs: results.map((result, i) => leg({ selection: `P${i}`, result })), ...over });
const texts = (c: Bet[]) => goalBars(c).map((b) => goalBarText(b, (n) => String(n)));

describe('a rung by its legs', () => {
  it('each leg as it settled; void counts as done', () => {
    expect(rungBar(combo(['won', 'void', 'pending']))).toEqual({ marks: ['won', 'void', 'open'], done: 2 });
    expect(rungBar(combo(['won', 'lost', 'pending'], { result: 'lost' }))).toEqual({ marks: ['won', 'lost', 'open'], done: 2 });
  });
  it('a solo, a combination without legs and a cash-out are one piece', () => {
    expect(rungBar(bet())).toEqual({ marks: ['open'], done: 0 });
    expect(rungBar(combo([], { result: 'won' }))).toEqual({ marks: ['won'], done: 1 });
    expect(rungBar(combo(['won', 'pending'], { result: 'cash-out', cashout: 150 }))).toEqual({ marks: ['won'], done: 1 });
  });
});

describe('BT-270: one leg has no bar', () => {
  it('a plain bet, settled or not, a combination of one, a cash-out and a split of one pick have none; two legs do', () => {
    for (const b of [bet(), bet({ result: 'won' }), combo(['won'], { result: 'won' }), bet({ dutchId: 'd', result: 'lost' }), combo(['won', 'pending'], { result: 'cash-out', cashout: 150 })]) expect(barText(rungBar(b))).toBeNull();
    expect(barText(rungBar(combo(['won', 'pending'])))).toBe('1 of 2 legs done');
    expect(barText(rungBar(combo(['won', 'pending'], { dutchId: 'd' })))).toBe('1 of 2 legs done');
  });
  it('a dutch rung with a single leg next to it is two', () => {
    const single = { sport: 'NBA', game: '', market: '', selection: 'Both', odds: 1.2 };
    const splits = ['A', 'B'].map((selection) => bet({ dutchId: 'd', rolloverId: 'l', type: 'combination', legs: [leg({ selection }), leg(single)] }));
    expect(barText(dutchBar(splits))).toBe('0 of 2 legs done');
  });
});

describe('the ladder toward its goal', () => {
  const won = { stake: 100, odds: 2, result: 'won' as const };
  it('no goal: no bar', () => expect(goalBars(chain({}, won))).toEqual([]));

  it('rungs: the ones climbed, and where the one being played takes it', () => {
    const c = chain({ goalRungs: 4 }, won, { stake: 200, odds: 2 });
    expect(goalBars(c)).toMatchObject([{ done: 0.25, next: 0.5, percent: 25, state: 'playing' }]);
    expect(texts(c)).toEqual(['1 of 4 rungs · 25%']);
  });

  it('an amount: what is secured of it; both goals: two bars', () => {
    const c = chain({ goalRungs: 4, goalAmount: 800 }, won, { stake: 200, odds: 2 });
    expect(goalBars(c)[1]).toMatchObject({ kind: 'amount', done: 0.25, next: 0.5 });
    expect(texts(c)).toEqual(['1 of 4 rungs · 25%', '200 of 800 · 25%']);
  });

  it('reached, ended short, and lost at how far it had come', () => {
    expect(texts(chain({ goalRungs: 1, goalAmount: 150 }, won))).toEqual(['1 of 1 rungs · 100% ✓', '200 of 150 · 100% ✓']);
    expect(texts(chain({ goalRungs: 3, taken: true }, won))).toEqual(['ended at 1 of 3 rungs · 33%']);
    expect(texts(chain({ goalRungs: 4, goalAmount: 800 }, won, { stake: 200, odds: 2, result: 'lost' }))).toEqual(['lost at 1 of 4 rungs · 25%', 'lost at 200 of 800 · 25%']);
  });

  it('never 100% before it is there; a bonus stake riding is not money won', () => {
    expect(goalBars(chain({ goalAmount: 200.5 }, won))[0]).toMatchObject({ percent: 99, state: 'playing' });
    expect(goalBars(chain({ goalAmount: 200 }, { stake: 100, odds: 2, money: 'bonus' }))[0]).toMatchObject({ done: 0, next: 0.5, money: 'real' });
  });
});
