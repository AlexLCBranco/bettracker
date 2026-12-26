// BT-237: a no brainer as the next bet of a rollover: one banked win never feeds both copies.
import { describe, expect, it } from 'vitest';
import { asSolo, onShot, secondShots } from '@/lib/secondCopy';
import { bankedItems, chainsOf } from '@/lib/rollover';
import type { Bet, BetInput } from '@/lib/types';
import { bet } from './helpers';

const won = (id: string, over: Partial<Bet> = {}) => bet({ id, betText: id, stake: 1000, odds: 1.62, result: 'won', rolloverId: `ro-${id}`, banked: true, ...over });
const input = (rolloverId: string, over: Partial<Bet> = {}): BetInput => {
  const { id: _i, createdAt: _c, updatedAt: _u, ...b } = bet({ betText: 'Grizzlies ML', stake: 1620, odds: 1.27, noBrainer: true, rolloverId, ...over });
  void [_i, _c, _u];
  return b;
};
const saved = (b: BetInput, id: string): Bet => ({ ...bet({}), ...b, id }) as Bet;

describe('the other copy', () => {
  const shai = won('shai');
  const jokic = won('jokic', { stake: 500, odds: 1.4 });
  const first = input('ro-shai');
  const ask = { input: first };

  it('is never offered the banked win the first copy took, saved yet or not', () => {
    expect(secondShots([shai, jokic], ask).map((c) => c.item.rolloverId)).toEqual(['ro-jokic']);
    expect(secondShots([shai, jokic, saved(first, 'g1')], ask).map((c) => c.item.rolloverId)).toEqual(['ro-jokic']);
    const own = secondShots([shai, jokic], { input: input('ro-other') }).find((c) => c.item.rolloverId === 'ro-shai')!;
    expect(() => onShot(ask, own)).toThrow();
  });

  it('on another shot: all of what that one banked; each win is the first leg of one rollover', () => {
    const second = onShot(ask, secondShots([shai, jokic], ask)[0]!);
    expect(second).toMatchObject({ rolloverId: 'ro-jokic', stake: 700, odds: 1.27, betText: 'Grizzlies ML', noBrainer: true, banked: false, bankOnWin: false });
    const all = [shai, jokic, saved(first, 'g1'), saved(second, 'g2')];
    expect([...chainsOf(all).values()].map((c) => c.map((b) => b.id).sort())).toEqual([['g1', 'shai'], ['g2', 'jokic']]);
    expect(bankedItems(all)).toEqual([]);
  });

  it('as a solo: in no rollover, its own stake, banked if it wins only under 1.80', () => {
    expect(asSolo(ask, 100, 'real')).toMatchObject({ rolloverId: null, stake: 100, money: 'real', bankOnWin: true, banked: false });
    expect(asSolo({ input: input('ro-shai', { odds: 1.8 }) }, 100, 'real').bankOnWin).toBe(false);
  });

  it('a cash-out follows the stake', () => {
    expect(asSolo({ input: input('ro-shai', { result: 'cash-out', cashout: 810 }) }, 100, 'real').cashout).toBe(50);
  });
});
