// BT-143: the bets inside a banked shot or ladder, as its card says them.
import { describe, expect, it } from 'vitest';
import { bankedLines } from '@/lib/bankedCard';
import { bankedItems } from '@/lib/rollover';
import type { Bet } from '@/lib/types';
import { bet, dutchBets, leg } from './helpers';

const at = (i: number) => `2026-11-20T13:00:0${i}.000Z`;
const ladder = { goalRungs: null, goalAmount: null, taken: false };

describe('bankedLines', () => {
  it('a rollover of two bets: oldest first, each with its odds, stake, payout, day and label', () => {
    const second = bet({ rolloverId: 'r', betText: 'Jokic 10 ast', stake: 160, odds: 1.2, result: 'won', banked: true, gameDate: '2026-11-22', createdAt: at(2) });
    const first = bet({ rolloverId: 'r', betText: 'Celtics W', stake: 100, odds: 1.6, result: 'won', label: 'lucky', gameDate: '2026-11-21', createdAt: at(1) });
    const lines = bankedLines('r', [second, bet({ result: 'won' }), first]);
    expect(lines.map((l) => [l.pick, l.odds, l.stake, l.paid, l.date, l.label, l.won, l.ended])).toEqual([
      ['Celtics W', 1.6, 100, 160, '2026-11-21', 'lucky', null, null],
      ['Jokic 10 ast', 1.2, 160, 192, '2026-11-22', '', null, null],
    ]);
  });

  it('a combination is its legs, a void one marked', () => {
    const b = bet({ rolloverId: 'r', type: 'combination', betText: 'my combo', result: 'won', banked: true, legs: [leg({ selection: 'Celtics W', result: 'won' }), leg({ selection: 'Jokic 10 ast', result: 'void' })] });
    expect(bankedLines('r', [b])[0]!.pick).toBe('Celtics W + Jokic 10 ast (void)');
  });

  it('a banked dutch split: the dutch by its name, the split that won, and the whole stake', () => {
    const d = dutchBets('d', [
      { betText: 'Jenkins 30 pts', stake: 46.62, odds: 3, result: 'won', rolloverId: 'r', banked: true },
      { betText: 'Jenkins 6 ast', stake: 53.38, odds: 1.8, result: 'lost' },
    ].map((x) => ({ ...x, legs: [leg({ selection: x.betText })] })) as Partial<Bet>[]);
    const [line, ...rest] = bankedLines('r', d, { d: { dutchId: 'd', label: 'close' } as never });
    expect(rest).toEqual([]);
    expect(line).toMatchObject({ pick: 'Jenkins 30 pts or 6 ast', won: 'Jenkins 30 pts', stake: 100, paid: 139.86, label: 'close' });
    // what the line says is what the list says
    const item = bankedItems(d)[0]!;
    expect(line!.paid).toBe(item.amount);
    expect(line!.odds).toBeCloseTo(item.odds, 10);
  });

  it('a dutch placed as a leg is one line', () => {
    const first = bet({ rolloverId: 'r', betText: 'first', stake: 100, odds: 1.3, result: 'won', banked: true, createdAt: '2026-11-20T11:00:00.000Z' });
    const d = dutchBets('d', [
      { stake: 68.1, odds: 2, result: 'won', rolloverId: 'r', banked: true },
      { stake: 61.9, odds: 2.2, result: 'lost', rolloverId: 'r', banked: true },
    ]);
    const lines = bankedLines('r', [first, ...d]);
    expect(lines).toHaveLength(2);
    expect(lines[1]).toMatchObject({ won: 'Sel 1', stake: 130, paid: 136.2 });
  });

  it('a ladder: its rungs; a bonus rung pays its winnings as real money, a void one says so', () => {
    const chain = [
      bet({ rolloverId: 'l', ladder, money: 'bonus', stake: 50, odds: 3, result: 'won', betText: 'one', createdAt: at(1) }),
      bet({ rolloverId: 'l', ladder, stake: 100, odds: 1.5, result: 'void', betText: 'two', createdAt: at(2) }),
    ];
    expect(bankedLines('l', chain).map((l) => [l.pick, l.stake, l.money, l.paid, l.paidMoney, l.ended])).toEqual([
      ['one', 50, 'bonus', 100, 'real', null],
      ['two', 100, 'real', 100, 'real', 'void'],
    ]);
  });
});
