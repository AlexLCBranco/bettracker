// BT-145: the day's answer says which piece is on which game, how each came out, and which wins are banked.
import { describe, expect, it } from 'vitest';
import { dayCards } from '@/lib/dayCards';
import type { Bet } from '@/lib/types';
import { bet, dutchBets, leg } from './helpers';

const later = '2026-11-20T13:00:00.000Z';
const on = (game: string) => [leg({ game })];
const cardOf = (bets: Bet[], key?: string) => {
  const { cards } = dayCards('2026-11-20', { bets });
  return key ? cards.find((c) => c.key === key)! : cards[0]!;
};
const blazers = (over: Partial<Bet> = {}) => bet({ rolloverId: 'r', betText: 'Blazers ML', result: 'won', banked: true, odds: 1.5, legs: on('Blazers vs Kings'), ...over });
const coward = (over: Partial<Bet> = {}) => bet({ rolloverId: 'r', betText: 'Coward 4 4q pts', createdAt: later, legs: on('Suns vs Grizzlies'), ...over });

describe('BT-145: the pieces', () => {
  it('a rollover of two pieces on two games gives both, each with its game and result', () => {
    const c = cardOf([blazers(), coward({ result: 'won' })]);
    expect(c).toMatchObject({ kind: 'rollover', title: 'Blazers ML + Coward 4 4q pts', game: 'Blazers @ Kings · Suns @ Grizzlies' });
    expect(c.lines.map((l) => [l.text, l.game, l.result])).toEqual([
      ['Blazers ML', 'Blazers @ Kings', 'won'],
      ['Coward 4 4q pts', 'Suns @ Grizzlies', 'won'],
    ]);
  });

  it("a dutch's splits, a ladder's rungs and a combination's legs too", () => {
    const dutch = dutchBets('d', [{ result: 'won', legs: on('Heat vs Magic') }, { result: 'lost', legs: on('Bulls vs Nets') }]);
    expect(cardOf(dutch).lines.map((l) => [l.game, l.result])).toEqual([['Heat @ Magic', 'won'], ['Bulls @ Nets', 'lost']]);
    const ladder = { goalRungs: 3, goalAmount: null, taken: false };
    const rungs = cardOf([blazers({ ladder, banked: false }), coward({ ladder })]);
    expect(rungs.kind).toBe('ladder');
    expect(rungs.lines.map((l) => [l.game, l.result])).toEqual([['Blazers @ Kings', 'won'], ['Suns @ Grizzlies', 'pending']]);
    const combo = cardOf([bet({ type: 'combination', legs: [leg({ game: 'Heat vs Magic', result: 'won' }), leg({ game: 'Bulls vs Nets' })] })]);
    expect(combo.lines.map((l) => [l.game, l.result])).toEqual([['Heat @ Magic', 'won'], ['Bulls @ Nets', 'pending']]);
  });
});

describe('BT-145: a banked win', () => {
  it('says so, with its pieces; a plain win, a loss and a pending bet do not', () => {
    const one = cardOf([blazers()]);
    expect([one.banked, one.lines.map((l) => l.banked)]).toEqual([true, [true]]);
    const two = cardOf([blazers(), coward({ result: 'won', banked: true })]);
    expect([two.banked, two.lines.map((l) => l.banked)]).toEqual([true, [true, true]]);
    for (const result of ['won', 'lost', 'pending'] as const) expect(cardOf([bet({ result })]).banked).toBe(false);
  });

  it('a shot whose next bet is being played, or that is finished, is not banked; nor is a ladder between two rungs', () => {
    for (const result of ['pending', 'won', 'lost'] as const) {
      const c = cardOf([blazers(), coward({ result })]);
      expect([c.banked, c.lines.some((l) => l.banked)]).toEqual([false, false]);
    }
    expect(cardOf([blazers({ banked: false, ladder: { goalRungs: 3, goalAmount: null, taken: false } })]).banked).toBe(false);
  });

  it('a won dutch with a split banked says so on the dutch and on that split; without, neither', () => {
    const dutch = (banked: boolean) => dutchBets('d', [{ result: 'won', odds: 3, ...(banked ? { banked, rolloverId: 'r' } : {}) }, { result: 'lost' }]);
    const c = cardOf(dutch(true), 'dutch:d');
    expect([c.banked, c.lines.map((l) => l.banked)]).toEqual([true, [true, false]]);
    const plain = cardOf(dutch(false), 'dutch:d');
    expect([plain.banked, plain.lines.map((l) => l.banked)]).toEqual([false, [false, false]]);
  });
});
