// BT-260: one closing bet on several banked shots: a bet of its own on each, with that shot's own banked money.
import { describe, expect, it } from 'vitest';
import { bankChoices } from '@/lib/bankInto';
import { countBets } from '@/lib/dutch';
import { bookOf, onEachShot } from '@/lib/manyShots';
import { bankedItems, chainSummary, chainsOf } from '@/lib/rollover';
import type { Bet, BetInput } from '@/lib/types';
import { bet } from './helpers';

const won = (id: string, over: Partial<Bet> = {}) => bet({ id, betText: id, stake: 100, odds: 1.5, result: 'won', rolloverId: `ro-${id}`, banked: true, book: 'Betano', ...over });
const { id: _i, createdAt: _c, updatedAt: _u, ...rest } = bet({ betText: 'Grizzlies ML', stake: 150, odds: 1.25, noBrainer: true, book: 'Betano' });
void [_i, _c, _u];
const closer: BetInput = rest;
const shots = [won('a'), won('b', { stake: 50, odds: 1.3, money: 'hypothetical', book: 'Bet365' }), won('c', { stake: 200, odds: 1.4 })];
const adds = shots.map((b) => ({ rolloverId: b.rolloverId!, stake: chainSummary([b]).banked, money: b.money, book: b.book }));
const saved = (made: BetInput[]) => made.map((m, i) => ({ ...bet({}), ...m, id: `n${i}`, createdAt: '2027-01-01T00:00:00Z' }) as Bet);

describe('onEachShot', () => {
  it('three banked shots and one bet: three bets, each with its own stake, money and total odds', () => {
    const made = onEachShot(closer, adds, 'Betano');
    expect(made.map((b) => [b.rolloverId, b.stake, b.money, b.odds, b.betText])).toEqual([
      ['ro-a', 150, 'real', 1.25, 'Grizzlies ML'],
      ['ro-b', 65, 'hypothetical', 1.25, 'Grizzlies ML'],
      ['ro-c', 280, 'real', 1.25, 'Grizzlies ML'],
    ]);
    const all = [...shots, ...saved(made)];
    const odds = [...chainsOf(all).values()].map((c) => chainSummary(c).odds).sort();
    [1.625, 1.75, 1.875].forEach((o, i) => expect(odds[i]).toBeCloseTo(o, 6));
    // what the list promised before the save
    expect(bankChoices(shots, 1.25).map((c) => c.result.odds).sort()).toEqual(odds);
    expect(bankedItems(all)).toEqual([]);
  });

  it('ties none of them, and each counts by itself', () => {
    const made = onEachShot({ ...closer, pair: { id: 'p', n: 1 } }, adds, 'Betano');
    expect(made.every((b) => !b.pair && !b.banked && !b.ladder)).toBe(true);
    expect(countBets([...shots, ...saved(made)]).pending).toBe(3);
    expect(made[0]!.legs).not.toBe(made[1]!.legs);
  });

  it('keeps each shot at its own book until another is typed', () => {
    expect(onEachShot(closer, adds, 'Betano').map((b) => b.book)).toEqual(['Betano', 'Bet365', 'Betano']);
    expect(onEachShot({ ...closer, book: 'Superbet' }, adds, 'Betano').map((b) => b.book)).toEqual(['Superbet', 'Superbet', 'Superbet']);
    expect(bookOf({ book: '' }, 'Betano', 'Betano')).toBe('Betano');
  });

  it('a cash-out follows each stake; the same shot twice is refused', () => {
    expect(onEachShot({ ...closer, result: 'cash-out', cashout: 165 }, adds, 'Betano').map((b) => b.cashout)).toEqual([165, 71.5, 308]);
    expect(() => onEachShot(closer, [adds[0]!, adds[0]!], '')).toThrow();
  });
});
